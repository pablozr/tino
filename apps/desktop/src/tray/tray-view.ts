import type { SERVER_STATES } from "../server/server-supervisor";
import { trayMessages } from "./messages";

type Language = keyof typeof trayMessages;

/** O que a bandeja mostra para cada estado do servidor. */
export function trayView(state: (typeof SERVER_STATES)[number], language: Language = "pt"): { tooltip: string; canRetry: boolean } {
  const down = state === "crashed" || state === "port-busy";
  const text = trayMessages[language];
  return { tooltip: down ? text.stoppedTooltip : text.runningTooltip, canRetry: down };
}

type TrayActions = { onOpen: () => void; onRetry: () => void; onQuit: () => void };

export function trayMenu(language: Language, view: { canRetry: boolean }, actions: TrayActions): Array<{ label: string; click: () => void }> {
  const text = trayMessages[language];
  return [
    { label: text.open, click: actions.onOpen },
    ...(view.canRetry ? [{ label: text.retry, click: actions.onRetry }] : []),
    { label: text.quit, click: actions.onQuit },
  ];
}
