import type { ImportIssue } from './import-issue';
import type { ImportReportRepository, IssueCounts } from './import-report.repository';

type IssueView = Omit<ImportIssue, 'severity'>;

export interface ImportReport {
  sourceFile: string;
  importedAt: string;
  summary: {
    totalRows: number;
    importedRows: number;
    skippedRows: number;
    warnings: number;
  };
  /** Total de ocorrências por código, inclusive as que não foram guardadas com detalhe. */
  issueCounts: IssueCounts;
  /** Verdadeiro quando `errors` + `warnings` não trazem todas as ocorrências (limite atingido). */
  truncated: boolean;
  errors: IssueView[];
  warnings: IssueView[];
}

export class ImportReportService {
  constructor(private readonly repository: ImportReportRepository) {}

  findLatest(): ImportReport | undefined {
    const run = this.repository.findLatestRun();
    if (!run) {
      return undefined;
    }

    const issues = this.repository.findIssues(run.id);
    const bySeverity = (severity: ImportIssue['severity']): IssueView[] =>
      issues
        .filter((issue) => issue.severity === severity)
        .map(({ line, code, message, rawLine }) => ({ line, code, message, rawLine }));

    return {
      sourceFile: run.sourceFile,
      importedAt: run.importedAt,
      summary: {
        totalRows: run.totalRows,
        importedRows: run.importedRows,
        skippedRows: run.skippedRows,
        warnings: run.warnings,
      },
      issueCounts: this.repository.findIssueCounts(run.id),
      truncated: run.truncated,
      errors: bySeverity('ERROR'),
      warnings: bySeverity('WARNING'),
    };
  }
}
