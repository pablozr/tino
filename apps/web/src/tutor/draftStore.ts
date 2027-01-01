import type { LessonRef } from "@tino/core";

/**
 * Rascunhos do que o aluno escreveu e ainda não enviou: caixa de mensagem (card 234) e campos da aula
 * (exercício e checagem). Quem vai a outra tela ou recarrega encontra o texto. Ficam no sessionStorage, que vale
 * só para esta aba; sem ele, ou cheio, sobra a memória da tela. Resposta certa e régua nunca entram aqui.
 */
const drafts = new Map<string, string>();
const PREFIX = "tino.draft:";

/** Chave da caixa de mensagem: a conversa geral ou a de um curso. */
export const chatDraftKey = (courseId?: string) => (courseId ? `estudo:${courseId}` : "conversa");

/** Chave da resposta escrita num cartão de revisão. */
export const cardDraftKey = (ref: LessonRef, cardId: string) => `card:${ref.courseId}/${ref.lessonId}/${cardId}`;

/** O que já estava escrito com um texto pronto no fim; nada do aluno é apagado. */
export function draftWith(key: string, text: string): string {
  const kept = readDraft(key);
  return !kept || kept.includes(text) ? kept || text : `${kept}\n\n${text}`;
}

export function readDraft(key: string) {
  try {
    return drafts.get(key) ?? sessionStorage.getItem(PREFIX + key) ?? "";
  } catch {
    return "";
  }
}

export function keepDraft(key: string, text: string) {
  if (text) drafts.set(key, text);
  else drafts.delete(key);
  try {
    if (text) sessionStorage.setItem(PREFIX + key, text);
    else sessionStorage.removeItem(PREFIX + key);
  } catch {
    // Sem armazenamento, o rascunho vive só na memória.
  }
}

/** Esquece todos os rascunhos. Usado nos testes. */
export function resetDrafts() {
  drafts.clear();
  try {
    sessionStorage.clear();
  } catch {
    // Ambiente sem armazenamento: não há o que apagar.
  }
}
