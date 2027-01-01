/**
 * Rascunhos enquanto o app está aberto: caixa de mensagem (card 234) e campos da aula (exercício e checagem).
 * Quem escreve, vai a outra tela e volta encontra o texto. Vive só na memória da tela; nada é gravado.
 */
const drafts = new Map<string, string>();

export function readDraft(key: string) {
  return drafts.get(key) ?? "";
}

export function keepDraft(key: string, text: string) {
  if (text) drafts.set(key, text);
  else drafts.delete(key);
}

/** Esquece todos os rascunhos. Usado nos testes. */
export function resetDrafts() {
  drafts.clear();
}
