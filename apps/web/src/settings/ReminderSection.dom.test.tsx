// @vitest-environment happy-dom
import axe from "axe-core";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { installFakeCanvas } from "../a11y-check.ts";
import { LanguageContext } from "../language/language.ts";
import { ReminderSection } from "./ReminderSection.tsx";

let root: Root;
const toggle = () => document.querySelector<HTMLInputElement>('input[type="checkbox"]')!;
const time = () => document.querySelector<HTMLInputElement>('input[type="time"]')!;

beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  installFakeCanvas();
  document.documentElement.lang = "pt-BR";
  document.title = "Tino";
  document.body.innerHTML = "<main><h1>Configurações</h1><div></div></main>";
  root = createRoot(document.querySelector("main div")!);
});

afterEach(() => {
  act(() => root.unmount());
  document.body.replaceChildren();
  vi.unstubAllGlobals();
});

function bridge(get: unknown = { enabled: false, time: "19:00" }) {
  const set = vi.fn(async (_value: unknown) => true);
  vi.stubGlobal("tinoReminder", { get: vi.fn(async () => get), set });
  return set;
}

async function render() {
  await act(async () => root.render(<ReminderSection />));
}

/** O React só vê a troca de um campo controlado pelo setter nativo. */
function type(value: string) {
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(time(), value);
  time().dispatchEvent(new Event("input", { bubbles: true }));
}

it("no navegador não aparece", async () => {
  vi.stubGlobal("tinoReminder", undefined);
  await render();
  expect(document.querySelector("section")).toBeNull();
});

it.each([null, { enabled: "sim" }])("com resposta inválida (%j) não aparece", async (value) => {
  bridge(value);
  await render();
  expect(document.querySelector("section")).toBeNull();
});

it("mostra a preferência salva e grava o liga/desliga e o horário", async () => {
  const set = bridge();
  await render();
  expect(toggle().checked).toBe(false);
  expect(time().value).toBe("19:00");
  await act(async () => toggle().click());
  expect(set).toHaveBeenLastCalledWith({ enabled: true, time: "19:00" });
  await act(async () => type("08:30"));
  expect(set).toHaveBeenLastCalledWith({ enabled: true, time: "08:30" });
  await act(async () => type(""));
  expect(set).toHaveBeenCalledTimes(2);
  const report = await axe.run(document, { rules: { "color-contrast": { enabled: false } } });
  expect(report.violations.map((violation) => violation.id)).toEqual([]);
});

it("avisa quando não consegue salvar e mantém o que estava salvo", async () => {
  const set = bridge();
  set.mockResolvedValueOnce(false);
  await render();
  await act(async () => toggle().click());
  expect(document.querySelector('[role="alert"]')?.textContent).toBe("Não deu para salvar o lembrete. Tente de novo.");
  expect(toggle().checked).toBe(false);
});

it("em inglês", async () => {
  bridge();
  await act(async () => root.render(<LanguageContext value="en"><ReminderSection /></LanguageContext>));
  expect(document.querySelector("h2")?.textContent).toBe("Daily reminder");
  expect(document.body.textContent).toContain("Remind me to review");
});
