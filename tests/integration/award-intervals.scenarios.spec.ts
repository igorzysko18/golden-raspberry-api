import { describe, expect, it } from 'vitest';
import { fixture, getAwardIntervals, interval } from '../support/test-app';

async function intervalsFor(fileName: string) {
  const response = await getAwardIntervals(fixture(fileName));
  expect(response.status).toBe(200);
  return response.body;
}

describe('GET /producers/award-intervals: regras de cálculo', () => {
  it('retorna todos os produtores empatados no menor e no maior intervalo', async () => {
    expect(await intervalsFor('ties.csv')).toStrictEqual({
      min: [interval('Producer A', 2000, 2001), interval('Producer B', 2010, 2011)],
      max: [interval('Producer C', 1980, 2020), interval('Producer D', 1990, 2030)],
    });
  });

  it('usa apenas vitórias consecutivas e ignora indicações sem vitória', async () => {
    expect(await intervalsFor('consecutive-wins.csv')).toStrictEqual({
      min: [interval('Producer Y', 2000, 2003)],
      max: [interval('Producer X', 1995, 2010)],
    });
  });

  it('retorna listas vazias quando nenhum produtor venceu duas vezes', async () => {
    expect(await intervalsFor('single-wins.csv')).toStrictEqual({ min: [], max: [] });
  });

  it('mostra o mesmo produtor em min e max quando ele é o único com intervalo', async () => {
    const expected = [interval('Producer Solo', 2000, 2004)];
    expect(await intervalsFor('single-producer.csv')).toStrictEqual({ min: expected, max: expected });
  });

  it('não considera intervalo 0: vitórias no mesmo ano contam como um ano só', async () => {
    expect(await intervalsFor('same-year-wins.csv')).toStrictEqual({
      min: [interval('Producer Triple', 2000, 2005)],
      max: [interval('Producer Other', 2010, 2018)],
    });
  });

  it('calcula corretamente quando os anos estão fora de ordem no CSV', async () => {
    expect(await intervalsFor('unordered-years.csv')).toStrictEqual({
      min: [interval('Producer Q', 2000, 2001)],
      max: [interval('Producer P', 2003, 2015)],
    });
  });

  it('considera todos os vencedores de um mesmo ano', async () => {
    expect(await intervalsFor('multiple-winners-same-year.csv')).toStrictEqual({
      min: [interval('Producer P', 1990, 1991)],
      max: [interval('Producer Q', 1990, 1995)],
    });
  });

  it('separa produtores em todos os formatos e unifica nomes com espaços e caixa diferentes', async () => {
    expect(await intervalsFor('name-formats.csv')).toStrictEqual({
      min: [
        interval('Alice Smith', 2000, 2002),
        interval('Bob Jones', 2000, 2002),
        interval('Carol White', 2000, 2002),
      ],
      max: [interval('Alice Smith', 2002, 2005)],
    });
  });

  it('completa sobrenomes compartilhados e sufixos antes de calcular', async () => {
    const expected = [interval('Frank Mancuso Jr.', 2001, 2004), interval('Sid Krofft', 2000, 2003)];
    expect(await intervalsFor('shared-surname.csv')).toStrictEqual({ min: expected, max: expected });
  });

  it('lê as colunas pelo nome do cabeçalho, em qualquer ordem', async () => {
    const expected = [interval('Producer R', 2000, 2007)];
    expect(await intervalsFor('reordered-header.csv')).toStrictEqual({ min: expected, max: expected });
  });

  it('aceita arquivos com quebra de linha do Windows (CRLF)', async () => {
    const expected = [interval('Producer Crlf', 2000, 2002)];
    expect(await intervalsFor('crlf-line-endings.csv')).toStrictEqual({ min: expected, max: expected });
  });

  it('aceita arquivos UTF-8 com BOM', async () => {
    const expected = [interval('Producer Bom', 2000, 2003)];
    expect(await intervalsFor('utf8-bom.csv')).toStrictEqual({ min: expected, max: expected });
  });

  it('ignora linhas inválidas e duplicadas no cálculo', async () => {
    const expected = [interval('Producer Valid', 2000, 2005)];
    expect(await intervalsFor('invalid-rows.csv')).toStrictEqual({ min: expected, max: expected });
  });
});
