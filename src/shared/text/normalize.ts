export function normalizeWhitespace(value: string): string {
  return value.normalize('NFC').replace(/\s+/g, ' ').trim();
}

/** Chave usada para identificar a mesma entidade escrita de formas diferentes. */
export function toNameKey(name: string): string {
  return normalizeWhitespace(name).toLowerCase();
}
