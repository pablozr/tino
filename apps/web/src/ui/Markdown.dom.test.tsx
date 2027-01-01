// @vitest-environment happy-dom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { Markdown } from "./Markdown.tsx";

const text = "Veja [a fila local](http://exemplo.test/fila) e [o guia](https://exemplo.test/guia).";
const writeText = vi.fn(async () => {});
const container = document.createElement("div");

function render(protocol: string) {
  vi.stubGlobal("location", { protocol });
  const root = createRoot(container);
  act(() => root.render(<Markdown>{text}</Markdown>));
  return root;
}

beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.stubGlobal("navigator", { clipboard: { writeText } });
});
afterEach(() => vi.unstubAllGlobals());

it("no app, o link http avisa que não abre e deixa copiar o endereço", async () => {
  const root = render("app:");
  expect([...container.querySelectorAll("a")].map((a) => a.getAttribute("href"))).toEqual(["https://exemplo.test/guia"]);
  expect(container.textContent).toContain("a fila local (http://exemplo.test/fila, não abre no app)");
  await act(async () => container.querySelector("button")!.click());
  expect(writeText).toHaveBeenCalledWith("http://exemplo.test/fila");
  expect(container.querySelector("button")!.textContent).toBe("Copiado");
  act(() => root.unmount());
});

it("no navegador, o link http segue sendo link", () => {
  const root = render("http:");
  expect(container.querySelectorAll("a")).toHaveLength(2);
  expect(container.querySelector("button")).toBeNull();
  act(() => root.unmount());
});
