import { expect, it, vi } from "vitest";
import { reminderHandlers } from "./reminder-handlers";

const mainFrame = { url: "app://tino/index.html?port=47821#/configuracoes" };
const win = { isDestroyed: () => false, webContents: { mainFrame } };
const event = { sender: win.webContents, senderFrame: mainFrame };

function setup() {
  const preference = { read: () => ({ enabled: true, time: "08:00", lastNotified: "2027-01-01" }), save: vi.fn() };
  return { preference, handlers: reminderHandlers(win, preference) };
}

it("entrega e salva a preferência para a janela do app", () => {
  const { preference, handlers } = setup();
  expect(handlers.get(event)).toEqual({ enabled: true, time: "08:00" });
  expect(handlers.set(event, { enabled: false, time: "21:15" })).toBe(true);
  expect(preference.save).toHaveBeenCalledExactlyOnceWith({ enabled: false, time: "21:15" });
});

it.each([undefined, { enabled: true }, { enabled: "sim", time: "08:00" }, { enabled: true, time: "8h" }, { enabled: true, time: "08:00", lastNotified: null }])(
  "recusa o valor %j",
  (value) => {
    const { preference, handlers } = setup();
    expect(handlers.set(event, value)).toBe(false);
    expect(preference.save).not.toHaveBeenCalled();
  },
);

it("recusa outra origem", () => {
  const { preference, handlers } = setup();
  const senderFrame = { url: "https://example.org/index.html" };
  const other = { sender: { mainFrame: senderFrame }, senderFrame };
  expect(handlers.get(other)).toBeNull();
  expect(handlers.set(other, { enabled: true, time: "08:00" })).toBe(false);
  expect(preference.save).not.toHaveBeenCalled();
});

it("falha ao gravar responde false", () => {
  const { preference, handlers } = setup();
  preference.save.mockImplementation(() => { throw new Error("disco cheio"); });
  expect(handlers.set(event, { enabled: true, time: "08:00" })).toBe(false);
});
