// @vitest-environment happy-dom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, expect, it, vi } from "vitest";
import { LanguageContext } from "../language/language.ts";
import { formatLongDate } from "../today/format.ts";
import { WindowBar, useWindowBar } from "./WindowBar.tsx";

function Frame({ screen }: { screen: "today" | "settings" }) {
  return useWindowBar() ? <WindowBar screen={screen} /> : null;
}

const host = document.createElement("div");
afterEach(() => { vi.unstubAllGlobals(); });

it("acompanha a moldura nativa e troca a data de Hoje pelo título da tela atual", () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  const controls = Object.assign(new EventTarget(), { visible: false });
  vi.stubGlobal("navigator", { windowControlsOverlay: controls });
  const root = createRoot(host);
  act(() => root.render(<Frame screen="today" />));
  expect(host.childElementCount).toBe(0);
  controls.visible = true;
  act(() => { controls.dispatchEvent(new Event("geometrychange")); });
  expect(host.querySelector('[aria-hidden="true"]')?.textContent).toContain("Hoje");
  expect(host.textContent).toContain(formatLongDate(new Date(), "pt"));
  act(() => root.render(<LanguageContext value="en"><Frame screen="today" /></LanguageContext>));
  expect(host.textContent).toBe(`TinoToday${formatLongDate(new Date(), "en")}`);
  act(() => root.render(<Frame screen="settings" />));
  expect(host.textContent).toBe("TinoConfigurações");
  act(() => root.render(<LanguageContext value="en"><Frame screen="settings" /></LanguageContext>));
  expect(host.textContent).toBe("TinoSettings");
  controls.visible = false;
  act(() => { controls.dispatchEvent(new Event("geometrychange")); });
  expect(host.childElementCount).toBe(0);
  act(() => root.unmount());
});

it("não cria a faixa no navegador sem a API da janela", () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.stubGlobal("navigator", {});
  const root = createRoot(host);
  act(() => root.render(<Frame screen="today" />));
  expect(host.childElementCount).toBe(0);
  act(() => root.unmount());
});
