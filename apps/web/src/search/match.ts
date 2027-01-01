/** Sem acento e sem maiúscula: "Computação" acha com "computacao". */
function plain(text: string) {
  return text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
}

/**
 * Mantém os itens em que toda palavra buscada começa alguma palavra do nome ou do detalhe.
 * Quem casa só pelo nome vem antes de quem precisou do detalhe; no empate vale a ordem recebida.
 */
export function matchItems<T extends { name: string; detail?: string | undefined }>(items: T[], query: string): T[] {
  const words = plain(query).split(/\s+/).filter(Boolean);
  const hits = (text: string) => {
    const parts = plain(text).split(/[^\p{L}\p{N}]+/u);
    return words.every((word) => parts.some((part) => part.startsWith(word)));
  };
  const byName = items.filter((item) => hits(item.name));
  return [...byName, ...items.filter((item) => !byName.includes(item) && hits(`${item.name} ${item.detail ?? ""}`))];
}
