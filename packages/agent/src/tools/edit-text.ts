import type { Result } from "@tino/core";

/**
 * Põe `text` no fim de `current` ou, com `replaces`, só no lugar desse trecho. O que não foi citado em `replaces`
 * continua no arquivo, tenha o modelo lido ou não.
 */
export function editText(current: string, text: string, replaces?: string): Result<string> {
  if (replaces === undefined) {
    if (text.trim() === "") return { ok: false, error: { path: "body", message: "Texto vazio." } };
    // Quem reenvia o texto inteiro já traz o atual: acrescentar duplicaria.
    return { ok: true, value: text.includes(current) ? text : `${current}\n\n${text}` };
  }
  const found = current.split(replaces).length - 1;
  if (found !== 1) {
    return { ok: false, error: { path: "replaces", message: found === 0 ? "Esse trecho não está no texto atual." : `Esse trecho aparece ${found} vezes; cite um trecho maior.` } };
  }
  return { ok: true, value: current.replace(replaces, () => text) };
}
