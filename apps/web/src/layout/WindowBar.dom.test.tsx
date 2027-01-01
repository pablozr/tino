// @vitest-environment happy-dom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, expect, it, vi } from "vitest";
import { WindowBar, useWindowBar } from "./WindowBar.tsx";

function Frame() {
  return useWindowBar() ? <WindowBar /> : null;
}

const host = document.createElement("div");
afterEach(() => { vi.unstubAllGlobals(); });

it("mostra a marca só enquanto a moldura nativa está integrada", () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  const controls = Object.assign(new EventTarget(), { visible: false });
  vi.stubGlobal("navigator", { windowControlsOverlay: controls });
  const root = createRoot(host);
  act(() => root.render(<Frame />));
  expect(host.childElementCount).toBe(0);
  controls.visible = true;
  act(() => { controls.dispatchEvent(new Event("geometrychange")); });
  expect(host.querySelector('[aria-hidden="true"]')?.textContent).toBe("Tino");
  controls.visible = false;
  act(() => { controls.dispatchEvent(new Event("geometrychange")); });
  expect(host.childElementCount).toBe(0);
  act(() => root.unmount());
});

it("não cria a faixa no navegador sem a API da janela", () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.stubGlobal("navigator", {});
  const root = createRoot(host);
  act(() => root.render(<Frame />));
  expect(host.childElementCount).toBe(0);
  act(() => root.unmount());
});
