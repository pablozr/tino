// @vitest-environment happy-dom
import type { OverviewResponse } from "@tino/core";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { SearchDialog } from "./SearchDialog.tsx";

const course = {
  id: "sd", title: "Sistemas distribuídos", goal: "g", total: 2, done: 1, completed: ["01"], next: null, planned: [], archived: false, lastActivityAt: null,
  lessons: [
    { id: "01", title: "Consistência", summary: "s", minutes: 10, hasCheck: false, written: true as const },
    { id: "02", title: "Eleição de líder", summary: "s", minutes: 10, hasCheck: false, written: true as const },
  ],
};
const overview = { courses: [course] } as unknown as OverviewResponse;

let root: Root;
let closed: number;

beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  location.hash = "";
  closed = 0;
  root = createRoot(document.body.appendChild(document.createElement("div")));
  act(() => root.render(<SearchDialog overview={overview} onClose={() => closed++} />));
});

afterEach(() => {
  act(() => root.unmount());
  document.body.replaceChildren();
  vi.unstubAllGlobals();
});

const input = () => document.querySelector("input") as HTMLInputElement;
const active = () => document.getElementById(input().getAttribute("aria-activedescendant") ?? "")?.textContent;

function type(text: string) {
  act(() => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set?.call(input(), text);
    input().dispatchEvent(new Event("input", { bubbles: true }));
  });
}
const press = (key: string) => act(() => void input().dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true })));

it("abre com os estudos; as setas dão a volta na lista", () => {
  expect(document.querySelector("dialog")?.open).toBe(true);
  expect(active()).toContain("Sistemas distribuídos");
  press("ArrowUp");
  expect(active()).toMatch(/Usar o tema/);
  press("ArrowDown");
  expect(active()).toContain("Sistemas distribuídos");
});

it("Enter abre a aula encontrada e fecha a busca", () => {
  type("eleicao");
  expect(active()).toContain("Aula 2 de Sistemas distribuídos");
  press("Enter");
  expect(closed).toBe(1);
  expect(location.hash).toBe("#/aula/sd/02");
});

it("sem resultado, oferece perguntar ao Tino", () => {
  type("xilofone");
  expect(document.body.textContent).toContain("Nada com esse nome");
  press("Enter");
  expect(location.hash).toContain("#/orientador?");
  expect(decodeURIComponent(location.hash)).toContain("xilofone");
});

it("as teclas da busca não chegam aos atalhos da tela", () => {
  const heard = vi.fn();
  window.addEventListener("keydown", heard);
  press("g");
  window.removeEventListener("keydown", heard);
  expect(heard).not.toHaveBeenCalled();
});
