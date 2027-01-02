import { expect, it, vi } from "vitest";

const handlers = vi.hoisted(() => new Map<string, () => void>());

vi.mock("electron", () => ({
  Tray: class {
    on(name: string, handler: () => void) { handlers.set(name, handler); }
    setToolTip() {}
    setContextMenu() {}
    displayBalloon() {}
  },
  Menu: { buildFromTemplate: () => [] },
}));

import { createTray } from "./tray";

it("o clique no aviso só age para o aviso mais recente", () => {
  const tray = createTray({ icon: "tray.png", onOpen: vi.fn(), onRetry: vi.fn(), onQuit: vi.fn() });
  const click = vi.fn();
  tray.notify({ title: "a", content: "b" }, click);
  handlers.get("balloon-click")!();
  expect(click).toHaveBeenCalledOnce();
  tray.notify({ title: "outro", content: "sem ação" });
  handlers.get("balloon-click")!();
  expect(click).toHaveBeenCalledOnce();
});
