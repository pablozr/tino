import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { startCodexCheck } from "./CodexConnect.tsx";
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
  // Codex já conectado (card 215): o seletor abre com os dois motores.
  const on = renderToStaticMarkup(<EnginesNotice picker codex="conectado" />);

  it("a flag vem desligada por padrão: a tela fica igual à do card 210", () => {
    expect(renderToStaticMarkup(<EnginesNotice />)).toBe(renderToStaticMarkup(<EnginesNotice picker={false} />));
  });

  it("com a flag ligada usa a lista simulada, com o seletor aberto", () => {
    expect(on).toMatch(/>Codex<\/span><\/label><span id="[^"]+" class="[^"]*">Conectado, pela sua assinatura do ChatGPT<\/span>/);
    expect(on).not.toMatch(/<fieldset[^>]*disabled/);
    expect(on).not.toMatch(/<input[^>]*disabled/);
    expect(on).not.toContain("A troca abre");
  });

  it("a escolha aparece no bloco, num status que o leitor de tela anuncia", () => {
    expect(on).toMatch(/<input type="radio"[^>]*checked=""[^>]*value="claude"\/>/);
    expect(on).toMatch(/<p role="status" class="[^"]*">Próximas conversas: <strong>Claude<\/strong><\/p>/);
    const codex = renderToStaticMarkup(<EnginesNotice picker codex="conectado" current="codex" />);
    expect(codex).toMatch(/<input type="radio"[^>]*checked=""[^>]*value="codex"\/>/);
    expect(codex).toContain("Próximas conversas: <strong>Codex</strong>");
  });

  it("avisa que é simulado e continua sem gravar nada", () => {
    expect(on).toContain("Lista simulada: a escolha não é salva nem enviada.");
    expect(on).not.toMatch(/<(button|form|a)\b/);
  });

  it("só troca para um motor conectado da lista", () => {
    expect(pickEngine(simulatedEngines("conectado"), "claude", "codex")).toBe("codex");
    expect(pickEngine(engines, "claude", "codex")).toBe("claude");
    expect(pickEngine(simulatedEngines("desconectado"), "claude", "codex")).toBe("claude");
    expect(pickEngine(simulatedEngines("conectado"), "claude", "gemini")).toBe("claude");
  });
});

describe("EnginesNotice: conectar o Codex (card 215)", () => {
  const states = ["desconectado", "conectando", "conectado"] as const;
  const view = Object.fromEntries(states.map((state) => [state, renderToStaticMarkup(<EnginesNotice picker codex={state} />)]));

  it("com a flag desligada não aparece passo a passo nem botão", () => {
    const off = renderToStaticMarkup(<EnginesNotice />);
    expect(off).not.toContain("Conectar o Codex");
    expect(off).not.toMatch(/<button\b/);
  });

  it("desconectado: estado simples, passo a passo e botão para conferir; seletor travado", () => {
    const html = view.desconectado;
    expect(html).toMatch(/>Codex<\/span><\/label><span id="[^"]+" class="[^"]*">Não conectado<\/span>/);
    expect(html).toMatch(/<section class="[^"]*" aria-labelledby="([^"]+)"><p id="\1" class="[^"]*">Conectar o Codex<\/p>/);
    expect(html).toMatch(/<ol class="[^"]*"><li>Instale o Codex CLI no computador.<\/li><li>Faça login no Codex com a sua conta do ChatGPT.<\/li><li>Volte aqui e confira o login.<\/li><\/ol>/);
    expect(html).toContain("Conectar é só fazer login na sua conta: o tino não pede nem guarda senha.");
    expect(html).toMatch(/<button type="button" class="[^"]*">Conferir login<\/button>/);
    expect(html).toMatch(/<fieldset[^>]*disabled=""/);
    expect(html).toContain("A troca abre quando houver outro motor conectado.");
  });

  it("conectando: o botão segue focável, avisa que está conferindo e o leitor de tela ouve o estado", () => {
    const html = view.conectando;
    expect(html).toContain(">Conferindo o login…</span>");
    expect(html).toMatch(/<button type="button" class="[^"]*" aria-disabled="true">Conferindo…<\/button>/);
    expect(html).not.toMatch(/<button[^>]* disabled/);
    expect(html).toContain('<p role="status" class="');
    expect(html).toContain(">Conferindo o login do Codex…</p>");
  });

  it("conectado: some o passo a passo, o seletor abre e o aviso diz que já dá para escolher", () => {
    const html = view.conectado;
    expect(html).toContain(">Conectado, pela sua assinatura do ChatGPT</span>");
    expect(html).not.toMatch(/<(ol|button)\b/);
    expect(html).not.toMatch(/<fieldset[^>]*disabled/);
    expect(html).toContain(">Codex conectado. Já dá para escolher o motor acima.</p>");
  });

  it("o botão só avança a partir de desconectado", () => {
    expect(startCodexCheck("desconectado")).toBe("conectando");
    expect(startCodexCheck("conectando")).toBe("conectando");
    expect(startCodexCheck("conectado")).toBe("conectado");
  });

  it("não chama servidor nem guarda nada: sem formulário, link ou campo de senha", () => {
    for (const state of states) expect(view[state]).not.toMatch(/<(form|a)\b|type="password"/);
  });
});
