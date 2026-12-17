import path from 'node:path';
import { DEFAULT_IMPORT_OPTIONS, type ImportOptions } from '../../config/env';
import type { DatabaseConnection } from '../../database/connection';
import { type CsvDataLine, type MovieCsv, openMovieCsv } from './csv-reader';
import { type ImportIssue, ImportIssueCode } from './import-issue';
import { ImportReportRepository, type ImportTotals, type IssueCounts } from './import-report.repository';
import { toMovieRow } from './movie-row';
import { MovieRepository } from './movie.repository';

export type ImportSummary = ImportTotals;

export interface ImportProgress {
  rowsRead: number;
  bytesRead: number;
  fileSize: number;
}

export interface MovieImportOptions extends Partial<ImportOptions> {
  onProgress?: (progress: ImportProgress) => void;
}

/**
 * Carrega o CSV no banco lendo o arquivo por stream e gravando em lotes,
 * uma transação por lote. A memória usada depende do tamanho do lote, não do arquivo.
 * Linhas inválidas são ignoradas e registradas; cabeçalho inválido interrompe tudo
 * antes de qualquer gravação.
 */
export class MovieImporter {
  private readonly movies: MovieRepository;
  private readonly reports: ImportReportRepository;

  constructor(private readonly db: DatabaseConnection) {
    this.movies = new MovieRepository(db);
    this.reports = new ImportReportRepository(db);
  }

  async importFile(filePath: string, options: MovieImportOptions = {}, now: Date = new Date()): Promise<ImportSummary> {
    const { batchSize, maxReportedIssues } = { ...DEFAULT_IMPORT_OPTIONS, ...withoutUndefined(options) };
    const csv = await openMovieCsv(filePath);

    try {
      const runId = this.reports.startRun(path.basename(filePath), now);
      const summary: ImportSummary = { totalRows: 0, importedRows: 0, skippedRows: 0, warnings: 0, truncated: false };
      const issueCounts: IssueCounts = {};
      let storedIssues = 0;

      const report = (issue: ImportIssue): void => {
        issueCounts[issue.code] = (issueCounts[issue.code] ?? 0) + 1;
        if (issue.severity === 'ERROR') {
          summary.skippedRows += 1;
        } else {
          summary.warnings += 1;
        }
        if (storedIssues < maxReportedIssues) {
          this.reports.addIssue(runId, issue);
          storedIssues += 1;
        } else {
          summary.truncated = true;
        }
      };

      const importBatch = this.db.transaction((lines: CsvDataLine[]): void => {
        for (const line of lines) {
          if (this.importLine(line, csv, report)) {
            summary.importedRows += 1;
          }
        }
      });

      let batch: CsvDataLine[] = [];
      const flush = (): void => {
        importBatch(batch);
        summary.totalRows += batch.length;
        batch = [];
        options.onProgress?.({ rowsRead: summary.totalRows, bytesRead: csv.bytesRead(), fileSize: csv.fileSize });
      };

      for await (const line of csv.lines) {
        batch.push(line);
        if (batch.length >= batchSize) {
          flush();
        }
      }
      flush();

      this.db.transaction(() => this.reports.finishRun(runId, summary, issueCounts))();
      return summary;
    } finally {
      csv.close();
    }
  }

  private importLine(line: CsvDataLine, csv: MovieCsv, report: (issue: ImportIssue) => void): boolean {
    const issue = (severity: ImportIssue['severity'], code: ImportIssueCode, message: string): ImportIssue => ({
      line: line.lineNumber,
      severity,
      code,
      message,
      rawLine: line.raw,
    });

    if (!line.fields) {
      report(issue('ERROR', ImportIssueCode.INVALID_CSV_FORMAT, `Linha com formato CSV inválido: ${line.parseError}`));
      return false;
    }

    const result = toMovieRow(line.fields, csv.columns, csv.columnCount);
    if (!result.valid) {
      report(issue('ERROR', result.code, result.message));
      return false;
    }

    const { movie } = result;
    if (this.movies.insert(movie, line.lineNumber) === undefined) {
      report(
        issue(
          'ERROR',
          ImportIssueCode.DUPLICATE_ROW,
          `Filme duplicado: "${movie.title}" (${movie.year}) já foi importado.`,
        ),
      );
      return false;
    }

    for (const { original, inferred } of movie.inferredProducerNames) {
      report(
        issue(
          'WARNING',
          ImportIssueCode.PRODUCER_NAME_INFERRED,
          `Nome "${original}" completado com o sobrenome compartilhado: "${inferred}".`,
        ),
      );
    }

    return true;
  }
}

function withoutUndefined(options: Partial<ImportOptions>): Partial<ImportOptions> {
  return Object.fromEntries(Object.entries(options).filter(([, value]) => value !== undefined));
}
