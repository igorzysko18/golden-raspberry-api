import type { Express } from 'express';
import { createApp } from './app';
import { createDatabase, type DatabaseConnection } from './database/connection';
import { type ImportSummary, MovieImporter, type MovieImportOptions } from './modules/imports/movie-importer';

export interface Application {
  app: Express;
  db: DatabaseConnection;
  importSummary: ImportSummary;
}

export interface BootstrapOptions extends MovieImportOptions {
  /** Arquivo SQLite em disco. Ausente: banco em memória. */
  databaseFile?: string;
}

/** Cria o banco, importa o CSV por stream e monta a aplicação. */
export async function bootstrap(csvFilePath: string, options: BootstrapOptions = {}): Promise<Application> {
  const { databaseFile, ...importOptions } = options;
  const db = createDatabase(databaseFile);
  try {
    const importSummary = await new MovieImporter(db).importFile(csvFilePath, importOptions);
    return { app: createApp(db), db, importSummary };
  } catch (error) {
    db.close();
    throw error;
  }
}
