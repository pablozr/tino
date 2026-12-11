import { Menu, Tray } from "electron";
import type { SERVER_STATES } from "../server/server-supervisor";
import { trayView } from "./tray-view";

export function createTray(deps: { icon: string; onOpen: () => void; onRetry: () => void; onQuit: () => void }) {
  const tray = new Tray(deps.icon);
  tray.on("click", deps.onOpen);

  function setServerState(state: (typeof SERVER_STATES)[number]): void {
    const view = trayView(state);
    tray.setToolTip(view.tooltip);
    tray.setContextMenu(
      Menu.buildFromTemplate([
        { label: "Abrir", click: deps.onOpen },
        ...(view.canRetry ? [{ label: "Tentar religar o servidor", click: deps.onRetry }] : []),
        { label: "Sair", click: deps.onQuit },
      ]),
    );
  }
  setServerState("starting");

  /** Balão da bandeja (Windows). */
  function notify(notice: { title: string; content: string }): void {
    tray.displayBalloon({ title: notice.title, content: notice.content, iconType: "info" });
  }

  return { setServerState, notify };
}
