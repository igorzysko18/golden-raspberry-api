import { normalizeWhitespace } from '../../shared/text/normalize';
import type { ColumnIndex } from './csv-reader';
import { ImportIssueCode } from './import-issue';
import { type InferredName, parseProducerNames, parseStudioNames } from './name-list-parser';

export interface MovieRow {
  year: number;
  title: string;
  winner: boolean;
  producersRaw: string;
  studiosRaw: string;
  producers: string[];
  studios: string[];
  inferredProducerNames: InferredName[];
}

export type MovieRowResult =
  | { valid: true; movie: MovieRow }
  | { valid: false; code: ImportIssueCode; message: string };

const YEAR_PATTERN = /^\d{4}$/;
const WINNER_VALUES: Record<string, boolean> = { yes: true, '': false };

export function toMovieRow(fields: string[], columns: ColumnIndex, columnCount: number): MovieRowResult {
  if (fields.length !== columnCount) {
    return invalid(
      ImportIssueCode.INVALID_COLUMN_COUNT,
      `Esperadas ${columnCount} colunas, encontradas ${fields.length}.`,
    );
  }

  const field = (column: keyof ColumnIndex): string => normalizeWhitespace(fields[columns[column]] ?? '');

  const year = field('year');
  if (!YEAR_PATTERN.test(year)) {
    return invalid(ImportIssueCode.INVALID_YEAR, `Ano inválido: "${year}". Esperado um ano com 4 dígitos.`);
  }

  const title = field('title');
  if (!title) {
    return invalid(ImportIssueCode.MISSING_TITLE, 'Título não informado.');
  }

  const producersRaw = field('producers');
  const { names: producers, inferredNames } = parseProducerNames(producersRaw);
  if (producers.length === 0) {
    return invalid(ImportIssueCode.MISSING_PRODUCERS, 'Nenhum produtor informado.');
  }

  const winnerValue = field('winner');
  const winner = WINNER_VALUES[winnerValue.toLowerCase()];
  if (winner === undefined) {
    return invalid(
      ImportIssueCode.INVALID_WINNER,
      `Valor inválido para winner: "${winnerValue}". Esperado "yes" ou vazio.`,
    );
  }

  const studiosRaw = field('studios');
  return {
    valid: true,
    movie: {
      year: Number(year),
      title,
      winner,
      producersRaw,
      studiosRaw,
      producers,
      studios: parseStudioNames(studiosRaw),
      inferredProducerNames: inferredNames,
    },
  };
}

function invalid(code: ImportIssueCode, message: string): MovieRowResult {
  return { valid: false, code, message };
}
