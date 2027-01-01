import { Menu, Tray } from "electron";
import type { SERVER_STATES } from "../server/server-supervisor";
import { trayMenu, trayView } from "./tray-view";

type Language = "pt" | "en";

export function createTray(deps: {
  icon: string;
  language?: () => Language;
  onOpen: () => void;
  onRetry: () => void;
  onQuit: () => void;
}) {
  const tray = new Tray(deps.icon);
  tray.on("click", deps.onOpen);
  let onNoticeClick: (() => void) | undefined;
  tray.on("balloon-click", () => onNoticeClick?.());
  let serverState: (typeof SERVER_STATES)[number] = "starting";

  function setServerState(state: (typeof SERVER_STATES)[number]): void {
    serverState = state;
    const language = deps.language?.() ?? "pt";
    const view = trayView(state, language);
    tray.setToolTip(view.tooltip);
    tray.setContextMenu(Menu.buildFromTemplate(trayMenu(language, view, deps)));
  }
  function refresh(): void {
    setServerState(serverState);
  }
  setServerState("starting");

  /** Balão da bandeja (Windows). */
  function notify(notice: { title: string; content: string }, onClick?: () => void): void {
    onNoticeClick = onClick;
    tray.displayBalloon({ title: notice.title, content: notice.content, iconType: "info" });
  }

  return { setServerState, refresh, notify };
}
