import { app, autoUpdater as nativeUpdater, dialog, ipcMain, nativeTheme, shell, utilityProcess, type BrowserWindow } from "electron";
import { autoUpdater } from "electron-updater";
import { appendFileSync, existsSync, mkdirSync, readFileSync, unlinkSync, unwatchFile, watchFile, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { inspect } from "node:util";
import { loadDesktopConfig } from "./config/desktop-config";
import { resolveShellPaths } from "./config/paths";
import { createReminderPreference } from "./config/reminder-preference";
import { createThemePreference, themePreferenceSchema } from "./config/theme-preference";
import { resolveLanguage } from "./language/language";
import { createReminder } from "./reminder/reminder";
import { reminderHandlers } from "./reminder/reminder-handlers";
import { readRoutineDays, readStudyState } from "./reminder/study-state";
import { createServerSupervisor, type SERVER_STATES } from "./server/server-supervisor";
import { createHideNotice } from "./tray/hide-notice";
import { createTray } from "./tray/tray";
import { canInstallFrom, createUpdateService } from "./update/update-service";
import { APP_URL, handleAppProtocol, registerAppScheme } from "./window/app-protocol";
import { folderHandler, isAppSender } from "./window/folders";
import { createMainWindow } from "./window/main-window";
import { missingWebPage } from "./window/missing-web";
import { isInsideApp } from "./window/navigation-policy";
import { checkOfflineWindow } from "./window/offline-smoke";
import { rendererFailure } from "./window/renderer-failure";
import { answerRendererWarning, checkRendererWindow, rendererSmokeDirectory } from "./window/renderer-smoke";
import { revealWindow } from "./window/reveal-window";
import { urlForServerState } from "./window/server-flag";
import { serverStartup } from "./window/server-startup";
import { beforeApiRequest } from "./window/write-requests";

const config = loadDesktopConfig(process.argv, process.env, app.isPackaged);
if (config.ok && config.value.userDataDir) {
  mkdirSync(config.value.userDataDir, { recursive: true });
  app.setPath("userData", config.value.userDataDir);
}
if (!config.ok) {
  console.error(`configuração inválida:\n${config.message}`);
  app.exit(2);
} else if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  run(config.value);
}

function run(settings: { dataDir: string; port: number; webUrl: string | null; hidden: boolean; serverArgs: string[]; languageFile: string; smokeDir?: string }): void {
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
    const currentLanguage = () => resolveLanguage({ file: settings.languageFile, vaultDir: settings.dataDir, locale: app.getLocale() });
    let restartRequested = false;
    const hostedRunner = process.env.GITHUB_ACTIONS === "true" && process.env.RUNNER_ENVIRONMENT === "github-hosted";
    const updateSmoke = hostedRunner && process.env.TINO_UPDATE_SMOKE === "1";
    const offlineSmoke = settings.smokeDir && process.env.TINO_OFFLINE_SMOKE === "1";
    const rendererSmoke = rendererSmokeDirectory(settings.smokeDir, process.env);
    const updatesEnabled = app.isPackaged && process.platform === "win32" && !settings.smokeDir && (!hostedRunner || updateSmoke);
    const themePreference = createThemePreference(join(app.getPath("userData"), "theme.json"));
    // Antes da janela: as telas de partida e a barra de título já nascem no tema escolhido.
    if (updatesEnabled) applyTheme(themePreference.read());
    const tray = createTray({
      icon: paths.trayIcon,
      language: currentLanguage,
      onOpen: showWindow,
      onRetry: () => supervisor.start(),
      onQuit: () => app.quit(),
    });
    const refreshTray = () => tray.refresh();
    watchFile(settings.languageFile, { persistent: false, interval: 1000 }, refreshTray);
    const logDir = settings.smokeDir ?? (app.isPackaged
      ? join(app.getPath("userData"), "diagnostics")
      : app.getPath("logs"));
    const logFile = join(logDir, "server.log");
    let serverState: (typeof SERVER_STATES)[number] = "starting";
    const supervisor = createServerSupervisor({
      fork: (entry, args, options) => utilityProcess.fork(entry, args, options),
      fetch,
      entry: paths.serverEntry,
      args: settings.serverArgs,
      port: settings.port,
      logFile,
      captureDevOutput: !app.isPackaged,
      onState: (state) => {
        serverState = state;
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
        if (state === "ready" && rendererSmoke && shown) {
          const dir = rendererSmoke;
          writeFileSync(join(dir, "server-ready"), "ready");
          void checkRendererWindow(shown.webContents, pageUrl, settings.port, dir, settings.languageFile).catch((error) => {
            exitCode = 1;
            writeFileSync(join(dir, "server-failed"), inspect(error));
            app.quit();
          });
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
      language: currentLanguage,
    });
    const webMissing = !settings.webUrl && !existsSync(join(paths.webDist, "index.html"));
    const destination = updateSmoke ? `${pageUrl}#/configuracoes` : pageUrl;
    const startup = app.isPackaged && !settings.smokeDir && !webMissing
      ? serverStartup(settings.port, destination, () => supervisor.start(), currentLanguage)
      : null;
    let firstUrl = webMissing
      ? missingWebPage(paths.webDist, app.isPackaged, currentLanguage())
      : offlineSmoke || rendererSmoke ? "about:blank" : destination;
    supervisor.start();
    const win = createMainWindow({
      url: pageUrl,
      webMissing,
      firstUrl,
      handleNavigation: startup?.handleNavigation,
      icon: paths.windowIcon,
      preload: updatesEnabled ? join(__dirname, "update", "update-preload.js") : undefined,
      isQuitting: () => quitting,
      onHidden: hideNotice.onHidden,
    });
    shown = win;
    const onFailure = rendererFailure({
      logFile,
      language: currentLanguage,
      stopped: () => quitting || win.isDestroyed(),
      ask: (options) => rendererSmoke ? Promise.resolve(answerRendererWarning(rendererSmoke, options)) : dialog.showMessageBox(win, options),
      forceCrash: () => win.webContents.forcefullyCrashRenderer(),
      reload: () => win.reload(),
      quit: () => app.quit(),
    });
    win.webContents.on("render-process-gone", (_, details) => void onFailure.fail(details.reason));
    win.webContents.on("unresponsive", () => void onFailure.fail("unresponsive"));
    win.webContents.on("responsive", () => onFailure.responsive());
    if (!settings.hidden) win.once("ready-to-show", showWindow);

    const writing = new Set<number>();
    const installed = existsSync(join(dirname(process.execPath), "Uninstall Tino.exe"));
    const updates = updatesEnabled ? startUpdates() : undefined;
    if (updates) {
      ipcMain.handle("folders:studies", folderHandler(win, settings.dataDir, shell.openPath));
      ipcMain.handle("folders:logs", folderHandler(win, logDir, shell.openPath));
      ipcMain.handle("theme:set", (event, preference: unknown) => {
        const theme = themePreferenceSchema.safeParse(preference);
        if (!isAppSender(win, event) || !theme.success) return false;
        applyTheme(theme.data);
        // A página avisa a cada abertura: só grava quando a escolha mudou.
        if (theme.data !== themePreference.read()) themePreference.save(theme.data);
        return true;
      });
      startReminder();
      ipcMain.handle("update:get-info", (event) => {
        if (!isAppSender(win, event)) throw new Error("Origem inválida.");
        return { version: app.getVersion(), portable: !installed };
      });
      ipcMain.handle("update:check", async (event) => {
        if (!isAppSender(win, event)) return { state: "error" };
        const result = await updates.checkForUpdates();
        return result.state === "ready" ? { state: "ready", canRestart: canRestartForUpdate() } : result;
      });
      ipcMain.handle("update:get-status", (event) => {
        if (!isAppSender(win, event)) return { state: "idle" };
        const updateStatus = updates.getStatus();
        return updateStatus.state === "ready"
          ? { state: "ready", canRestart: canRestartForUpdate() }
          : updateStatus;
      });
      ipcMain.handle("update:restart", (event) => {
        if (!isAppSender(win, event) || !canRestartForUpdate()) return false;
        restartRequested = true;
        app.quit();
        return true;
      });
      const requests = win.webContents.session.webRequest;
      const filter = { urls: [`http://127.0.0.1:${settings.port}/api/*`] };
      requests.onBeforeRequest(filter, beforeApiRequest({
        writing,
        isQuitting: () => quitting,
        flushStorage: () => win.webContents.session.flushStorageData(),
      }));
      requests.onCompleted(filter, ({ id }) => finishRequest(id));
      requests.onErrorOccurred(filter, ({ id }) => finishRequest(id));
      if (updateSmoke) win.webContents.on("did-finish-load", finishUpdateSmoke);
    }

    function startReminder(): void {
      const preference = createReminderPreference(join(app.getPath("userData"), "reminder.json"));
      const handlers = reminderHandlers(win, preference);
      ipcMain.handle("reminder:get", handlers.get);
      ipcMain.handle("reminder:set", handlers.set);
      // Fora destes estados, quem está na porta pode ser outro Tino, com outros estudos.
      const canRead = () => serverState === "ready" || serverState === "reused";
      const reminder = createReminder({
        preference,
        routine: async () => {
          if (!canRead()) throw new Error("servidor indisponível");
          return readRoutineDays(fetch, settings.port);
        },
        study: async () => canRead() ? readStudyState(fetch, settings.port, new Date()) : null,
        language: currentLanguage,
        notify: tray.notify,
        open: openToday,
        now: () => new Date(),
      });
      app.once("before-quit", reminder.start());
    }

    function openToday(): void {
      showWindow();
      const current = win.webContents.getURL();
      if (!isInsideApp(current, pageUrl)) return;
      const url = new URL(current);
      url.hash = "#/hoje";
      void win.loadURL(url.toString()).catch(() => {});
    }

    function canRestartForUpdate(): boolean {
      return updates?.getStatus().state === "ready" && !quitting && !win.isDestroyed()
        && writing.size === 0 && canInstallFrom(win.webContents.getURL());
    }

    function finishRequest(id: number): void {
      if (writing.delete(id)) finishUpdateSmoke();
    }

    function finishUpdateSmoke(): void {
      if (updateSmoke && canRestartForUpdate()) {
        app.quit();
      }
    }

    function startUpdates() {
      autoUpdater.autoDownload = false;
      // A casca controla a instalação depois de encerrar o servidor de forma segura.
      autoUpdater.autoInstallOnAppQuit = false;
      autoUpdater.allowPrerelease = false;
      autoUpdater.allowDowngrade = false;
      autoUpdater.disableWebInstaller = true;
      // O feed local do ensaio serve arquivos completos.
      autoUpdater.disableDifferentialDownload = updateSmoke;
      // O ensaio inicia o app em uma pasta temporária exclusiva e lê a sequência após a saída.
      const record = (event: string) => appendFileSync("update-events.log", event + "\n");
      if (updateSmoke) {
        autoUpdater.on("update-available", ({ version }) => record(`available ${version}`));
        autoUpdater.on("update-downloaded", ({ version }) => record(`downloaded ${version}`));
        app.once("before-quit", () => record("quitting"));
        nativeUpdater.once("before-quit-for-update", () => record("installing"));
      }
      autoUpdater.on("error", (error) => {
        console.error("Atualização:", error.message);
        if (quitting) app.exit(1);
      });
      const service = createUpdateService({
        feed: autoUpdater,
        installed,
        onState: (state) => {
          // O instalador mantém a sequência original; o portátil também registra os estados visíveis.
          if (updateSmoke && !installed && (state.state === "portable" || state.state === "idle" || state.state === "error")) {
            record(state.state === "portable" ? `portable ${state.version} ${state.releaseUrl}` : `state ${state.state}`);
          }
          finishUpdateSmoke();
        },
        onError: (error) => console.error("Falha na atualização:", error),
      });
      if (updateSmoke) {
        // Só no ensaio do runner: o roteiro externo pede outra busca ou o fechamento normal sem esperar as 4 h.
        const commandFile = join(process.cwd(), "update-smoke-command");
        const timer = setInterval(() => {
          if (!existsSync(commandFile)) return;
          let command = "";
          try {
            command = readFileSync(commandFile, "utf8").trim();
            unlinkSync(commandFile);
          } catch {
            return;
          }
          if (command === "check") void service.checkForUpdates().then((result) => {
            if (!installed) record(`check ${JSON.stringify(result)}`);
          });
          if (command === "quit") app.quit();
        }, 200);
        timer.unref();
        app.once("before-quit", () => clearInterval(timer));
      }
      return service;
    }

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
      unwatchFile(settings.languageFile, refreshTray);
      event.preventDefault();
      const page = win.isDestroyed() || writing.size > 0 ? "" : win.webContents.getURL();
      if (updates && !win.isDestroyed()) win.setEnabled(false);
      updates?.stop();
      void supervisor.stop().then(() => {
        if (exitCode !== 0 || !updates?.installOnQuit(page, restartRequested)) app.exit(exitCode);
      }).catch((error: unknown) => {
        console.error("Falha ao encerrar o servidor:", error);
        app.exit(1);
      });
    });
  });

  app.on("window-all-closed", () => {});
}

function applyTheme(theme: "dark" | "light" | "auto"): void {
  nativeTheme.themeSource = theme === "auto" ? "system" : theme;
}

/** O web lê a porta do servidor de `?port=`; a navegação usa hash, então o parâmetro persiste. */
function withPort(pageUrl: string, port: number): string {
  const url = new URL(pageUrl);
  url.searchParams.set("port", String(port));
  return url.toString();
}
