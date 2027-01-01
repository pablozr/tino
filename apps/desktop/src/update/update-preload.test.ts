import { expect, it, vi } from "vitest";

const { expose, invoke } = vi.hoisted(() => ({ expose: vi.fn(), invoke: vi.fn() }));
vi.mock("electron", () => ({ contextBridge: { exposeInMainWorld: expose }, ipcRenderer: { invoke } }));

it("tinoFolders só envia os dois canais fixos, sem caminhos, e trata falhas da ponte", async () => {
  await import("./update-preload.js");
  const folders = expose.mock.calls.find(([name]) => name === "tinoFolders")?.[1];
  expect(Object.keys(folders).sort()).toEqual(["openLogs", "openStudies"]);
  invoke.mockResolvedValueOnce(true).mockRejectedValueOnce(new Error("indisponível"));
  expect(await folders.openStudies("outro")).toBe(true);
  expect(await folders.openLogs("outro")).toBe(false);
  expect(invoke.mock.calls).toEqual([["folders:studies"], ["folders:logs"]]);
  const theme = expose.mock.calls.find(([name]) => name === "tinoTheme")?.[1];
  invoke.mockResolvedValueOnce(true).mockRejectedValueOnce(new Error("indisponível"));
  expect(await theme.set("light")).toBe(true);
  expect(await theme.set("dark")).toBe(false);
});
