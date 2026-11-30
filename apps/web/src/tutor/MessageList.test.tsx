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

  it("durante o turno não repete a mensagem já gravada e mostra 'Respondendo'", () => {
    const turn = startTurn("Nova pergunta", 0);
    const html = renderToStaticMarkup(<MessageList entries={[{ ...entries[0]!, text: "Nova pergunta" }]} turn={turn} opening={null} />);
    expect(html.match(/Nova pergunta/g)).toHaveLength(1);
    expect(html).toContain("Respondendo…");
  });

  it("explica o erro do orientador em pt-BR", () => {
    const turn = { ...startTurn("x", 0), running: false, error: { kind: "limit" as const, message: "429" } };
    const html = renderToStaticMarkup(<MessageList entries={[]} turn={turn} opening={null} />);
    expect(html).toContain("O orientador não respondeu: o limite da assinatura foi atingido.");
  });
});
