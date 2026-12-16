import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { beforeEach, expect, it, onTestFinished, vi } from "vitest";
import { resolveLanguage } from "../language/language";
import { rendererFailure } from "../window/renderer-failure";

type MenuItem = { label: string; click?: () => void };

const electron = vi.hoisted(() => ({
  tooltips: [] as string[],
  menus: [] as Array<Array<{ label: string; click?: () => void }>>,
}));

vi.mock("electron", () => ({
  Tray: class {
    on() {}
    setToolTip(tooltip: string) { electron.tooltips.push(tooltip); }
    setContextMenu(menu: Array<{ label: string; click?: () => void }>) { electron.menus.push(menu); }
    displayBalloon() {}
  },
  Menu: { buildFromTemplate: (template: Array<{ label: string; click?: () => void }>) => template },
}));

import { createTray } from "./tray";

beforeEach(() => {
  electron.tooltips.length = 0;
  electron.menus.length = 0;
});

it("menu e dica acompanham o idioma escolhido, inclusive depois de trocar", () => {
  let language: "pt" | "en" = "pt";
  const actions = { onOpen: vi.fn(), onRetry: vi.fn(), onQuit: vi.fn() };
  const tray = createTray({ icon: "tray.png", language: () => language, ...actions });
  tray.setServerState("crashed");
  expect(electron.tooltips.at(-1)).toBe("Tino · servidor parado");
  expect(electron.menus.at(-1)!.map((item) => item.label)).toEqual([
    "Abrir",
    "Tentar religar o servidor",
    "Sair",
  ]);

  language = "en";
  tray.refresh();
  expect(electron.tooltips.at(-1)).toBe("Tino · server stopped");
  const item = electron.menus.at(-1)!.find((entry) => entry.label === "Try to reconnect the server") as MenuItem;
  expect(item).toBeDefined();
  expect(electron.menus.at(-1)!.map((entry) => entry.label)).toEqual(["Open", "Try to reconnect the server", "Quit"]);
  item.click?.();
  expect(actions.onRetry).toHaveBeenCalledOnce();

  tray.setServerState("ready");
  expect(electron.tooltips.at(-1)).toBe("Tino");
  expect(electron.menus.at(-1)!.map((item) => item.label)).toEqual(["Open", "Quit"]);
});

it("sem language.json, instalação nova com Windows em inglês deixa bandeja e aviso de tela caída em inglês; estudos existentes continuam em português", async () => {
  const dir = mkdtempSync(join(tmpdir(), "tino-idioma-"));
  onTestFinished(() => rmSync(dir, { recursive: true, force: true }));
  const languageFile = join(dir, "language.json");
  const vaultDir = join(dir, "vault");
  const currentLanguage = () => resolveLanguage({ file: languageFile, vaultDir, locale: "en-US" });
  const actions = { onOpen: vi.fn(), onRetry: vi.fn(), onQuit: vi.fn() };
  const tray = createTray({ icon: "tray.png", language: currentLanguage, ...actions });
  const ask = vi.fn(async () => ({ response: 0 }));
  const { fail } = rendererFailure({
    logFile: join(dir, "server.log"), language: currentLanguage, stopped: () => false, ask,
    forceCrash: vi.fn(), reload: vi.fn(), quit: vi.fn(),
  });

  tray.setServerState("crashed");
  await fail("crashed");
  expect(electron.tooltips.at(-1)).toBe("Tino · server stopped");
  expect(electron.menus.at(-1)!.map((item) => item.label)).toEqual(["Open", "Try to reconnect the server", "Quit"]);
  expect(ask).toHaveBeenLastCalledWith(expect.objectContaining({
    message: "The Tino screen stopped working.", buttons: ["Reload", "Close"],
  }));

  mkdirSync(vaultDir);
  writeFileSync(join(vaultDir, "perfil.md"), "x");
  tray.refresh();
  await fail("unresponsive");
  expect(electron.tooltips.at(-1)).toBe("Tino · servidor parado");
  expect(electron.menus.at(-1)!.map((item) => item.label)).toEqual(["Abrir", "Tentar religar o servidor", "Sair"]);
  expect(ask).toHaveBeenLastCalledWith(expect.objectContaining({
    message: "A tela do Tino não está respondendo.", buttons: ["Recarregar", "Fechar"],
  }));
});
