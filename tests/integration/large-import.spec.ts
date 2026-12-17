import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import request from 'supertest';
import { afterEach, describe, expect, it } from 'vitest';
import { OFFICIAL_CSV, fixture, getAwardIntervals, getLatestImport, startApp } from '../support/test-app';

const OFFICIAL_RESULT = {
  min: [{ producer: 'Joel Silver', interval: 1, previousWin: 1990, followingWin: 1991 }],
  max: [{ producer: 'Matthew Vaughn', interval: 13, previousWin: 2002, followingWin: 2015 }],
};

describe('Importação em lotes', () => {
  it('produz o mesmo resultado com lotes pequenos que dividem o arquivo', async () => {
    const response = await getAwardIntervals(OFFICIAL_CSV, { batchSize: 7 });

    expect(response.status).toBe(200);
    expect(response.body).toStrictEqual(OFFICIAL_RESULT);
  });

  it('detecta linha duplicada quando a original está em outro lote', async () => {
    const response = await getLatestImport(fixture('invalid-rows.csv'), { batchSize: 2 });

    expect(response.body.summary).toStrictEqual({ totalRows: 9, importedRows: 2, skippedRows: 7, warnings: 0 });
    expect(response.body.errors).toContainEqual(
      expect.objectContaining({ line: 10, code: 'DUPLICATE_ROW' }),
    );
  });
});

describe('Limite de ocorrências no relatório', () => {
  it('guarda o detalhe só até o limite, mas conta todas as ocorrências', async () => {
    const response = await getLatestImport(fixture('invalid-rows.csv'), { maxReportedIssues: 3 });

    expect(response.status).toBe(200);
    expect(response.body.truncated).toBe(true);
    expect(response.body.errors.map(({ line }: { line: number }) => line)).toStrictEqual([3, 4, 5]);
    expect(response.body.summary).toStrictEqual({ totalRows: 9, importedRows: 2, skippedRows: 7, warnings: 0 });
    expect(response.body.issueCounts).toStrictEqual({
      DUPLICATE_ROW: 1,
      INVALID_COLUMN_COUNT: 1,
      INVALID_CSV_FORMAT: 1,
      INVALID_WINNER: 1,
      INVALID_YEAR: 1,
      MISSING_PRODUCERS: 1,
      MISSING_TITLE: 1,
    });
  });

  it('não marca como truncado quando todas as ocorrências cabem no limite', async () => {
    const response = await getLatestImport(OFFICIAL_CSV);

    expect(response.body.truncated).toBe(false);
    expect(response.body.issueCounts).toStrictEqual({ PRODUCER_NAME_INFERRED: 1 });
  });
});

describe('Banco em disco (DATABASE_FILE)', () => {
  const tempDirs: string[] = [];

  afterEach(() => {
    tempDirs.splice(0).forEach((dir) => fs.rmSync(dir, { recursive: true, force: true }));
  });

  function tempDatabaseFile(): string {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'golden-raspberry-'));
    tempDirs.push(dir);
    return path.join(dir, 'movies.db');
  }

  it('importa e calcula o mesmo resultado gravando o banco em arquivo', async () => {
    const databaseFile = tempDatabaseFile();
    const response = await getAwardIntervals(OFFICIAL_CSV, { databaseFile });

    expect(response.body).toStrictEqual(OFFICIAL_RESULT);
    expect(fs.existsSync(databaseFile)).toBe(true);
  });

  it('recria os dados ao reiniciar com o mesmo arquivo, sem duplicar', async () => {
    const databaseFile = tempDatabaseFile();
    const first = await startApp(OFFICIAL_CSV, { databaseFile });
    first.db.close();

    const { app } = await startApp(OFFICIAL_CSV, { databaseFile });
    const report = await request(app).get('/imports/latest');
    const intervals = await request(app).get('/producers/award-intervals');

    expect(report.body.summary).toMatchObject({ totalRows: 206, importedRows: 206, skippedRows: 0 });
    expect(intervals.body).toStrictEqual(OFFICIAL_RESULT);
  });
});
