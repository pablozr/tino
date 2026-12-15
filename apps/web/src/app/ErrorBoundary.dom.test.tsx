// @vitest-environment happy-dom
// Card 322: tela de falha inesperada, com a ponte do desktop falsa.
import axe from "axe-core";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { LanguageContext } from "../language/language.ts";
import { ErrorBoundary, ErrorScreen } from "./ErrorBoundary.tsx";

let root: Root;
let host: HTMLElement;

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  document.documentElement.lang = "pt-BR";
  document.title = "Tino";
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
});

afterEach(() => {
  act(() => root.unmount());
  document.body.replaceChildren();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

async function render(element = <ErrorScreen />) {
  await act(async () => root.render(element));
}

const buttons = () => [...host.querySelectorAll("button")];

it("no navegador, mostra o título e só Recarregar, com o foco no título", async () => {
  vi.stubGlobal("tinoFolders", undefined);
  const reload = vi.fn();
  await render(<ErrorScreen onReload={reload} />);
  expect(host.textContent).toContain("Não foi possível mostrar esta tela");
  expect(host.textContent).toContain("Recarregue para tentar de novo.");
  expect(buttons().map((button) => button.textContent)).toEqual(["Recarregar"]);
  expect(document.activeElement).toBe(host.querySelector("h1"));
  await act(async () => buttons()[0]?.click());
  expect(reload).toHaveBeenCalledOnce();
});

it("no desktop, abre a pasta de logs", async () => {
  const openLogs = vi.fn(async () => true);
  vi.stubGlobal("tinoFolders", { openLogs });
  await render(<ErrorScreen onReload={() => {}} />);
  const logs = buttons().find((button) => button.textContent?.includes("Abrir pasta de logs"));
  expect(logs).toBeDefined();
  await act(async () => logs?.click());
  expect(openLogs).toHaveBeenCalledOnce();
});

it("captura a falha de uma tela e troca a árvore pelo aviso", async () => {
  vi.stubGlobal("tinoFolders", undefined);
  const logged = vi.spyOn(console, "error").mockImplementation(() => {});
  function Broken(): never {
    throw new Error("tela quebrada");
  }
  await render(
    <ErrorBoundary>
      <Broken />
    </ErrorBoundary>,
  );
  expect(host.textContent).toContain("Não foi possível mostrar esta tela");
  expect(buttons().map((button) => button.textContent)).toEqual(["Recarregar"]);
  logged.mockRestore();
});

it("não deixa violação séria no axe", async () => {
  await render();
  const report = await axe.run(document, { rules: { "color-contrast": { enabled: false } } });
  expect(report.passes.length).toBeGreaterThan(5);
  expect(report.violations.map((violation) => violation.id)).toEqual([]);
});

it("em inglês, traduz o aviso e as ações", async () => {
  vi.stubGlobal("tinoFolders", { openLogs: vi.fn(async () => true) });
  await render(<LanguageContext value="en"><ErrorScreen onReload={() => {}} /></LanguageContext>);
  expect(host.querySelector("h1")?.textContent).toBe("Couldn't show this screen");
  expect(buttons().map((button) => button.textContent)).toEqual(["Reload", "Open logs folder"]);
});
