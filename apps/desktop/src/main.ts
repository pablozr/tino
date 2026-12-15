import { app, utilityProcess, type BrowserWindow } from "electron";
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { inspect } from "node:util";
import { loadDesktopConfig } from "./config/desktop-config";
import { resolveShellPaths } from "./config/paths";
import { createServerSupervisor } from "./server/server-supervisor";
import { createHideNotice } from "./tray/hide-notice";
import { createTray } from "./tray/tray";
import { APP_URL, handleAppProtocol, registerAppScheme } from "./window/app-protocol";
import { createMainWindow } from "./window/main-window";
import { missingWebPage } from "./window/missing-web";
import { isInsideApp } from "./window/navigation-policy";
import { checkOfflineWindow } from "./window/offline-smoke";
import { revealWindow } from "./window/reveal-window";
import { urlForServerState } from "./window/server-flag";
import { serverStartup } from "./window/server-startup";

const config = loadDesktopConfig(process.argv, process.env, app.isPackaged);
if (config.ok && "smokeDir" in config.value && config.value.smokeDir) {
  const userData = join(config.value.smokeDir, "electron");
  mkdirSync(userData, { recursive: true });
  app.setPath("userData", userData);
}
if (!config.ok) {
  console.error(`configuração inválida:\n${config.message}`);
  app.exit(2);
} else if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  run(config.value);
}

function run(settings: { port: number; webUrl: string | null; hidden: boolean; serverArgs: string[]; smokeDir?: string }): void {
  const paths = resolveShellPaths(__dirname, app.isPackaged ? process.resourcesPath : null);
  let quitting = false;
  let exitCode = 0;

  registerAppScheme();

  void app.whenReady().then(() => {
    if (settings.smokeDir && !existsSync(paths.serverEntry)) {
      writeFileSync(join(settings.smokeDir, "server-failed"), "Servidor empacotado ausente: resources/server/main.mjs");
      app.exit(1);
      return;
    }
    const offlineSmoke = settings.smokeDir && process.env.TINO_OFFLINE_SMOKE === "1";
    const tray = createTray({
      icon: paths.trayIcon,
      onOpen: showWindow,
      onRetry: () => supervisor.start(),
      onQuit: () => app.quit(),
    });
    const logDir = settings.smokeDir ?? (app.isPackaged
      ? join(app.getPath("userData"), "diagnostics")
      : app.getPath("logs"));
    const supervisor = createServerSupervisor({
      fork: (entry, args, options) => utilityProcess.fork(entry, args, options),
      fetch,
      entry: paths.serverEntry,
      args: settings.serverArgs,
      port: settings.port,
      logFile: join(logDir, "server.log"),
      captureDevOutput: !app.isPackaged,
      onState: (state) => {
        tray.setServerState(state);
        followServerState(state);
        if (!settings.smokeDir || state === "starting" || state === "stopped") return;
        if (state === "ready" && offlineSmoke && shown) {
          const dir = settings.smokeDir;
          writeFileSync(join(dir, "server-ready"), "ready");
          void checkOfflineWindow(shown.webContents, pageUrl, settings.port, dir)
            .then(() => writeFileSync(join(dir, "offline-ok"), "ok"))
            .catch((error) => {
              exitCode = 1;
              writeFileSync(join(dir, "server-failed"), inspect(error));
            })
            .finally(() => app.quit());
          return;
        }
        if (state === "ready") {
          writeFileSync(join(settings.smokeDir, "server-ready"), "ready");
        } else {
          exitCode = 1;
          writeFileSync(join(settings.smokeDir, "server-failed"), `Servidor empacotado n\u00e3o respondeu ao /health: ${state}`);
        }
        app.quit();
      },
    });

    handleAppProtocol(paths.webDist, settings.port);
    const pageUrl = withPort(settings.webUrl ?? APP_URL, settings.port);
    let shown: BrowserWindow | null = null;

    const noticeFile = join(app.getPath("userData"), "aviso-bandeja-mostrado");
    const hideNotice = createHideNotice({
      shown: () => existsSync(noticeFile),
      markShown: () => writeFileSync(noticeFile, new Date().toISOString()),
      show: tray.notify,
    });
    const webMissing = !settings.webUrl && !existsSync(join(paths.webDist, "index.html"));
    const startup = app.isPackaged && !settings.smokeDir && !webMissing
      ? serverStartup(settings.port, pageUrl, () => supervisor.start())
      : null;
    let firstUrl = webMissing ? missingWebPage(paths.webDist, app.isPackaged) : offlineSmoke ? "about:blank" : pageUrl;
    supervisor.start();
    const win = createMainWindow({
      url: pageUrl,
      firstUrl,
      handleNavigation: startup?.handleNavigation,
      icon: paths.windowIcon,
      isQuitting: () => quitting,
      onHidden: hideNotice.onHidden,
    });
    shown = win;
    if (!settings.hidden) win.once("ready-to-show", showWindow);

    /** Outro Tino na porta responde com os dados de outro cofre: a página recarrega marcada para mostrar o aviso. */
    function followServerState(state: Parameters<typeof urlForServerState>[1]): void {
      if (startup && !startup.opened) {
        const next = startup.page(state);
        if (!next) return;
        if (shown) void shown.loadURL(next);
        else firstUrl = next;
        return;
      }
      if (!shown || webMissing) return;
      const current = shown.webContents.getURL() || pageUrl;
      if (!isInsideApp(current, pageUrl)) return;
      const next = urlForServerState(current, state);
      if (next) void shown.loadURL(next);
    }

    function showWindow(): void {
      revealWindow(win);
    }
    app.on("second-instance", showWindow);
    app.on("before-quit", (event) => {
      if (quitting) return;
      quitting = true;
      event.preventDefault();
      void supervisor.stop().finally(() => app.exit(exitCode));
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
