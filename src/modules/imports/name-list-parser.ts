import { normalizeWhitespace, toNameKey } from '../../shared/text/normalize';

export interface InferredName {
  original: string;
  inferred: string;
}

export interface ParsedNameList {
  names: string[];
  inferredNames: InferredName[];
}

interface NameToken {
  name: string;
  followedByPlainAnd: boolean;
}

/** Captura ", and", "," e " and " mantendo o separador no resultado do split. */
const PRODUCER_SEPARATOR = /(\s*,\s*and\s+|\s*,\s*|\s+and\s+)/i;
const PLAIN_AND = /^\s+and\s+$/i;
const NAME_SUFFIX = /^(jr|sr|ii|iii|iv)\.?$/i;

/**
 * Separa a coluna de produtores em nomes individuais.
 * - Aceita "A and B", "A, B and C" e "A, B, and C".
 * - Junta sufixos ao nome anterior ("Frank Mancuso, Jr." -> "Frank Mancuso Jr.").
 * - Completa primeiros nomes que dividem o sobrenome
 *   ("Sid and Marty Krofft" -> "Sid Krofft", "Marty Krofft").
 */
export function parseProducerNames(raw: string): ParsedNameList {
  const tokens = attachSuffixes(tokenize(normalizeWhitespace(raw)));
  const inferredNames = inferSharedSurnames(tokens);
  return { names: uniqueByKey(tokens.map((token) => token.name)), inferredNames };
}

/** Estúdios são separados só por vírgula: "and" pode fazer parte do nome de uma empresa. */
export function parseStudioNames(raw: string): string[] {
  return uniqueByKey(raw.split(',').map(normalizeWhitespace));
}

function tokenize(value: string): NameToken[] {
  const parts = value.split(PRODUCER_SEPARATOR);
  const tokens: NameToken[] = [];

  for (let index = 0; index < parts.length; index += 2) {
    const name = normalizeWhitespace(parts[index] ?? '');
    const separator = parts[index + 1] ?? '';
    if (name) {
      tokens.push({ name, followedByPlainAnd: PLAIN_AND.test(separator) });
    }
  }

  return tokens;
}

function attachSuffixes(tokens: NameToken[]): NameToken[] {
  const result: NameToken[] = [];

  for (const token of tokens) {
    const previous = result[result.length - 1];
    if (previous && NAME_SUFFIX.test(token.name)) {
      previous.name = `${previous.name} ${token.name}`;
      previous.followedByPlainAnd = token.followedByPlainAnd;
    } else {
      result.push({ ...token });
    }
  }

  return result;
}

/** Percorre da direita para a esquerda para propagar o sobrenome em "A and B and C Silva". */
function inferSharedSurnames(tokens: NameToken[]): InferredName[] {
  const inferred: InferredName[] = [];

  for (let index = tokens.length - 2; index >= 0; index -= 1) {
    const current = tokens[index];
    const next = tokens[index + 1];
    if (!current || !next || !current.followedByPlainAnd || wordsOf(current.name).length !== 1) {
      continue;
    }

    const surname = surnameOf(next.name);
    if (surname) {
      const original = current.name;
      current.name = `${original} ${surname}`;
      inferred.unshift({ original, inferred: current.name });
    }
  }

  return inferred;
}

function surnameOf(name: string): string | undefined {
  const words = wordsOf(name);
  if (words.length < 2) {
    return undefined;
  }
  const withoutSuffixes = words.filter((word) => !NAME_SUFFIX.test(word));
  return withoutSuffixes.length >= 2 ? withoutSuffixes[withoutSuffixes.length - 1] : undefined;
}

function wordsOf(name: string): string[] {
  return name.split(' ').filter(Boolean);
}

function uniqueByKey(names: string[]): string[] {
  const seen = new Set<string>();
  return names.filter((name) => {
    const key = toNameKey(name);
    if (!key || seen.has(key)) {
      return false;
    }
    seen.add(key);
    return true;
  });
}
