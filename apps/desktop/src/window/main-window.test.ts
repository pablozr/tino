import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { app, BrowserWindow, nativeTheme } from "electron";
import { createMainWindow } from "./main-window";
import { serverStartup } from "./server-startup";

vi.mock("electron", async () => {
  const { EventEmitter } = await import("node:events");
  const area = { x: 0, y: 0, width: 1920, height: 1040 };
  return {
    app: Object.assign(new EventEmitter(), { getPath: vi.fn() }),
    screen: { getAllDisplays: () => [{ workArea: area }], getPrimaryDisplay: () => ({ workArea: area }) },
    BrowserWindow: vi.fn(class extends EventEmitter {
      removeMenu() {}
      loadURL = vi.fn();
      maximize = vi.fn(() => this.emit("maximize"));
      setTitleBarOverlay = vi.fn();
      setBackgroundColor = vi.fn();
      isDestroyed = () => false;
      getNormalBounds = () => ({ x: 60, y: 70, width: 1300, height: 820 });
      webContents = Object.assign(new EventEmitter(), {
        session: { setPermissionRequestHandler() {}, setPermissionCheckHandler() {} },
        setWindowOpenHandler() {},
      });
    }),
    nativeTheme: Object.assign(new EventEmitter(), { shouldUseDarkColors: true }),
  };
});

const url = "app://tino/index.html";
let userData: string;
beforeEach(() => {
  userData = mkdtempSync(join(tmpdir(), "tino-window-"));
  vi.mocked(app.getPath).mockReturnValue(userData);
});
afterEach(() => {
  app.removeAllListeners();
  nativeTheme.removeAllListeners();
  Object.assign(nativeTheme, { shouldUseDarkColors: true });
  rmSync(userData, { recursive: true, force: true });
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

it.each([false, true])("mantém a barra ao abrir o app após a partida (nova tentativa: %s)", (retry) => {
  vi.stubGlobal("process", { ...process, platform: "win32" });
  const restart = vi.fn();
  const destination = retry ? url + "#/configuracoes" : url;
  const startup = serverStartup(47821, destination, restart);
  const firstUrl = startup.page("starting")!;
  expect(firstUrl).toMatch(/^data:/);
  const win = createMainWindow({ url, firstUrl, webMissing: false, isQuitting: () => true, handleNavigation: startup.handleNavigation });
  if (retry) {
    const failure = startup.page("crashed")!;
    void win.loadURL(failure);
    expect(decodeURIComponent(failure)).toContain("Tentar de novo");
    win.webContents.emit("will-navigate", { preventDefault: vi.fn() }, "app://tino/retry-server?");
    expect(restart).toHaveBeenCalledOnce();
    void win.loadURL(startup.page("starting")!);
  }
  void win.loadURL(startup.page("ready")!);
  expect(win.loadURL).toHaveBeenLastCalledWith(destination);
  expect(BrowserWindow).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({
    titleBarStyle: "hidden", titleBarOverlay: expect.objectContaining({ height: 32 }),
  }));
  win.emit("closed");
});

it("preserva a moldura do Windows quando falta a interface", () => {
  vi.stubGlobal("process", { ...process, platform: "win32" });
  createMainWindow({ url, webMissing: true, firstUrl: "data:text/html,aviso", isQuitting: () => true });
  expect(BrowserWindow).toHaveBeenCalledWith(expect.not.objectContaining({ titleBarStyle: "hidden" }));
});

it("restaura a janela com a barra e maximiza só na primeira exibição", () => {
  vi.stubGlobal("process", { ...process, platform: "win32" });
  const file = join(userData, "window-state.json");
  writeFileSync(file, JSON.stringify({ x: 100, y: 80, width: 1200, height: 760, maximized: true }));
  const win = createMainWindow({ url, webMissing: false, isQuitting: () => true });
  expect(BrowserWindow).toHaveBeenCalledWith(expect.objectContaining({
    x: 100, y: 80, width: 1200, height: 760, minWidth: 1024, minHeight: 700, show: false, titleBarStyle: "hidden",
  }));
  expect(win.maximize).not.toHaveBeenCalled();
  win.emit("show");
  win.emit("unmaximize");
  win.emit("show");
  expect(win.maximize).toHaveBeenCalledOnce();

  app.emit("before-quit");
  expect(JSON.parse(readFileSync(file, "utf8"))).toEqual({ x: 60, y: 70, width: 1300, height: 820, maximized: false });
});

it.each([[true, "#0B0B0B"], [false, "#FDFDFD"]])("abre a janela com o fundo do tema (escuro: %s)", (dark, backgroundColor) => {
  Object.assign(nativeTheme, { shouldUseDarkColors: dark });
  createMainWindow({ url, webMissing: true, firstUrl: "data:text/html,aviso", isQuitting: () => true });
  expect(BrowserWindow).toHaveBeenCalledWith(expect.objectContaining({ backgroundColor }));
});

it("atualiza as cores da barra e do fundo com o tema até a janela fechar", () => {
  vi.stubGlobal("process", { ...process, platform: "win32" });
  const win = createMainWindow({ url, webMissing: false, isQuitting: () => true });
  Object.assign(nativeTheme, { shouldUseDarkColors: false });
  nativeTheme.emit("updated");
  win.emit("closed");
  nativeTheme.emit("updated");
  expect(win.setTitleBarOverlay).toHaveBeenCalledExactlyOnceWith({ color: "#FDFDFD", symbolColor: "#171717" });
  expect(win.setBackgroundColor).toHaveBeenCalledExactlyOnceWith("#FDFDFD");
});
