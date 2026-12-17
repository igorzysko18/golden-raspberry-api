import fs from 'node:fs';
import os from 'node:os';
import { bootstrap } from './bootstrap';
import { type AppConfig, loadConfig } from './config/env';
import type { ImportProgress } from './modules/imports/movie-importer';

const PROGRESS_STEP_PERCENT = 10;

async function main(): Promise<void> {
  const config = loadConfig();
  warnIfFileMayNotFitInMemory(config);

  const startedAt = Date.now();
  const { app, db, importSummary } = await bootstrap(config.csvFilePath, {
    ...config.import,
    databaseFile: config.databaseFile,
    onProgress: createProgressLogger(),
  });

  console.info(
    `[import] ${config.csvFilePath}: ${importSummary.totalRows} linhas lidas, ` +
      `${importSummary.importedRows} importadas, ${importSummary.skippedRows} ignoradas, ` +
      `${importSummary.warnings} avisos em ${((Date.now() - startedAt) / 1000).toFixed(1)}s. ` +
      'Detalhes em GET /imports/latest.',
  );

  const server = app.listen(config.port, () => {
    console.info(`[http] Servidor em http://localhost:${config.port}`);
  });

  const shutdown = (): void => {
    server.close(() => {
      db.close();
      process.exit(0);
    });
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

/** No modo em memória o banco ocupa RAM proporcional aos dados: avisa quando o arquivo é maior que a memória livre. */
function warnIfFileMayNotFitInMemory(config: AppConfig): void {
  if (config.databaseFile) {
    return;
  }
  const fileSize = fs.statSync(config.csvFilePath).size;
  if (fileSize > os.freemem()) {
    console.warn(
      `[import] O CSV (${toMegabytes(fileSize)} MB) é maior que a memória livre (${toMegabytes(os.freemem())} MB). ` +
        'Se a importação falhar por falta de memória, use DATABASE_FILE para gravar o banco em disco.',
    );
  }
}

function createProgressLogger(): (progress: ImportProgress) => void {
  let nextStep = PROGRESS_STEP_PERCENT;
  return ({ rowsRead, bytesRead, fileSize }) => {
    const percent = fileSize > 0 ? Math.floor((bytesRead / fileSize) * 100) : 100;
    if (percent >= nextStep && percent < 100) {
      console.info(`[import] ${percent}% (${rowsRead} linhas)`);
      nextStep = percent - (percent % PROGRESS_STEP_PERCENT) + PROGRESS_STEP_PERCENT;
    }
  };
}

function toMegabytes(bytes: number): number {
  return Math.round(bytes / 1024 / 1024);
}

main().catch((error: unknown) => {
  console.error('[startup] Falha ao iniciar a aplicação:', error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
