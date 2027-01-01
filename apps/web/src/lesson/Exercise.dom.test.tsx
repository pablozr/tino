// @vitest-environment happy-dom
// A ordem mostrada muda; o que vai para o servidor é sempre o número original. E todo exercício pede o porquê.
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { PublicLesson, SubmitExerciseRequest } from "@tino/core";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { resetDrafts } from "../tutor/draftStore.ts";
import { Exercise } from "./Exercise.tsx";

const ORDERS = [[1, 2, 3], [1, 3, 2], [2, 1, 3], [2, 3, 1], [3, 1, 2], [3, 2, 1]];
const exercise: PublicLesson["exercise"] = { kind: "decidir", prompt: "O quê?", options: ["A", "B", "C"] };

let root: Root;
let host: HTMLElement;
let posts: SubmitExerciseRequest[];

beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  posts = [];
  vi.stubGlobal("fetch", (_url: string, init?: RequestInit) => {
    if (init?.method === "POST") posts.push(JSON.parse(String(init.body)) as SubmitExerciseRequest);
    return Promise.resolve(new Response("{}", { status: 500 }));
  });
  host = document.body.appendChild(document.createElement("main"));
  root = createRoot(host);
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
  resetDrafts();
  vi.unstubAllGlobals();
});

const render = (optionOrder?: number[], given = exercise) =>
  act(() =>
    root.render(
      <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: Infinity } } })}>
        <Exercise key={String(optionOrder)} courseId="sd" lessonId="01-a" exercise={given} optionOrder={optionOrder} result={null} />
      </QueryClientProvider>,
    ),
  );
const radios = () => [...host.querySelectorAll<HTMLElement>('[role="radio"]')];
const labels = () => radios().map((radio) => radio.textContent?.charAt(0));
const checked = () => radios().filter((radio) => radio.getAttribute("aria-checked") === "true").map((radio) => radio.textContent?.charAt(0));
const press = (init: KeyboardEventInit, target: EventTarget = window) => act(async () => { target.dispatchEvent(new KeyboardEvent("keydown", { bubbles: true, ...init })); });
const field = () => host.querySelector<HTMLInputElement | HTMLTextAreaElement>('input[type="text"], textarea')!;
const unknown = () => host.querySelector<HTMLInputElement>('input[type="checkbox"]')!;
const sure = () => [...host.querySelectorAll("button")].find((button) => button.textContent?.includes("Tenho certeza"))!;
const write = (text: string) =>
  act(() => {
    Object.getOwnPropertyDescriptor(Object.getPrototypeOf(field()), "value")?.set?.call(field(), text);
    field().dispatchEvent(new Event("input", { bubbles: true }));
  });
const send = async () => {
  await act(async () => sure().click());
  await act(async () => { await new Promise((resolve) => setTimeout(resolve, 10)); });
};

describe("ordem das opções", () => {
  it.each(ORDERS)("em qualquer ordem (%i, %i, %i) clique e número enviam o número original", async (...order) => {
    for (const [index, original] of order.entries()) {
      for (const by of ["clique", "número"]) {
        resetDrafts();
        render();
        render(order);
        expect(labels()).toEqual(order.map((number) => "ABC"[number - 1]));
        if (by === "clique") await act(async () => radios()[index]!.click());
        else await press({ key: String(index + 1) });
        expect(checked()).toEqual(["ABC"[original - 1]]);
        expect(radios()[index]!.getAttribute("aria-keyshortcuts")).toBe(String(index + 1));
        write("porque sim");
        await send();
        expect(posts.at(-1)).toMatchObject({ option: original, text: "porque sim" });
      }
    }
  });

  it("as setas andam na ordem mostrada e só a marcada fica no Tab", async () => {
    render([3, 1, 2]);
    await press({ key: "1" });
    await press({ key: "ArrowDown" }, radios()[0]);
    expect(checked()).toEqual(["A"]);
    expect(document.activeElement).toBe(radios()[1]);
    expect(radios().map((radio) => radio.tabIndex)).toEqual([-1, 0, -1]);
    await press({ key: "End" }, radios()[1]);
    expect(checked()).toEqual(["B"]);
  });

  it("sem ordem do servidor, fica a original", () => {
    render();
    expect(labels()).toEqual(["A", "B", "C"]);
  });
});

describe("o porquê", () => {
  it("é pedido mesmo sem answerLabel, e os botões de envio esperam por ele", async () => {
    render();
    expect(host.textContent).toContain("Por que essa opção?");
    await act(async () => radios()[0]!.click());
    expect(sure().disabled).toBe(true);
    expect(document.getElementById(field().getAttribute("aria-describedby")!)?.textContent).toContain("Para enviar");
    await press({ key: "2", code: "Digit2", altKey: true });
    expect(posts).toEqual([]);
    write("   ");
    expect(sure().disabled).toBe(true);
    write("porque sim");
    expect(sure().disabled).toBe(false);
    expect(host.textContent).not.toContain("Para enviar");
  });

  it("dá para declarar que não sabe explicar: envia sem texto e guarda o que foi escrito", async () => {
    render();
    await act(async () => radios()[1]!.click());
    write("acho que");
    await act(async () => unknown().click());
    expect(field().disabled).toBe(true);
    expect(sure().disabled).toBe(false);
    await send();
    expect(posts).toMatchObject([{ option: 2, text: "" }]);
    await act(async () => unknown().click());
    expect(field().value).toBe("acho que");
  });

  it("a declaração sobrevive a sair da aula e voltar", async () => {
    render([1, 2, 3]);
    await act(async () => unknown().click());
    render([3, 2, 1]);
    expect(unknown().checked).toBe(true);
  });

  it("exercício só de texto também aceita a declaração", async () => {
    render(undefined, { kind: "explicar", prompt: "Explique." });
    expect(sure().disabled).toBe(true);
    await act(async () => unknown().click());
    await send();
    expect(posts).toMatchObject([{ text: "" }]);
  });
});

describe("escolha sem opção marcada", () => {
  it("não envia, nem por atalho, e diz o motivo a quem ouve e a quem vê", async () => {
    render();
    write("porque sim");
    const group = host.querySelector('[role="radiogroup"]')!;
    const hint = () => document.getElementById(group.getAttribute("aria-describedby") ?? "")?.textContent;
    expect(sure().disabled).toBe(true);
    expect(group.getAttribute("aria-required")).toBe("true");
    expect(hint()).toBe("Para enviar, escolha uma opção.");
    await act(async () => unknown().click());
    await press({ altKey: true, code: "Digit3" });
    await send();
    expect(posts).toEqual([]);

    await press({ key: "2" });
    expect(sure().disabled).toBe(false);
    expect(group.hasAttribute("aria-describedby")).toBe(false);
    await send();
    expect(posts).toMatchObject([{ option: 2 }]);
  });
});
