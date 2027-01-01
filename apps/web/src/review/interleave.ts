/** Rodízio entre os grupos, na ordem dada: um item de cada por volta, até esgotar todos. */
export function interleave<T>(groups: T[][]): T[] {
  const rounds = Math.max(0, ...groups.map((group) => group.length));
  return Array.from({ length: rounds }, (_, round) => groups.flatMap((group) => group.slice(round, round + 1))).flat();
}
