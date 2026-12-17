import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { OFFICIAL_CSV, startApp } from '../support/test-app';

describe('Comportamento HTTP (nível 2 de Richardson)', () => {
  it.each(['post', 'put', 'patch', 'delete'] as const)(
    'responde 405 com o cabeçalho Allow para %s em /producers/award-intervals',
    async (method) => {
      const response = await request((await startApp(OFFICIAL_CSV)).app)[method]('/producers/award-intervals');

      expect(response.status).toBe(405);
      expect(response.headers.allow).toBe('GET');
      expect(response.body).toMatchObject({ status: 405, error: 'METHOD_NOT_ALLOWED' });
    },
  );

  it('responde 405 para métodos de escrita em /imports/latest', async () => {
    const response = await request((await startApp(OFFICIAL_CSV)).app).delete('/imports/latest');

    expect(response.status).toBe(405);
    expect(response.headers.allow).toBe('GET');
  });

  it('responde 404 em JSON para rotas inexistentes', async () => {
    const response = await request((await startApp(OFFICIAL_CSV)).app).get('/nao-existe');

    expect(response.status).toBe(404);
    expect(response.body).toStrictEqual({
      status: 404,
      error: 'NOT_FOUND',
      message: 'Recurso GET /nao-existe não encontrado.',
    });
  });

  it('não expõe o cabeçalho X-Powered-By', async () => {
    const response = await request((await startApp(OFFICIAL_CSV)).app).get('/producers/award-intervals');

    expect(response.headers['x-powered-by']).toBeUndefined();
  });
});
