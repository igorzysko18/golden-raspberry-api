import { describe, expect, it } from 'vitest';
import { OFFICIAL_CSV, getAwardIntervals, getLatestImport } from '../support/test-app';

describe('GET /producers/award-intervals com o CSV oficial da proposta', () => {
  it('retorna exatamente o contrato da página 2 com os resultados esperados', async () => {
    const response = await getAwardIntervals(OFFICIAL_CSV);

    expect(response.status).toBe(200);
    expect(response.headers['content-type']).toMatch(/application\/json/);
    expect(response.body).toStrictEqual({
      min: [{ producer: 'Joel Silver', interval: 1, previousWin: 1990, followingWin: 1991 }],
      max: [{ producer: 'Matthew Vaughn', interval: 13, previousWin: 2002, followingWin: 2015 }],
    });
  });

  it('importa todas as 206 linhas do arquivo ao iniciar a aplicação', async () => {
    const response = await getLatestImport(OFFICIAL_CSV);

    expect(response.status).toBe(200);
    expect(response.body).toMatchObject({
      sourceFile: 'movielist.csv',
      summary: { totalRows: 206, importedRows: 206, skippedRows: 0, warnings: 1 },
      errors: [],
    });
    expect(response.body.warnings).toStrictEqual([
      {
        line: 155,
        code: 'PRODUCER_NAME_INFERRED',
        message: 'Nome "Sid" completado com o sobrenome compartilhado: "Sid Krofft".',
        rawLine: '2009;Land of the Lost;Universal Studios;Sid and Marty Krofft and Jimmy Miller;',
      },
    ]);
  });
});
