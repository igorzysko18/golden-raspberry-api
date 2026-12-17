import fs from 'node:fs';
import readline from 'node:readline';
import { parse } from 'csv-parse/sync';

export const CSV_DELIMITER = ';';
export const REQUIRED_COLUMNS = ['year', 'title', 'studios', 'producers', 'winner'] as const;

export type MovieColumn = (typeof REQUIRED_COLUMNS)[number];
export type ColumnIndex = Record<MovieColumn, number>;

export interface CsvDataLine {
  lineNumber: number;
  raw: string;
  /** Preenchido quando a linha foi lida; ausente quando o formato CSV está quebrado. */
  fields?: string[];
  parseError?: string;
}

export interface MovieCsv {
  columns: ColumnIndex;
  columnCount: number;
  fileSize: number;
  /** Linhas de dados, uma por vez. Pode ser percorrido uma única vez. */
  lines: AsyncIterable<CsvDataLine>;
  bytesRead(): number;
  close(): void;
}

/** Erro que impede a importação inteira (arquivo vazio ou cabeçalho inválido). */
export class CsvHeaderError extends Error {
  override readonly name = 'CsvHeaderError';
}

/**
 * Abre o CSV por stream: a memória usada não depende do tamanho do arquivo.
 * O cabeçalho é lido e validado antes de qualquer linha de dados.
 * Cada linha é interpretada isoladamente para que uma linha quebrada vire um
 * problema reportado, e não uma falha do arquivo todo.
 */
export async function openMovieCsv(filePath: string): Promise<MovieCsv> {
  const fileSize = (await fs.promises.stat(filePath)).size;
  const stream = fs.createReadStream(filePath, { encoding: 'utf8' });
  const reader = readline.createInterface({ input: stream, crlfDelay: Infinity });
  const iterator = reader[Symbol.asyncIterator]();
  const close = (): void => {
    reader.close();
    stream.destroy();
  };

  try {
    const first = await iterator.next();
    const headerLine = first.done ? '' : first.value.replace(/^\uFEFF/, '');
    const header = parseLine(headerLine);
    if (!headerLine.trim() || !header.fields) {
      throw new CsvHeaderError('Arquivo CSV vazio ou com cabeçalho ilegível.');
    }

    return {
      columns: resolveColumns(header.fields),
      columnCount: header.fields.length,
      fileSize,
      lines: dataLines(iterator),
      bytesRead: () => stream.bytesRead,
      close,
    };
  } catch (error) {
    close();
    throw error;
  }
}

async function* dataLines(iterator: AsyncIterator<string>): AsyncGenerator<CsvDataLine> {
  let lineNumber = 1;
  for (let next = await iterator.next(); !next.done; next = await iterator.next()) {
    lineNumber += 1;
    const raw = next.value;
    if (raw.trim()) {
      yield { lineNumber, raw, ...parseLine(raw) };
    }
  }
}

function parseLine(line: string): { fields?: string[]; parseError?: string } {
  // Caminho rápido: sem aspas, o split é equivalente ao parser e muito mais barato.
  if (!line.includes('"')) {
    return { fields: line.split(CSV_DELIMITER) };
  }
  try {
    const [fields = []] = parse(line, {
      delimiter: CSV_DELIMITER,
      relax_quotes: true,
      relax_column_count: true,
    }) as string[][];
    return { fields };
  } catch (error) {
    return { parseError: error instanceof Error ? error.message : String(error) };
  }
}

function resolveColumns(headerFields: string[]): ColumnIndex {
  const positions = new Map(headerFields.map((name, index) => [name.trim().toLowerCase(), index]));
  const missing = REQUIRED_COLUMNS.filter((column) => !positions.has(column));

  if (missing.length > 0) {
    throw new CsvHeaderError(
      `Cabeçalho do CSV inválido. Colunas obrigatórias ausentes: ${missing.join(', ')}.`,
    );
  }

  return Object.fromEntries(
    REQUIRED_COLUMNS.map((column) => [column, positions.get(column)]),
  ) as ColumnIndex;
}
