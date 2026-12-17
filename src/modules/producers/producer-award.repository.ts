import type { Statement } from 'better-sqlite3';
import type { DatabaseConnection } from '../../database/connection';
import type { ProducerWin } from './award-interval';

export class ProducerAwardRepository {
  private readonly findWinsStatement: Statement;

  constructor(db: DatabaseConnection) {
    // GROUP BY (produtor, ano): duas vitórias no mesmo ano contam como um ano só (decisão D5).
    this.findWinsStatement = db.prepare(`
      SELECT p.id AS producerId, p.name AS producer, m.year AS year
        FROM movie m
        JOIN movie_producer mp ON mp.movie_id = m.id
        JOIN producer p ON p.id = mp.producer_id
       WHERE m.winner = 1
       GROUP BY p.id, m.year
       ORDER BY p.name, p.id, m.year
    `);
  }

  /** Anos distintos de vitória, ordenados por produtor e ano, lidos sob demanda (sem carregar tudo). */
  findWinningYears(): IterableIterator<ProducerWin> {
    return this.findWinsStatement.iterate() as IterableIterator<ProducerWin>;
  }
}
