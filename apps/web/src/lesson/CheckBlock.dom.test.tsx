// @vitest-environment happy-dom
// Tentar antes de ver: a checagem pede a tentativa, compara e deixa o aluno se avaliar.
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { LanguageContext } from "../language/language.ts";
import { resetDrafts } from "../tutor/draftStore.ts";
import { CheckBlock } from "./CheckBlock.tsx";

let root: Root;
let host: HTMLElement;
const fetchSpy = vi.fn();

beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.stubGlobal("fetch", fetchSpy);
  host = document.body.appendChild(document.createElement("main"));
  root = createRoot(host);
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
  resetDrafts();
  fetchSpy.mockReset();
  vi.unstubAllGlobals();
});

const render = (language: "pt" | "en" = "pt", lessonId = "01-a") =>
  act(() =>
    root.render(
      <LanguageContext value={language}>
        <CheckBlock key={lessonId} courseId="sd" lessonId={lessonId} check={{ question: "Quem ordena?", answer: "O líder." }} />
      </LanguageContext>,
    ),
  );
const button = (name: string) => [...host.querySelectorAll("button")].find((b) => b.textContent?.trim() === name);
const click = (name: string) => act(() => button(name)!.click());
const field = () => host.querySelector("textarea");
const type = (value: string) =>
  act(() => {
    Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")?.set?.call(field(), value);
    field()!.dispatchEvent(new Event("input", { bubbles: true }));
  });

describe("CheckBlock: tentar antes de ver", () => {
  it("só compara com texto que não seja só espaço, e o campo tem rótulo", () => {
    render();
    expect(field()!.closest("label")?.textContent).toContain("Sua tentativa");
    expect(button("Comparar com a resposta")!.disabled).toBe(true);
    type("   \n ");
    expect(button("Comparar com a resposta")!.disabled).toBe(true);
    expect(host.textContent).not.toContain("O líder.");
    type("o líder");
    expect(button("Comparar com a resposta")!.disabled).toBe(false);
  });

  it("ao comparar, mostra a tentativa só para leitura antes da resposta, com o foco na resposta e sem rede", () => {
    render();
    type("acho que é o líder");
    click("Comparar com a resposta");
    expect(field()!.readOnly).toBe(true);
    expect(field()!.value).toBe("acho que é o líder");
    expect(document.activeElement?.textContent?.trim()).toBe("O líder.");
    expect(field()!.compareDocumentPosition(document.activeElement!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(button("Comparar com a resposta")).toBeUndefined();
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("“Não sei ainda” revela sem texto", () => {
    render();
    click("Não sei ainda");
    expect(field()).toBeNull();
    expect(document.activeElement?.textContent?.trim()).toBe("O líder.");
    expect(button("Acertei")).toBeDefined();
  });

  it("autoavaliação: só aparece depois de revelar; Em parte e Errei sugerem reler", () => {
    render();
    expect(button("Acertei")).toBeUndefined();
    click("Não sei ainda");
    const group = host.querySelector('[role="group"]')!;
    expect(group.getAttribute("aria-label")).toBe("Como você foi?");
    const status = host.querySelector('[role="status"]')!;
    expect(status.textContent).toBe("");
    for (const name of ["Acertei", "Em parte", "Errei"]) expect(button(name)!.getAttribute("aria-pressed")).toBe("false");
    click("Em parte");
    expect(button("Em parte")!.getAttribute("aria-pressed")).toBe("true");
    expect(status.textContent).toContain("reler o trecho anterior");
    click("Acertei");
    expect(button("Em parte")!.getAttribute("aria-pressed")).toBe("false");
    expect(status.textContent).toBe("");
    click("Errei");
    expect(status.textContent).toContain("reler o trecho anterior");
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("a tentativa volta ao sair da aula e entrar de novo, sem vazar para outra aula", () => {
    render();
    type("meio pensado");
    render("pt", "02-b");
    expect(field()!.value).toBe("");
    render();
    expect(field()!.value).toBe("meio pensado");
  });

  it("em inglês", () => {
    render("en");
    expect(host.textContent).toContain("Your attempt");
    expect(button("Compare with the answer")).toBeDefined();
    click("I don't know yet");
    click("Partly");
    expect(button("I got it")).toBeDefined();
    expect(button("I missed it")).toBeDefined();
    expect(host.textContent).toContain("rereading the previous section");
  });
});
