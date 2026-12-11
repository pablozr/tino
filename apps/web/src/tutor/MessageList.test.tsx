import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { MessageList } from "./MessageList.tsx";
import { startTurn } from "./chat-stream.ts";

const entries = [
  { at: "2026-05-01T10:00:00.000Z", role: "user" as const, text: "Oi" },
  { at: "2026-05-01T10:00:01.000Z", role: "assistant" as const, text: "Olá" },
];

describe("MessageList", () => {
  it("mostra as entradas gravadas e a abertura quando não há conversa", () => {
    const html = renderToStaticMarkup(<MessageList entries={entries} turn={null} opening="Conte o que quer estudar." />);
    expect(html).toContain("Oi");
    expect(html).toContain("Olá");
    expect(html).toContain("Conte o que quer estudar.");
  });

  it("durante o turno não repete a mensagem já gravada e mostra o bloco Pensando", () => {
    const turn = startTurn("Nova pergunta", 0, 0);
    const html = renderToStaticMarkup(<MessageList entries={[{ ...entries[0]!, text: "Nova pergunta" }]} turn={turn} opening={null} />);
    expect(html.match(/Nova pergunta/g)).toHaveLength(1);
    expect(html).toContain("Pensando…");
  });

  it("explica o erro do orientador em pt-BR", () => {
    const turn = { ...startTurn("x", 0, 0), running: false, error: { kind: "limit" as const, message: "429" } };
    const html = renderToStaticMarkup(<MessageList entries={[]} turn={turn} opening={null} />);
    expect(html).toContain("O orientador não respondeu: o limite da assinatura foi atingido.");
  });

  it("entrada antiga sem activity não mostra bloco de atividade", () => {
    const html = renderToStaticMarkup(<MessageList entries={entries} turn={null} opening={null} />);
    expect(html).not.toContain("Pensou");
    expect(html).not.toContain("<details");
  });

  it("entrada com activity mostra o resumo recolhido", () => {
    const withActivity = [entries[0]!, { ...entries[1]!, activity: { ms: 3000, steps: [{ kind: "read" as const, label: "Leu a aula", ok: true, ms: 100 }] } }];
    const html = renderToStaticMarkup(<MessageList entries={withActivity} turn={null} opening={null} />);
    expect(html).toContain("Pensou por 3 s · leu 1 arquivo");
  });

  it("Refazer só aparece na última resposta e com o turno parado", () => {
    const two = [...entries, { at: "2026-05-01T10:01:00.000Z", role: "user" as const, text: "Mais" }, { at: "2026-05-01T10:01:01.000Z", role: "assistant" as const, text: "Claro" }];
    const html = renderToStaticMarkup(<MessageList entries={two} turn={null} opening={null} onRetry={() => {}} />);
    expect(html.match(/Refazer/g)).toHaveLength(1);
    expect(html.match(/Copiar/g)).toHaveLength(2);
    const running = renderToStaticMarkup(<MessageList entries={two} turn={startTurn("x", 4, 0)} opening={null} onRetry={() => {}} />);
    expect(running).not.toContain("Refazer");
  });

  it("mostra o parcial, o motivo da falha e Tentar de novo, sem cursor ativo", () => {
    const failed = { ...startTurn("x", 0, 0), running: false, draft: "Resposta parcial", error: { kind: "network" as const, message: "conexão caiu" } };
    const html = renderToStaticMarkup(<MessageList entries={[]} turn={failed} opening={null} onRetry={() => {}} />);
    expect(html).toContain("Resposta parcial");
    expect(html).toContain("A resposta parou no meio: sem conexão com o serviço.");
    expect(html).toContain("Tentar de novo");
    expect(html).not.toContain("streaming");
    const running = renderToStaticMarkup(<MessageList entries={[]} turn={{ ...failed, running: true }} opening={null} onRetry={() => {}} />);
    expect(running).not.toContain("Tentar de novo");
  });

  it("mostra o parcial interrompido e permite repetir a pergunta", () => {
    const stopped = { ...startTurn("x", 0, 0), running: false, interrupted: true, draft: "Começo da resposta" };
    const html = renderToStaticMarkup(<MessageList entries={[]} turn={stopped} opening={null} onRetry={() => {}} />);
    expect(html).toContain("Começo da resposta");
    expect(html).toContain("Interrompido");
    expect(html).toContain("Tentar de novo");
    expect(html).not.toContain("streaming");
  });

  it("mostra a marca da resposta interrompida quando reabre a conversa gravada", () => {
    const saved = [entries[0]!, { ...entries[1]!, text: "Começo da resposta", error: { kind: "unknown" as const, message: "Resposta interrompida." } }];
    const html = renderToStaticMarkup(<MessageList entries={saved} turn={null} opening={null} onRetry={() => {}} />);
    expect(html).toContain("Começo da resposta");
    expect(html).toContain("Interrompido");
    expect(html).toContain("Tentar de novo");
    expect(html).not.toContain("erro inesperado");
  });

  it("a lista não é região viva; só o aviso pequeno é, e ele não repete o texto", () => {
    const turn = { ...startTurn("x", 0, 0), draft: "Funções puras são", thinking: "pensando", steps: [{ id: "1", kind: "read" as const, label: "Leu a aula" }] };
    const html = renderToStaticMarkup(<MessageList entries={entries} turn={turn} opening={null} />);
    expect(html).not.toContain("aria-live");
    expect(html.match(/role="status"/g)).toHaveLength(1);
    const status = /<p role="status" class="sr-only">([^<]*)<\/p>/.exec(html)?.[1];
    expect(status).toBe("O orientador está respondendo.");
  });

  it("marca a resposta em andamento como ocupada, e só ela", () => {
    const running = renderToStaticMarkup(<MessageList entries={entries} turn={startTurn("x", 2, 0)} opening={null} />);
    expect(running.match(/aria-busy="true"/g)).toHaveLength(1);
    const done = renderToStaticMarkup(<MessageList entries={entries} turn={{ ...startTurn("x", 2, 0), running: false, text: "Pronto" }} opening={null} />);
    expect(done).not.toContain("aria-busy");
    expect(done).toContain("Resposta pronta.");
  });

  it("durante o rascunho aplica a classe do cursor", () => {
    const turn = { ...startTurn("x", 0, 0), draft: "Ol" };
    const html = renderToStaticMarkup(<MessageList entries={[]} turn={turn} opening={null} />);
    expect(html).toContain("streaming");
    expect(html).toContain("Ol");
  });
});
