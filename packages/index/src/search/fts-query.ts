const MAX_TOKENS = 8;

/** Texto livre vira uma consulta FTS5 segura: tokens entre aspas (AND), o último com prefixo. */
export function toFtsQuery(text: string): string | null {
  const tokens = (text.normalize("NFKC").match(/[\p{L}\p{N}]+/gu) ?? []).filter((token) => token.length >= 2).slice(0, MAX_TOKENS);
  if (tokens.length === 0) return null;
  return tokens.map((token, index) => (index === tokens.length - 1 ? `"${token}"*` : `"${token}"`)).join(" ");
}
