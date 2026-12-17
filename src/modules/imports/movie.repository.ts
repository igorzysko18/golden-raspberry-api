import type { Statement } from 'better-sqlite3';
import type { DatabaseConnection } from '../../database/connection';
import { toNameKey } from '../../shared/text/normalize';
import type { MovieRow } from './movie-row';

type NamedTable = 'producer' | 'studio';

/** Escrita de filmes e das entidades relacionadas (produtores e estúdios). */
export class MovieRepository {
  private readonly insertMovieStatement: Statement;
  private readonly linkProducerStatement: Statement;
  private readonly linkStudioStatement: Statement;
  private readonly insertNameStatements: Record<NamedTable, Statement>;
  private readonly findNameIdStatements: Record<NamedTable, Statement>;

  constructor(db: DatabaseConnection) {
    this.insertMovieStatement = db.prepare(`
      INSERT INTO movie (year, title, winner, producers_raw, studios_raw, source_line)
      VALUES (@year, @title, @winner, @producersRaw, @studiosRaw, @sourceLine)
      ON CONFLICT (year, title) DO NOTHING
      RETURNING id
    `);
    this.linkProducerStatement = db.prepare(
      'INSERT OR IGNORE INTO movie_producer (movie_id, producer_id) VALUES (?, ?)',
    );
    this.linkStudioStatement = db.prepare(
      'INSERT OR IGNORE INTO movie_studio (movie_id, studio_id) VALUES (?, ?)',
    );
    this.insertNameStatements = {
      producer: db.prepare('INSERT INTO producer (name, name_key) VALUES (?, ?) ON CONFLICT (name_key) DO NOTHING'),
      studio: db.prepare('INSERT INTO studio (name, name_key) VALUES (?, ?) ON CONFLICT (name_key) DO NOTHING'),
    };
    this.findNameIdStatements = {
      producer: db.prepare('SELECT id FROM producer WHERE name_key = ?'),
      studio: db.prepare('SELECT id FROM studio WHERE name_key = ?'),
    };
  }

  /** Retorna o id do filme criado, ou `undefined` se ano + título já existirem. */
  insert(movie: MovieRow, sourceLine: number): number | undefined {
    const created = this.insertMovieStatement.get({
      year: movie.year,
      title: movie.title,
      winner: movie.winner ? 1 : 0,
      producersRaw: movie.producersRaw,
      studiosRaw: movie.studiosRaw,
      sourceLine,
    }) as { id: number } | undefined;

    if (!created) {
      return undefined;
    }

    for (const producer of movie.producers) {
      this.linkProducerStatement.run(created.id, this.findOrCreate('producer', producer));
    }
    for (const studio of movie.studios) {
      this.linkStudioStatement.run(created.id, this.findOrCreate('studio', studio));
    }

    return created.id;
  }

  private findOrCreate(table: NamedTable, name: string): number {
    const key = toNameKey(name);
    this.insertNameStatements[table].run(name, key);
    const row = this.findNameIdStatements[table].get(key) as { id: number };
    return row.id;
  }
}
