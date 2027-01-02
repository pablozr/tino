import { z } from "zod";

// Só no navegador: a repetição é treino e não vai para o cofre. Vale por um dia de sessão.
const storageKey = "tino-review-repeated";
const storedSchema = z.object({ date: z.string(), keys: z.array(z.string()) });

/** Os cartões que já voltaram na repetição de treino nesta sessão. */
export function repeatedCards(date: string): Set<string> {
  try {
    const stored = storedSchema.parse(JSON.parse(localStorage.getItem(storageKey) ?? ""));
    return new Set(stored.date === date ? stored.keys : []);
  } catch {
    return new Set();
  }
}

export function markRepeated(date: string, key: string): void {
  try {
    localStorage.setItem(storageKey, JSON.stringify({ date, keys: [...repeatedCards(date), key] }));
  } catch {
    // Sem armazenamento, o pior caso é repetir de novo depois de recarregar.
  }
}
