import Database from 'better-sqlite3';
import { SCHEMA, TABLES } from './schema';

export type DatabaseConnection = Database.Database;

/**
 * Sem `filePath`, o banco fica em memória (padrão do enunciado).
 * Com `filePath`, o SQLite grava em disco: modo para CSVs maiores que a RAM disponível.
 * Em ambos os casos o banco é recriado a cada inicialização, a partir do CSV.
 */
export function createDatabase(filePath?: string): DatabaseConnection {
  const db = new Database(filePath ?? ':memory:');
  // O SQLite só valida chaves estrangeiras com este pragma ligado, por conexão.
  db.pragma('foreign_keys = ON');

  if (filePath) {
    // Os dados são recarregados do CSV a cada inicialização: durabilidade não é necessária.
    db.pragma('journal_mode = MEMORY');
    db.pragma('synchronous = OFF');
    // Remove apenas as tabelas desta aplicação, caso o arquivo seja reaproveitado.
    db.exec(TABLES.map((table) => `DROP TABLE IF EXISTS ${table};`).join('\n'));
  }

  db.exec(SCHEMA);
  return db;
}
