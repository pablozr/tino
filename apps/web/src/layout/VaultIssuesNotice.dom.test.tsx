// @vitest-environment happy-dom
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

async function render(issues: { path: string; message: string }[], language: "pt" | "en" = "pt") {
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
