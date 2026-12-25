// @vitest-environment happy-dom
import { afterEach, expect, it, vi } from "vitest";
import { currentTheme, setTheme, startTheme } from "./theme.ts";

afterEach(() => {
  localStorage.clear();
  vi.unstubAllGlobals();
});

function systemTheme(light: boolean) {
  const query = Object.assign(new EventTarget(), { matches: light });
  vi.stubGlobal("matchMedia", () => query);
  return query;
}

it("abre em Noite quando nada foi escolhido ou o valor salvo não vale", () => {
  systemTheme(true);
  localStorage.setItem("tino-theme", "roxo");
  startTheme();
  expect(document.documentElement.dataset.theme).toBe("dark");
});

it("guarda a escolha, aplica na página e avisa a janela do app", () => {
  systemTheme(false);
  const set = vi.fn(async () => {});
  vi.stubGlobal("tinoTheme", { set });
  setTheme("light");
  expect(document.documentElement.dataset.theme).toBe("light");
  setTheme("dark");
  localStorage.setItem("tino-theme", "light");
  startTheme();
  expect(currentTheme()).toBe("light");
  expect(set.mock.calls).toEqual([["light"], ["dark"], ["light"]]);
});

it("no automático, acompanha a troca do Windows com o app aberto", () => {
  const system = systemTheme(false);
  localStorage.setItem("tino-theme", "auto");
  startTheme();
  expect(document.documentElement.dataset.theme).toBe("dark");
  system.matches = true;
  system.dispatchEvent(new Event("change"));
  expect(document.documentElement.dataset.theme).toBe("light");
});
