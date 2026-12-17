import path from 'node:path';

export interface ImportOptions {
  /** Linhas gravadas por transação. */
  batchSize: number;
  /** Ocorrências guardadas com detalhe no relatório; as demais são apenas contadas. */
  maxReportedIssues: number;
}

export interface AppConfig {
  port: number;
  csvFilePath: string;
  /** Arquivo SQLite em disco. Ausente: banco em memória (padrão do enunciado). */
  databaseFile?: string;
  import: ImportOptions;
}

export const DEFAULT_IMPORT_OPTIONS: ImportOptions = {
  batchSize: 10_000,
  maxReportedIssues: 1_000,
};

const DEFAULT_PORT = 3000;
const DEFAULT_CSV_FILE = path.join('data', 'movielist.csv');

export function loadConfig(env: NodeJS.ProcessEnv = process.env): AppConfig {
  return {
    port: positiveInteger(env, 'PORT', DEFAULT_PORT),
    csvFilePath: path.resolve(env.CSV_FILE_PATH ?? DEFAULT_CSV_FILE),
    databaseFile: env.DATABASE_FILE ? path.resolve(env.DATABASE_FILE) : undefined,
    import: {
      batchSize: positiveInteger(env, 'IMPORT_BATCH_SIZE', DEFAULT_IMPORT_OPTIONS.batchSize),
      maxReportedIssues: positiveInteger(env, 'IMPORT_MAX_REPORTED_ISSUES', DEFAULT_IMPORT_OPTIONS.maxReportedIssues),
    },
  };
}

function positiveInteger(env: NodeJS.ProcessEnv, name: string, fallback: number): number {
  const raw = env[name];
  if (raw === undefined || raw === '') {
    return fallback;
  }
  const value = Number(raw);
  if (!Number.isInteger(value) || value <= 0) {
    throw new Error(`Valor inválido para ${name}: "${raw}". Esperado um inteiro positivo.`);
  }
  return value;
}
