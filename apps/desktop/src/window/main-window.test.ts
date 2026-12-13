import { afterEach, expect, it, vi } from "vitest";
import { BrowserWindow } from "electron";
import { createMainWindow } from "./main-window";
import { serverStartup } from "./server-startup";

vi.mock("electron", async () => {
  const { EventEmitter } = await import("node:events");
  return {
    BrowserWindow: vi.fn(class extends EventEmitter {
      removeMenu() {}
      loadURL = vi.fn();
      webContents = Object.assign(new EventEmitter(), {
        session: { setPermissionRequestHandler() {}, setPermissionCheckHandler() {} },
        setWindowOpenHandler() {},
      });
    }),
    nativeTheme: new EventEmitter(),
  };
});

const url = "app://tino/index.html";
afterEach(() => {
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
