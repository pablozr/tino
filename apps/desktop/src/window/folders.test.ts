import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, it, vi } from "vitest";
import { folderHandler } from "./folders";

const mainFrame = { url: "app://tino/index.html?port=47821#/configuracoes" };
const win = { isDestroyed: () => false, webContents: { mainFrame } };
const event = { sender: win.webContents, senderFrame: mainFrame };

it("abre somente a pasta configurada pelo desktop e retorna false se o Explorer falhar", async () => {
  const dir = await mkdtemp(join(tmpdir(), "tino-folders-"));
  try {
    const open = vi.fn(async (_path: string) => "");
    const handler = folderHandler(win, dir, open);
    expect(await handler(event)).toBe(true);
    expect(open).toHaveBeenCalledExactlyOnceWith(dir);
    open.mockResolvedValueOnce("access denied").mockRejectedValueOnce(new Error("offline"));
    expect(await handler(event)).toBe(false);
    expect(await handler(event)).toBe(false);
    const file = join(dir, "server.log");
    expect(await folderHandler(win, file, open)(event)).toBe(false);
    await writeFile(file, "test");
    expect(await folderHandler(win, file, open)(event)).toBe(false);
    expect(open).toHaveBeenCalledTimes(3);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

it("recusa argumentos da página, outra janela, subframe e janela encerrada", async () => {
  const open = vi.fn(async () => "");
  const handler = folderHandler(win, tmpdir(), open);
  expect(await handler(event, "outro")).toBe(false);
  expect(await handler({ ...event, sender: { mainFrame } })).toBe(false);
  expect(await handler({ ...event, senderFrame: { ...mainFrame } })).toBe(false);
  expect(await handler({ ...event, senderFrame: null })).toBe(false);
  expect(await folderHandler({ ...win, isDestroyed: () => true }, tmpdir(), open)(event)).toBe(false);
  expect(open).not.toHaveBeenCalled();
});

it.each(["https://tino/index.html", "app://outro/index.html", "app://tino/outro.html"])("recusa %s", async (url) => {
  const senderFrame = { url };
  const sender = { mainFrame: senderFrame };
  const open = vi.fn(async () => "");
  expect(await folderHandler({ ...win, webContents: sender }, tmpdir(), open)({ sender, senderFrame })).toBe(false);
  expect(open).not.toHaveBeenCalled();
});
