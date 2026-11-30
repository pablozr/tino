import { BrowserWindow, shell } from "electron";
import { isInsideApp, isOpenableExternally } from "./navigation-policy";

/** Fechar só esconde; `quit()` do app é que encerra. */
export function createMainWindow(deps: { url: string; isQuitting: () => boolean }): BrowserWindow {
  const win = new BrowserWindow({
    width: 1280,
    height: 800,
    minWidth: 960,
    minHeight: 600,
    backgroundColor: "#08090A",
    show: false,
    webPreferences: { contextIsolation: true, sandbox: true, nodeIntegration: false },
  });
  win.removeMenu();

  win.webContents.setWindowOpenHandler(({ url }) => {
    if (isOpenableExternally(url)) void shell.openExternal(url);
    return { action: "deny" };
  });
  win.webContents.on("will-navigate", (event, url) => {
    if (isInsideApp(url, deps.url)) return;
    event.preventDefault();
    if (isOpenableExternally(url)) void shell.openExternal(url);
  });
  win.on("close", (event) => {
    if (deps.isQuitting()) return;
    event.preventDefault();
    win.hide();
  });

  void win.loadURL(deps.url);
  return win;
}
