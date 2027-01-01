import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createUpdateService } from "./update-service";

const hours = 60 * 60 * 1_000;
const settings = "app://tino/index.html?port=47821#/configuracoes";

function fakeFeed(installed = true, offline?: Error) {
  const feed = {
    checkForUpdates: vi.fn(async () => ({ isUpdateAvailable: true, updateInfo: { version: "0.1.1" } })),
    downloadUpdate: vi.fn(async () => ["Tino-Setup-0.1.1.exe"]),
    quitAndInstall: vi.fn(),
  };
  const onState = vi.fn();
  const onError = vi.fn();
  if (offline) feed.checkForUpdates.mockRejectedValueOnce(offline);
  const updates = createUpdateService({ feed, installed, onState, onError });
  return { feed, onState, onError, updates };
}

describe("atualização pela distribuição do desktop", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it("compartilha a consulta inicial e distingue versão em dia de falha na consulta manual", async () => {
    const { feed, updates } = fakeFeed(false);
    expect(await updates.checkForUpdates()).toMatchObject({ state: "portable", version: "0.1.1" });
    expect(feed.checkForUpdates).toHaveBeenCalledOnce();
    feed.checkForUpdates.mockResolvedValueOnce({ isUpdateAvailable: false, updateInfo: { version: "0.1.0" } });
    expect(await updates.checkForUpdates()).toEqual({ state: "idle" });
    feed.checkForUpdates.mockRejectedValueOnce(new Error("offline"));
    expect(await updates.checkForUpdates()).toEqual({ state: "error" });
    expect(updates.getStatus()).toEqual({ state: "error" });
    expect(feed.downloadUpdate).not.toHaveBeenCalled();
    updates.stop();
  });

  it("suspende a instalação após falha manual até reconfirmar a versão já baixada", async () => {
    const { feed, updates } = fakeFeed();
    expect(await updates.checkForUpdates()).toEqual({ state: "ready" });
    feed.checkForUpdates.mockRejectedValueOnce(new Error("offline"));
    expect(await updates.checkForUpdates()).toEqual({ state: "error" });
    expect(updates.getStatus()).toEqual({ state: "error" });
    expect(updates.installOnQuit(settings)).toBe(false);
    expect(feed.quitAndInstall).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(4 * hours);
    expect(updates.getStatus()).toEqual({ state: "ready" });
    expect(feed.downloadUpdate).toHaveBeenCalledOnce();
    updates.stop();
  });

  it("busca ao abrir, baixa o instalador e só inicia a instalação ao sair fora do estudo", async () => {
    const { feed, onState, updates } = fakeFeed();
    expect(feed.checkForUpdates).toHaveBeenCalledOnce();
    await vi.advanceTimersByTimeAsync(0);
    expect(feed.downloadUpdate).toHaveBeenCalledOnce();
    expect(onState.mock.calls).toEqual([[{ state: "downloading" }], [{ state: "ready" }]]);
    expect(feed.quitAndInstall).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(4 * hours);
    expect(feed.checkForUpdates).toHaveBeenCalledTimes(2);
    expect(feed.downloadUpdate).toHaveBeenCalledOnce();
    for (const page of ["#/hoje", "#/estudo/curso", "#/aula/curso/aula", "#/revisao/curso/aula", "#/orientador", ""]) {
      expect(updates.installOnQuit(`app://tino/index.html${page}`)).toBe(false);
    }
    expect(feed.quitAndInstall).not.toHaveBeenCalled();
    updates.stop();
    expect(updates.installOnQuit(settings)).toBe(true);
    expect(feed.quitAndInstall).toHaveBeenCalledExactlyOnceWith(true, false);
    expect(updates.installOnQuit(settings)).toBe(false);
  });

  it("instala ao sair de Rumo, onde não há estudo aberto", async () => {
    const { updates } = fakeFeed();
    await vi.advanceTimersByTimeAsync(0);
    updates.stop();
    expect(updates.installOnQuit("app://tino/index.html?port=47821#/rumo")).toBe(true);
  });

  it("avisa no portátil sem baixar nem instalar, e volta a consultar após quatro horas", async () => {
    const { feed, onState, updates } = fakeFeed(false);
    await vi.advanceTimersByTimeAsync(4 * hours - 1);
    expect(feed.checkForUpdates).toHaveBeenCalledOnce();
    await vi.advanceTimersByTimeAsync(1);
    expect(feed.checkForUpdates).toHaveBeenCalledTimes(2);
    expect(onState).toHaveBeenCalledExactlyOnceWith({
      state: "portable",
      version: "0.1.1",
      releaseUrl: "https://github.com/pablozr/tino/releases/latest",
    });
    expect(feed.downloadUpdate).not.toHaveBeenCalled();
    expect(updates.installOnQuit(settings)).toBe(false);
    expect(feed.quitAndInstall).not.toHaveBeenCalled();
    updates.stop();
    await vi.advanceTimersByTimeAsync(4 * hours);
    expect(feed.checkForUpdates).toHaveBeenCalledTimes(2);
  });

  it("sair durante o download só libera a instalação se ela já estava pronta", async () => {
    const { feed, onState, updates } = fakeFeed();
    const download = Promise.withResolvers<string[]>();
    feed.downloadUpdate.mockReturnValueOnce(download.promise);
    await vi.advanceTimersByTimeAsync(0);
    expect(feed.downloadUpdate).toHaveBeenCalledOnce();
    updates.stop();
    download.resolve(["Tino-Setup-0.1.1.exe"]);
    await vi.advanceTimersByTimeAsync(0);
    expect(onState).toHaveBeenCalledExactlyOnceWith({ state: "downloading" });
    expect(updates.installOnQuit(settings)).toBe(false);
  });

  it.each([
    ["sem internet", "ENOTFOUND"],
    ["download interrompido", "ECONNRESET"],
    ["sha512 divergente", "ERR_CHECKSUM_MISMATCH"],
  ])("%s: não anuncia nem instala e tenta de novo após quatro horas", async (reason, code) => {
    const error = Object.assign(new Error(reason), { code });
    const offline = code === "ENOTFOUND";
    const { feed, onState, onError, updates } = fakeFeed(true, offline ? error : undefined);
    if (!offline) feed.downloadUpdate.mockRejectedValueOnce(error);
    expect(await updates.checkForUpdates()).toEqual({ state: "error" });
    expect(onError).toHaveBeenCalledWith(error);
    expect(onState).toHaveBeenLastCalledWith({ state: "error" });
    expect(updates.getStatus()).toEqual({ state: "error" });
    expect(feed.downloadUpdate).toHaveBeenCalledTimes(offline ? 0 : 1);
    expect(updates.installOnQuit(settings, true)).toBe(false);
    expect(updates.installOnQuit(settings)).toBe(false);
    await vi.advanceTimersByTimeAsync(4 * hours - 1);
    expect(feed.checkForUpdates).toHaveBeenCalledOnce();
    expect(onState).not.toHaveBeenCalledWith({ state: "ready" });
    expect(feed.quitAndInstall).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);
    expect(feed.checkForUpdates).toHaveBeenCalledTimes(2);
    expect(feed.downloadUpdate).toHaveBeenCalledTimes(offline ? 1 : 2);
    expect(onState).toHaveBeenLastCalledWith({ state: "ready" });
    expect(feed.quitAndInstall).not.toHaveBeenCalled();
    updates.stop();
  });

  it("só relança quando a instalação é pedida fora do estudo", async () => {
    const { feed, updates } = fakeFeed();
    await vi.advanceTimersByTimeAsync(0);
    expect(updates.installOnQuit("app://tino/index.html#/estudo/curso", true)).toBe(false);
    expect(updates.installOnQuit(settings, true)).toBe(true);
    expect(feed.quitAndInstall).toHaveBeenCalledExactlyOnceWith(true, true);
    updates.stop();
  });
});
