import { describe, expect, it } from 'vitest';
import { CsvHeaderError } from '../../src/modules/imports/csv-reader';
import { fixture, getLatestImport, startApp } from '../support/test-app';

describe('GET /imports/latest: relatório da importação do CSV', () => {
  it('lista cada linha ignorada com o número da linha, o código e o motivo', async () => {
    const response = await getLatestImport(fixture('invalid-rows.csv'));

    expect(response.status).toBe(200);
    expect(response.body.summary).toStrictEqual({
      totalRows: 9,
      importedRows: 2,
      skippedRows: 7,
      warnings: 0,
    });
    expect(response.body.errors.map(({ line, code }: { line: number; code: string }) => ({ line, code }))).toStrictEqual([
      { line: 3, code: 'INVALID_YEAR' },
      { line: 4, code: 'MISSING_TITLE' },
      { line: 5, code: 'MISSING_PRODUCERS' },
      { line: 6, code: 'INVALID_WINNER' },
      { line: 7, code: 'INVALID_COLUMN_COUNT' },
      { line: 10, code: 'DUPLICATE_ROW' },
      { line: 11, code: 'INVALID_CSV_FORMAT' },
    ]);
    expect(response.body.errors[0]).toStrictEqual({
      line: 3,
      code: 'INVALID_YEAR',
      message: 'Ano inválido: "abcd". Esperado um ano com 4 dígitos.',
      rawLine: 'abcd;Bad Year;Studio;Producer Valid;yes',
    });
    expect(response.body.errors[5].message).toBe('Filme duplicado: "valid 2" (2005) já foi importado.');
    expect(response.body.warnings).toStrictEqual([]);
  });

  it('registra como aviso cada nome completado com sobrenome compartilhado', async () => {
    const response = await getLatestImport(fixture('shared-surname.csv'));

    expect(response.status).toBe(200);
    expect(response.body.summary).toMatchObject({ importedRows: 4, skippedRows: 0, warnings: 1 });
    expect(response.body.warnings).toStrictEqual([
      {
        line: 2,
        code: 'PRODUCER_NAME_INFERRED',
        message: 'Nome "Sid" completado com o sobrenome compartilhado: "Sid Krofft".',
        rawLine: '2000;Film A;Studio;Sid and Marty Krofft and Jimmy Miller;yes',
      },
    ]);
  });

  it('não sobe a aplicação quando faltam colunas obrigatórias no cabeçalho', async () => {
    await expect(startApp(fixture('invalid-header.csv'))).rejects.toThrow(CsvHeaderError);
    await expect(startApp(fixture('invalid-header.csv'))).rejects.toThrow(
      'Colunas obrigatórias ausentes: year, title, studios, producers, winner.',
    );
  });

  it('não sobe a aplicação com um arquivo vazio', async () => {
    await expect(startApp(fixture('empty.csv'))).rejects.toThrow(CsvHeaderError);
  });
});
