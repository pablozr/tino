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

/** Conversa de um estudo: a mesma caixa na tela do estudo e no que outras telas deixam pronto para ela. */
export const studyDraftKey = (courseId: string) => `estudo:${courseId}`;

/** Soma um texto pronto ao que já estava escrito, sem repetir. Devolve o rascunho completo. */
export function addToDraft(key: string, message: string) {
  const draft = readDraft(key);
  const text = !draft || draft.includes(message) ? draft || message : `${draft}\n\n${message}`;
  keepDraft(key, text);
  return text;
}

/** Esquece todos os rascunhos. Usado nos testes. */
export function resetDrafts() {
  drafts.clear();
}
