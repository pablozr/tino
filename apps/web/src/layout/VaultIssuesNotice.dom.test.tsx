// @vitest-environment happy-dom
import type { VaultIssue } from "@tino/core";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { LanguageContext } from "../language/language.ts";
import { VaultIssuesNotice } from "./VaultIssuesNotice.tsx";

const issue = (path: string) => ({ path, message: "JSON malformado. O arquivo foi guardado como cópia." });

let root: Root;
let host: HTMLElement;

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  vi.stubGlobal("tinoFolders", undefined);
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

async function render(issues: VaultIssue[], language: "pt" | "en" = "pt") {
  await act(async () => root.render(
    <LanguageContext value={language}>
      <VaultIssuesNotice issues={issues} />
    </LanguageContext>,
  ));
}

const buttons = () => [...host.querySelectorAll("button")];

describe("VaultIssuesNotice", () => {
  it("sem problemas, não ocupa espaço", () => {
    expect(renderToStaticMarkup(<VaultIssuesNotice issues={[]} />)).toBe("");
  });

  it("em português, explica o problema, lista os arquivos e deixa abrir a pasta dos estudos", async () => {
    const openStudies = vi.fn(async () => true);
    vi.stubGlobal("tinoFolders", { openStudies });
    await render([issue("hoje.json"), issue("cursos/sistemas-distribuidos/COURSE.md")]);

    expect(host.querySelector('[role="alert"]')).not.toBeNull();
    expect(host.textContent).toContain("Alguns arquivos dos seus estudos não puderam ser lidos");
    expect(host.textContent).toContain("2 arquivos com problema");
    expect(host.textContent).toContain("hoje.json");
    expect(host.textContent).toContain("cursos/sistemas-distribuidos/COURSE.md");
    expect(host.textContent).toContain("sem apagar nada");
    expect(host.textContent).toContain("continuar");
    expect(host.textContent).not.toContain("JSON malformado");
    expect(buttons().map((button) => button.textContent)).toEqual(["Abrir pasta dos estudos", "Continuar"]);

    await act(async () => buttons()[0]?.click());
    expect(openStudies).toHaveBeenCalledOnce();
  });

  it("arquivo de uma versão mais nova pede para atualizar o Tino, à parte dos quebrados e sem mandar consertar", async () => {
    vi.stubGlobal("tinoFolders", { openStudies: async () => true });
    const newer: VaultIssue = { ...issue("revisao.json"), newer: true };
    await render([newer]);
    expect(host.textContent).toContain("versão mais nova do Tino");
    expect(host.textContent).toContain("Atualize o Tino antes de continuar");
    expect(host.textContent).not.toMatch(/corrija|\.invalid-/);
    expect(buttons().map((button) => button.textContent)).toEqual(["Entendi"]);

    await render([newer, issue("hoje.json")], "en");
    const [first, second] = host.querySelectorAll('[role="alert"]');
    expect(first?.textContent).toContain("newer version of Tino");
    expect(first?.textContent).not.toContain("hoje.json");
    expect(second?.textContent).toContain("1 file with a problem");
  });

  it("em inglês, traduz tudo e o botão Continuar fecha o aviso", async () => {
    await render([issue("revisao.json")], "en");

    expect(host.textContent).toContain("Some files in your courses folder could not be read");
    expect(host.textContent).toContain("1 file with a problem");
    expect(host.textContent).toContain("The original was kept");
    expect(host.textContent).toContain("revisao.json");
    expect(host.textContent).toContain("To recover the content");
    expect(host.textContent).not.toContain("Abrir pasta dos estudos");
    expect(buttons().map((button) => button.textContent)).toEqual(["Continue"]);

    await act(async () => buttons()[0]?.click());
    expect(host.textContent).toBe("");
  });
});
