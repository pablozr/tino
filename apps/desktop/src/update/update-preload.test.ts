import { expect, it, vi } from "vitest";

const { expose, invoke } = vi.hoisted(() => ({ expose: vi.fn(), invoke: vi.fn() }));
vi.mock("electron", () => ({ contextBridge: { exposeInMainWorld: expose }, ipcRenderer: { invoke } }));

it("a ponte só envia canais fixos, sem caminhos, e trata falhas", async () => {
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
  const reminder = expose.mock.calls.find(([name]) => name === "tinoReminder")?.[1];
  invoke.mockClear();
  invoke.mockResolvedValueOnce({ enabled: false, time: "19:00" }).mockRejectedValueOnce(new Error("indisponível"));
  expect(await reminder.get()).toEqual({ enabled: false, time: "19:00" });
  expect(await reminder.set({ enabled: true, time: "08:00" })).toBe(false);
  expect(invoke.mock.calls).toEqual([["reminder:get"], ["reminder:set", { enabled: true, time: "08:00" }]]);
});
