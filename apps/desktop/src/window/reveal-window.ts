import type { BrowserWindow } from "electron";

/** O pedaço da `BrowserWindow` que `revealWindow` usa; nos testes, um objeto simples. */
type RevealableWindow = Pick<BrowserWindow, "isMinimized" | "isVisible" | "restore" | "show" | "focus">;

/**
 * Mostra a janela visível, fora da barra de tarefas minimizada, e com foco.
 * No Windows, a primeira exibição de uma janela segue o modo de abertura do processo: aberto por script com a janela
 * oculta (`Start-Process -WindowStyle Hidden`, tarefa agendada), o primeiro `show()` não mostra nada. O segundo vale.
 */
export function revealWindow(win: RevealableWindow): void {
  if (win.isMinimized()) win.restore();
  win.show();
  if (!win.isVisible()) win.show();
  win.focus();
}
