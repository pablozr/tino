// @vitest-environment happy-dom
// Card 262: o menu de opções do estudo pelo teclado (lacunas 1 e 4 do relatório 261, WCAG 2.4.3).
import type { OverviewCourse } from "@tino/core";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { SidebarCourse } from "./SidebarCourse.tsx";

const lesson = (id: string) => ({ id, title: id, summary: "s", minutes: 10, hasCheck: false, written: true as const });
const course: OverviewCourse = {
  id: "sd",
  title: "Sistemas distribuídos",
  goal: "g",
  lessons: [lesson("01-intro"), lesson("02-filas")],
  planned: [],
  total: 5,
  done: 1,
  completed: ["01-intro"],
  next: { id: "02-filas", title: "Filas" },
  archived: false,
  lastActivityAt: null,
};

let root: Root;
let host: HTMLDivElement;
let after: HTMLButtonElement;
let archived: boolean[];

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  archived = [];
  host = document.createElement("div");
  // Um botão depois da lateral, como "Configurações": é para onde o Tab leva o foco ao sair do menu.
  after = document.createElement("button");
  after.textContent = "Configurações";
  document.body.append(host, after);
  root = createRoot(host);
  act(() =>
    root.render(<SidebarCourse course={course} current={false} now={new Date("2026-12-01T12:00:00Z")} onArchive={(value) => archived.push(value)} />),
  );
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
  after.remove();
});

it.each([[0, 8], [1, 5], [2, 2], [3, 0]])("com %i de 3 aulas, só o trecho restante recebe pontos", (done, dots) => {
  act(() => root.render(<SidebarCourse course={{ ...course, done, total: 3 }} current now={new Date()} onArchive={() => {}} />));
  const link = host.querySelector("a");
  const label = (link?.getAttribute("aria-labelledby") ?? "").split(/\s+/).map((id) => document.getElementById(id)?.textContent ?? "").join(" ");
  expect(label).toContain(`${done} de 3 aulas`);
  expect(link?.querySelectorAll("svg g circle")).toHaveLength(dots);
  // A vírgula escondida separa o título do progresso no nome lido pelo leitor de tela.
  expect(link?.textContent).toBe(`${course.title}, ${done} de 3 aulas`);
});

const trigger = () => host.querySelector<HTMLButtonElement>("button[aria-labelledby]") as HTMLButtonElement;
const menu = () => {
  const id = trigger().getAttribute("aria-controls");
  return id ? document.getElementById(id) : null;
};
const item = () => menu()?.querySelector<HTMLButtonElement>("button") as HTMLButtonElement;

function open() {
  act(() => trigger().focus());
  act(() => trigger().click());
  expect(menu()).not.toBeNull();
  expect(trigger().getAttribute("aria-expanded")).toBe("true");
}

function escape(from: Element) {
  act(() => {
    from.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
  });
}

/** O Tab do navegador: o foco sai de `from` e vai para `to`, com `relatedTarget` apontando o destino. */
function tab(from: HTMLElement, to: HTMLElement) {
  act(() => {
    from.dispatchEvent(new FocusEvent("focusout", { bubbles: true, relatedTarget: to }));
    to.focus();
  });
}

describe("menu de opções do estudo pelo teclado", () => {
  it("Esc com o foco no item fecha o menu e devolve o foco ao botão Opções", () => {
    open();
    tab(trigger(), item());
    expect(menu()).not.toBeNull();
    const menuItem = item();
    escape(menuItem);
    expect(menu()).toBeNull();
    expect(document.activeElement).toBe(trigger());
    expect(trigger().getAttribute("aria-expanded")).toBe("false");
  });

  it("Esc com o foco no botão fecha o menu e o foco fica no botão", () => {
    open();
    escape(trigger());
    expect(menu()).toBeNull();
    expect(document.activeElement).toBe(trigger());
  });

  it("com o menu aberto, as setas não chegam à lista da tela", () => {
    open();
    const keys: string[] = [];
    const listen = (event: KeyboardEvent) => keys.push(event.key);
    window.addEventListener("keydown", listen);
    act(() => trigger().dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowDown", bubbles: true })));
    window.removeEventListener("keydown", listen);
    expect(keys).toEqual([]);
  });

  it("Tab para fora do menu fecha o menu sem puxar o foco de volta", () => {
    open();
    tab(trigger(), item());
    tab(item(), after);
    expect(menu()).toBeNull();
    expect(document.activeElement).toBe(after);
  });

  it("Shift+Tab do item de volta ao botão mantém o menu aberto", () => {
    open();
    tab(trigger(), item());
    tab(item(), trigger());
    expect(menu()).not.toBeNull();
    expect(document.activeElement).toBe(trigger());
  });

  it("Shift+Tab do botão para o link do estudo fecha o menu", () => {
    open();
    const link = host.querySelector<HTMLAnchorElement>("a[href='#/estudo/sd']") as HTMLAnchorElement;
    tab(trigger(), link);
    expect(menu()).toBeNull();
    expect(document.activeElement).toBe(link);
  });

  it("perder o foco da janela (sem destino) não fecha o menu", () => {
    open();
    act(() => {
      trigger().dispatchEvent(new FocusEvent("focusout", { bubbles: true, relatedTarget: null }));
    });
    expect(menu()).not.toBeNull();
  });

  it("Arquivar continua funcionando pelo teclado", () => {
    open();
    tab(trigger(), item());
    act(() => item().click());
    expect(archived).toEqual([true]);
    expect(menu()).toBeNull();
  });
});
