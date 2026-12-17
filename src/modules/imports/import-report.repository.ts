import type { Statement } from 'better-sqlite3';
import type { DatabaseConnection } from '../../database/connection';
import type { ImportIssue, ImportIssueCode } from './import-issue';

export interface ImportTotals {
  totalRows: number;
  importedRows: number;
  skippedRows: number;
  warnings: number;
  /** Verdadeiro quando houve mais ocorrências do que o limite guardado com detalhe. */
  truncated: boolean;
}

export interface ImportRunRecord extends ImportTotals {
  id: number;
  sourceFile: string;
  importedAt: string;
}

export type IssueCounts = Partial<Record<ImportIssueCode, number>>;

export class ImportReportRepository {
  private readonly insertRunStatement: Statement;
  private readonly finishRunStatement: Statement;
  private readonly insertIssueStatement: Statement;
  private readonly insertIssueCountStatement: Statement;
  private readonly findLatestRunStatement: Statement;
  private readonly findIssuesStatement: Statement;
  private readonly findIssueCountsStatement: Statement;

  constructor(db: DatabaseConnection) {
    this.insertRunStatement = db.prepare(
      'INSERT INTO import_run (source_file, imported_at) VALUES (?, ?) RETURNING id',
    );
    this.finishRunStatement = db.prepare(`
      UPDATE import_run
         SET total_rows = @totalRows, imported_rows = @importedRows, skipped_rows = @skippedRows,
             warning_count = @warnings, truncated = @truncated
       WHERE id = @id
    `);
    this.insertIssueStatement = db.prepare(`
      INSERT INTO import_issue (import_run_id, line_number, severity, code, message, raw_line)
      VALUES (@importRunId, @line, @severity, @code, @message, @rawLine)
    `);
    this.insertIssueCountStatement = db.prepare(
      'INSERT INTO import_issue_count (import_run_id, code, total) VALUES (?, ?, ?)',
    );
    this.findLatestRunStatement = db.prepare(`
      SELECT id, source_file AS sourceFile, imported_at AS importedAt, total_rows AS totalRows,
             imported_rows AS importedRows, skipped_rows AS skippedRows, warning_count AS warnings,
             truncated
        FROM import_run
       ORDER BY id DESC
       LIMIT 1
    `);
    this.findIssuesStatement = db.prepare(`
      SELECT line_number AS line, severity, code, message, raw_line AS rawLine
        FROM import_issue
       WHERE import_run_id = ?
       ORDER BY line_number, id
    `);
    this.findIssueCountsStatement = db.prepare(
      'SELECT code, total FROM import_issue_count WHERE import_run_id = ? ORDER BY code',
    );
  }

  startRun(sourceFile: string, importedAt: Date): number {
    const row = this.insertRunStatement.get(sourceFile, importedAt.toISOString()) as { id: number };
    return row.id;
  }

  finishRun(id: number, totals: ImportTotals, issueCounts: IssueCounts): void {
    this.finishRunStatement.run({ id, ...totals, truncated: totals.truncated ? 1 : 0 });
    for (const [code, total] of Object.entries(issueCounts)) {
      this.insertIssueCountStatement.run(id, code, total);
    }
  }

  addIssue(importRunId: number, issue: ImportIssue): void {
    this.insertIssueStatement.run({ importRunId, ...issue });
  }

  findLatestRun(): ImportRunRecord | undefined {
    const row = this.findLatestRunStatement.get() as (Omit<ImportRunRecord, 'truncated'> & { truncated: number }) | undefined;
    return row && { ...row, truncated: row.truncated === 1 };
  }

  findIssues(importRunId: number): ImportIssue[] {
    return this.findIssuesStatement.all(importRunId) as ImportIssue[];
  }

  findIssueCounts(importRunId: number): IssueCounts {
    const rows = this.findIssueCountsStatement.all(importRunId) as Array<{ code: ImportIssueCode; total: number }>;
    return Object.fromEntries(rows.map(({ code, total }) => [code, total]));
  }
}
