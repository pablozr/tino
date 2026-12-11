import { useSyncExternalStore } from "react";
import { type codexStatus, startCodexCheck } from "./providers.ts";

/**
 * Login simulado do Codex (cards 215 e 216), compartilhado entre Configurações > Provedores e a conversa:
 * conferir o login no cartão libera o envio com o Codex no chat. Vive só na memória da tela.
 */
type CodexState = keyof typeof codexStatus;

let current: CodexState = "desconectado";
const listeners = new Set<() => void>();

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

const snapshot = () => current;

export function useCodexLogin() {
  return useSyncExternalStore(subscribe, snapshot, snapshot);
}

export function setCodexLogin(next: CodexState) {
  current = next;
  for (const listener of listeners) listener();
}

/** Pedido de conferência: só sai de "desconectado" (ver `startCodexCheck`). */
export function requestCodexCheck() {
  setCodexLogin(startCodexCheck(current));
}

/** Volta ao começo. Usado nos testes. */
export function resetCodexLogin() {
  setCodexLogin("desconectado");
}
