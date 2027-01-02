import { join } from "node:path";
import { app, BrowserWindow, nativeTheme, screen, shell, systemPreferences } from "electron";
import { isInsideApp, isOpenableExternally } from "./navigation-policy";
import { readWindowState, saveWindowState } from "./window-state";
import { attachZoomKeys } from "./zoom-keys";

function themeColors() {
  if (nativeTheme.shouldUseHighContrastColors) {
    return { color: systemPreferences.getColor("window"), symbolColor: systemPreferences.getColor("window-text") };
  }
  return nativeTheme.shouldUseDarkColors
    ? { color: "#0B0B0B", symbolColor: "#F5F5F5" }
    : { color: "#FDFDFD", symbolColor: "#171717" };
}

/**
 * Fechar só esconde; `quit()` do app é que encerra. `url` é a página do app (base da navegação permitida);
 * `firstUrl`, quando diferente, é a que abre primeiro (ex.: o aviso de web ausente).
 */
export function createMainWindow(deps: {
  url: string;
  webMissing: boolean;
  firstUrl?: string;
  icon?: string;
  preload?: string;
  isQuitting: () => boolean;
  onHidden?: () => void;
  handleNavigation?: (url: string) => boolean;
}): BrowserWindow {
  // O aviso de web ausente não tem região de arraste. Nele mantemos a moldura normal.
  const integrated = process.platform === "win32" && !deps.webMissing;
  const file = join(app.getPath("userData"), "window-state.json");
  const state = readWindowState(file, screen.getAllDisplays().map((d) => d.workArea), screen.getPrimaryDisplay().workArea);
  const win = new BrowserWindow({
    ...(integrated ? { titleBarStyle: "hidden", titleBarOverlay: { height: 32, ...themeColors() } } : {}),
    // Ícone da janela e da barra de tarefas (card 278); sem ele, o Windows mostra o do Electron.
    ...(deps.icon ? { icon: deps.icon } : {}),
    ...state.bounds,
    backgroundColor: themeColors().color,
    show: false,
    webPreferences: { contextIsolation: true, sandbox: true, nodeIntegration: false, webviewTag: false, preload: deps.preload },
  });
  if (integrated) {
    const syncColors = () => {
      const colors = themeColors();
      win.setTitleBarOverlay(colors);
      win.setBackgroundColor(colors.color);
    };
    nativeTheme.on("updated", syncColors);
    win.once("closed", () => nativeTheme.off("updated", syncColors));
  }
  // Maximizar na criação também mostraria a janela iniciada na bandeja.
  if (state.maximized) win.once("show", () => win.maximize());
  let maximized = state.maximized;
  win.on("maximize", () => { maximized = true; });
  win.on("unmaximize", () => { maximized = false; });
  // A saída pela bandeja usa app.exit e pode não emitir close.
  app.once("before-quit", () => {
    if (!win.isDestroyed()) saveWindowState(file, win.getNormalBounds(), maximized);
  });
  win.removeMenu();
  // Sem menu não há atalhos de zoom; eles voltam aqui, sem a barra.
  attachZoomKeys(win.webContents);

  // Só o botão copiar (navigator.clipboard.writeText) precisa de permissão; câmera, microfone, localização e o resto: negado.
  win.webContents.session.setPermissionRequestHandler((_contents, permission, callback) => callback(permission === "clipboard-sanitized-write"));
  win.webContents.session.setPermissionCheckHandler((_contents, permission) => permission === "clipboard-sanitized-write");

  win.webContents.setWindowOpenHandler(({ url }) => {
    if (isOpenableExternally(url)) void shell.openExternal(url);
    return { action: "deny" };
  });
  win.webContents.on("will-navigate", (event, url) => {
    if (deps.handleNavigation?.(url)) return event.preventDefault();
    if (isInsideApp(url, deps.url)) return;
    event.preventDefault();
    if (isOpenableExternally(url)) void shell.openExternal(url);
  });
  win.on("close", (event) => {
    if (deps.isQuitting()) return;
    event.preventDefault();
    win.hide();
    deps.onHidden?.();
  });

  void win.loadURL(deps.firstUrl ?? deps.url);
  return win;
}
