/** Tabelas da aplicação, na ordem segura para remoção (dependentes primeiro). */
export const TABLES = [
  'import_issue_count',
  'import_issue',
  'import_run',
  'movie_studio',
  'movie_producer',
  'studio',
  'producer',
  'movie',
] as const;

/**
 * Modelo relacional: filme e produtor (e filme e estúdio) são N:N.
 * O texto original das colunas fica em *_raw para rastreabilidade.
 */
export const SCHEMA = `
  CREATE TABLE import_run (
    id            INTEGER PRIMARY KEY,
    source_file   TEXT    NOT NULL,
    imported_at   TEXT    NOT NULL,
    total_rows    INTEGER NOT NULL DEFAULT 0,
    imported_rows INTEGER NOT NULL DEFAULT 0,
    skipped_rows  INTEGER NOT NULL DEFAULT 0,
    warning_count INTEGER NOT NULL DEFAULT 0,
    truncated     INTEGER NOT NULL DEFAULT 0 CHECK (truncated IN (0, 1))
  );

  CREATE TABLE movie (
    id            INTEGER PRIMARY KEY,
    year          INTEGER NOT NULL,
    title         TEXT    NOT NULL COLLATE NOCASE,
    winner        INTEGER NOT NULL DEFAULT 0 CHECK (winner IN (0, 1)),
    producers_raw TEXT    NOT NULL,
    studios_raw   TEXT    NOT NULL,
    source_line   INTEGER NOT NULL,
    UNIQUE (year, title)
  );

  CREATE TABLE producer (
    id       INTEGER PRIMARY KEY,
    name     TEXT NOT NULL,
    name_key TEXT NOT NULL UNIQUE
  );

  CREATE TABLE movie_producer (
    movie_id    INTEGER NOT NULL REFERENCES movie (id),
    producer_id INTEGER NOT NULL REFERENCES producer (id),
    PRIMARY KEY (movie_id, producer_id)
  ) WITHOUT ROWID;

  CREATE TABLE studio (
    id       INTEGER PRIMARY KEY,
    name     TEXT NOT NULL,
    name_key TEXT NOT NULL UNIQUE
  );

  CREATE TABLE movie_studio (
    movie_id  INTEGER NOT NULL REFERENCES movie (id),
    studio_id INTEGER NOT NULL REFERENCES studio (id),
    PRIMARY KEY (movie_id, studio_id)
  ) WITHOUT ROWID;

  CREATE TABLE import_issue (
    id            INTEGER PRIMARY KEY,
    import_run_id INTEGER NOT NULL REFERENCES import_run (id),
    line_number   INTEGER NOT NULL,
    severity      TEXT    NOT NULL CHECK (severity IN ('ERROR', 'WARNING')),
    code          TEXT    NOT NULL,
    message       TEXT    NOT NULL,
    raw_line      TEXT    NOT NULL
  );

  -- Total por código, inclusive das ocorrências que não foram guardadas com detalhe.
  CREATE TABLE import_issue_count (
    import_run_id INTEGER NOT NULL REFERENCES import_run (id),
    code          TEXT    NOT NULL,
    total         INTEGER NOT NULL,
    PRIMARY KEY (import_run_id, code)
  ) WITHOUT ROWID;

  CREATE INDEX idx_movie_winner_year         ON movie (winner, year);
  CREATE INDEX idx_movie_producer_producer   ON movie_producer (producer_id);
  CREATE INDEX idx_movie_studio_studio       ON movie_studio (studio_id);
  CREATE INDEX idx_import_issue_import_run   ON import_issue (import_run_id);
`;
