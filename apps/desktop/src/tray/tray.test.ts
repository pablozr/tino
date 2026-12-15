import { beforeEach, expect, it, vi } from "vitest";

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
