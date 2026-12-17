export const ImportIssueCode = {
  INVALID_CSV_FORMAT: 'INVALID_CSV_FORMAT',
  INVALID_COLUMN_COUNT: 'INVALID_COLUMN_COUNT',
  INVALID_YEAR: 'INVALID_YEAR',
  MISSING_TITLE: 'MISSING_TITLE',
  MISSING_PRODUCERS: 'MISSING_PRODUCERS',
  INVALID_WINNER: 'INVALID_WINNER',
  DUPLICATE_ROW: 'DUPLICATE_ROW',
  PRODUCER_NAME_INFERRED: 'PRODUCER_NAME_INFERRED',
} as const;

export type ImportIssueCode = (typeof ImportIssueCode)[keyof typeof ImportIssueCode];

/** ERROR: a linha foi ignorada. WARNING: a linha foi importada com ajuste. */
export type ImportIssueSeverity = 'ERROR' | 'WARNING';

export interface ImportIssue {
  line: number;
  severity: ImportIssueSeverity;
  code: ImportIssueCode;
  message: string;
  rawLine: string;
}
