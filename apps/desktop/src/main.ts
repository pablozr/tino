import { app, utilityProcess, type BrowserWindow } from "electron";
import { existsSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { loadDesktopConfig } from "./config/desktop-config";
import { resolveShellPaths } from "./config/paths";
import { createServerSupervisor } from "./server/server-supervisor";
import { createHideNotice } from "./tray/hide-notice";
import { createTray } from "./tray/tray";
import { APP_URL, handleAppProtocol, registerAppScheme } from "./window/app-protocol";
import { createMainWindow } from "./window/main-window";
import { isInsideApp } from "./window/navigation-policy";
import { urlForServerState } from "./window/server-flag";

const config = loadDesktopConfig(process.argv, process.env, app.isPackaged);
if (!config.ok) {
  console.error(`configuração inválida:\n${config.message}`);
  app.exit(2);
} else if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  run(config.value);
}

function run(settings: { port: number; webUrl: string | null; hidden: boolean; serverArgs: string[] }): void {
  const paths = resolveShellPaths(__dirname, app.isPackaged ? process.resourcesPath : null);
  let quitting = false;

  registerAppScheme();

  void app.whenReady().then(() => {
    const tray = createTray({
      icon: paths.trayIcon,
      onOpen: showWindow,
      onRetry: () => supervisor.start(),
      onQuit: () => app.quit(),
    });
    const supervisor = createServerSupervisor({
      fork: (entry, args, options) => utilityProcess.fork(entry, args, options),
      fetch,
      entry: paths.serverEntry,
      args: settings.serverArgs,
      port: settings.port,
      logFile: join(app.getPath("logs"), "server.log"),
      onState: (state) => {
        tray.setServerState(state);
        followServerState(state);
      },
    });

    handleAppProtocol(paths.webDist, settings.port);
    const pageUrl = withPort(settings.webUrl ?? APP_URL, settings.port);
    let shown: BrowserWindow | null = null;
    supervisor.start();

    const noticeFile = join(app.getPath("userData"), "aviso-bandeja-mostrado");
    const hideNotice = createHideNotice({
      shown: () => existsSync(noticeFile),
      markShown: () => writeFileSync(noticeFile, new Date().toISOString()),
      show: tray.notify,
    });
    const win = createMainWindow({
      url: pageUrl,
      isQuitting: () => quitting,
      onHidden: hideNotice.onHidden,
    });
    shown = win;
    if (!settings.hidden) win.once("ready-to-show", () => win.show());
    if (!settings.webUrl && !existsSync(join(paths.webDist, "index.html"))) {
      void win.loadURL(`data:text/html;charset=utf-8,${encodeURIComponent("<h1>Tino</h1><p>Rode <code>npm run build -w @tino/web</code> e abra de novo.</p>")}`);
    }

    /** Outro Tino na porta responde com os dados de outro cofre: a página recarrega marcada para mostrar o aviso. */
    function followServerState(state: Parameters<typeof urlForServerState>[1]): void {
      if (!shown) return;
      const current = shown.webContents.getURL() || pageUrl;
      if (!isInsideApp(current, pageUrl)) return;
      const next = urlForServerState(current, state);
      if (next) void shown.loadURL(next);
    }

    function showWindow(): void {
      win.show();
      win.focus();
    }
    app.on("second-instance", showWindow);
    app.on("before-quit", (event) => {
      if (quitting) return;
      quitting = true;
      event.preventDefault();
      void supervisor.stop().finally(() => app.exit(0));
    });
  });

  app.on("window-all-closed", () => {});
}

/** O web lê a porta do servidor de `?port=`; a navegação usa hash, então o parâmetro persiste. */
function withPort(pageUrl: string, port: number): string {
  const url = new URL(pageUrl);
  url.searchParams.set("port", String(port));
  return url.toString();
}
