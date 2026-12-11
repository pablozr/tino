import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { EnginesNotice, engines, pickEngine, simulatedEngines } from "./EnginesNotice.tsx";

describe("EnginesNotice", () => {
  const html = renderToStaticMarkup(<EnginesNotice picker={false} />);

  it("começa fechado, com o resumo Motores", () => {
    expect(html).toMatch(/^<details class="[^"]*"><summary>/);
    expect(html).not.toContain("<details open");
    expect(html).toContain("Motores</summary>");
  });

  it("lista cada motor com o estado", () => {
    expect(html).toMatch(/>Claude<\/span><\/label><span id="[^"]+" class="[^"]*">Conectado, pela sua assinatura<\/span>/);
    expect(html).toMatch(/>Codex<\/span><\/label><span id="[^"]+" class="[^"]*">Em breve<\/span>/);
  });

  it("o seletor já está no lugar, marcado no Claude e desabilitado com um só motor conectado", () => {
    expect(html).toMatch(/<fieldset class="[^"]*" disabled="" aria-describedby="([^"]+)"><legend class="sr-only">Motor em uso<\/legend>/);
    expect(html.match(/type="radio"/g)).toHaveLength(2);
    expect(html).toMatch(/<input type="radio"[^>]*checked=""[^>]*value="claude"\/>/);
    expect(html).not.toMatch(/<input[^>]*checked=""[^>]*value="codex"/);
    expect(html).toContain("A troca abre quando houver outro motor conectado.");
  });

  it("leitor de tela: cada opção tem o estado como descrição e o aviso descreve o grupo", () => {
    for (const id of ["claude", "codex"]) {
      const describedBy = html.match(new RegExp(`aria-describedby="([^"]+)"[^>]*value="${id}"`))?.[1];
      expect(describedBy).toBeTruthy();
      expect(html).toContain(`id="${describedBy}"`);
    }
    const hint = html.match(/<fieldset[^>]*aria-describedby="([^"]+)"/)?.[1];
    expect(html).toContain(`<p id="${hint}"`);
  });

  it("com dois motores conectados o seletor abre (preparado para a troca)", () => {
    const two = engines.map((engine) => ({ ...engine, connected: true }));
    const open = renderToStaticMarkup(<EnginesNotice list={two} picker={false} />);
    expect(open).not.toMatch(/<fieldset[^>]*disabled/);
    expect(open).not.toContain("A troca abre");
  });

  it("não grava nada: sem botão, formulário ou link", () => {
    expect(html).not.toMatch(/<(button|form|a)\b/);
  });
});

describe("EnginesNotice com a flag enginePicker (card 214)", () => {
  const on = renderToStaticMarkup(<EnginesNotice picker />);

  it("a flag vem desligada por padrão: a tela fica igual à do card 210", () => {
    expect(renderToStaticMarkup(<EnginesNotice />)).toBe(renderToStaticMarkup(<EnginesNotice picker={false} />));
  });

  it("com a flag ligada usa a lista simulada, com o seletor aberto", () => {
    expect(on).toMatch(/>Codex<\/span><\/label><span id="[^"]+" class="[^"]*">Conectado \(simulado\)<\/span>/);
    expect(on).not.toMatch(/<fieldset[^>]*disabled/);
    expect(on).not.toMatch(/<input[^>]*disabled/);
    expect(on).not.toContain("A troca abre");
  });

  it("a escolha aparece no bloco, num status que o leitor de tela anuncia", () => {
    expect(on).toMatch(/<input type="radio"[^>]*checked=""[^>]*value="claude"\/>/);
    expect(on).toMatch(/<p role="status" class="[^"]*">Próximas conversas: <strong>Claude<\/strong><\/p>/);
    const codex = renderToStaticMarkup(<EnginesNotice picker current="codex" />);
    expect(codex).toMatch(/<input type="radio"[^>]*checked=""[^>]*value="codex"\/>/);
    expect(codex).toContain("Próximas conversas: <strong>Codex</strong>");
  });

  it("avisa que é simulado e continua sem gravar nada", () => {
    expect(on).toContain("Lista simulada: a escolha não é salva nem enviada.");
    expect(on).not.toMatch(/<(button|form|a)\b/);
  });

  it("só troca para um motor conectado da lista", () => {
    expect(pickEngine(simulatedEngines, "claude", "codex")).toBe("codex");
    expect(pickEngine(engines, "claude", "codex")).toBe("claude");
    expect(pickEngine(simulatedEngines, "claude", "gemini")).toBe("claude");
  });
});
