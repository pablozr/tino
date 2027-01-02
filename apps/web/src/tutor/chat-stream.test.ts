import { describe, expect, it } from "vitest";
import { applyChatEvent, readChatStream, startTurn, turnBusy, turnText, visibleTurn } from "./chat-stream.ts";

function streamOf(...chunks: string[]) {
  const encoder = new TextEncoder();
  return new ReadableStream<Uint8Array>({
    start(controller) {
      for (const chunk of chunks) controller.enqueue(encoder.encode(chunk));
      controller.close();
    },
  });
}

async function collect(body: ReadableStream<Uint8Array>) {
  const events = [];
  for await (const event of readChatStream(body)) events.push(event);
  return events;
}

describe("readChatStream", () => {
  it("junta linhas partidas entre pedaços e entende todos os tipos de evento", async () => {
    const lines = [
      { type: "status", text: "Escrevendo a aula 03 (opus)…" },
      { type: "text", text: "olá" },
      { type: "action", action: { verb: "created", target: "lesson", label: "Aula 03" } },
      { type: "done", entry: { at: "2026-05-04T10:00:00.000Z", role: "assistant", text: "olá" } },
    ].map((event) => JSON.stringify(event));
    const raw = `${lines.join("\n")}\n`;
    const events = await collect(streamOf(raw.slice(0, 30), raw.slice(30, 90), raw.slice(90)));
    expect(events.map((event) => event.type)).toEqual(["status", "text", "action", "done"]);
  });

  it("lê a última linha mesmo sem quebra final", async () => {
    const events = await collect(streamOf('{"type":"text","text":"a"}\n{"type":"text","text":"b"}'));
    expect(events).toHaveLength(2);
  });

  it("rejeita uma linha fora do esquema", async () => {
    await expect(collect(streamOf('{"type":"nope"}\n'))).rejects.toThrow();
  });
});

describe("applyChatEvent", () => {
  it("o status some no próximo texto e os blocos se juntam com linha em branco", () => {
    let turn = startTurn("oi", 2, 0);
    turn = applyChatEvent(turn, { type: "status", text: "Escrevendo" }, 1);
    expect(turn.status).toBe("Escrevendo");
    turn = applyChatEvent(turn, { type: "text", text: "a" }, 2);
    turn = applyChatEvent(turn, { type: "text", text: "b" }, 3);
    expect(turn).toMatchObject({ text: "a\n\nb", status: null, running: true });
  });

  it("o rascunho acumula e o texto final o zera", () => {
    let turn = startTurn("oi", 0, 0);
    turn = applyChatEvent(turn, { type: "text_delta", text: "Ol" }, 1);
    turn = applyChatEvent(turn, { type: "text_delta", text: "á" }, 2);
    expect(turn).toMatchObject({ draft: "Olá", text: "" });
    expect(turnText(turn)).toBe("Olá");
    turn = applyChatEvent(turn, { type: "text", text: "Olá, mundo." }, 3);
    expect(turn).toMatchObject({ draft: "", text: "Olá, mundo." });
    turn = applyChatEvent(turn, { type: "text_delta", text: "Mais" }, 4);
    expect(turnText(turn)).toBe("Olá, mundo.\n\nMais");
  });

  it("acumula o pensamento e acompanha os passos até o fim, inclusive com falha", () => {
    let turn = startTurn("oi", 0, 100);
    turn = applyChatEvent(turn, { type: "thinking", text: "Vou " }, 150);
    turn = applyChatEvent(turn, { type: "thinking", text: "ler." }, 200);
    turn = applyChatEvent(turn, { type: "step_start", id: "a", kind: "read", label: "Leu a aula", detail: "x.md" }, 300);
    expect(turn).toMatchObject({ thinking: "Vou ler.", lastActivityAt: 300 });
    expect(turnBusy(turn)).toBe(true);
    turn = applyChatEvent(turn, { type: "step_end", id: "a", ok: false, ms: 120 }, 420);
    expect(turn.steps).toEqual([{ id: "a", kind: "read", label: "Leu a aula", detail: "x.md", ok: false, ms: 120 }]);
    expect(turn.lastActivityAt).toBe(420);
    expect(turnBusy(turn)).toBe(true);
    turn = applyChatEvent(turn, { type: "text", text: "Pronto." }, 500);
    expect(turnBusy(turn)).toBe(false);
  });

  it("guarda ações e erro, e o done encerra o turno", () => {
    let turn = startTurn("oi", 0, 0);
    turn = applyChatEvent(turn, { type: "action", action: { verb: "changed", target: "plan", label: "Plano" } }, 1);
    turn = applyChatEvent(turn, { type: "error", kind: "limit", message: "x" }, 2);
    turn = applyChatEvent(turn, { type: "status", text: "…" }, 3);
    turn = applyChatEvent(turn, { type: "done", entry: { at: "2026-05-04T10:00:00.000Z", role: "assistant", text: "" } }, 4);
    expect(turn).toMatchObject({ running: false, status: null, error: { kind: "limit" } });
    expect(turn.actions).toHaveLength(1);
  });
});

describe("visibleTurn", () => {
  const before = { at: "2026-05-04T09:00:00.000Z", role: "assistant" as const, text: "antes" };
  const question = { at: "2026-05-04T10:00:00.500Z", role: "user" as const, text: "crie uma aula" };
  const running = { message: "crie uma aula", startedAt: "2026-05-04T10:00:00.000Z", status: "Escrevendo a aula" };

  it("página recarregada: monta o turno do servidor, sem repetir a pergunta já gravada", () => {
    const turn = visibleTurn(null, { entries: [before, question], running });
    expect(turn).toMatchObject({ user: "crie uma aula", baseline: 1, running: true, status: "Escrevendo a aula" });
    expect(visibleTurn(null, { entries: [before], running })?.baseline).toBe(1);
  });

  it("nova tentativa vista de outra aba: a pergunta gravada antes do turno não aparece duas vezes", () => {
    const old = { ...question, at: "2026-05-04T09:30:00.000Z" };
    expect(visibleTurn(null, { entries: [before, old], running })?.baseline).toBe(1);
    const reply = { at: "2026-05-04T10:00:05.000Z", role: "assistant" as const, text: "pronto" };
    expect(visibleTurn(null, { entries: [before, old, reply], running })?.baseline).toBe(1);
  });

  it("o turno desta janela vale enquanto chega; sem nada rodando, não há turno", () => {
    const local = startTurn("crie uma aula", 1, 0);
    expect(visibleTurn(local, { entries: [before, question], running })).toBe(local);
    expect(visibleTurn(null, { entries: [before, question], running: null })).toBeNull();
    expect(visibleTurn(null, undefined)).toBeNull();
  });

  it("conexão perdida: dá lugar ao servidor quando a pergunta está gravada, e fica quando não está", () => {
    const lost = { ...startTurn("crie uma aula", 1, 0), running: false, lost: true };
    expect(visibleTurn(lost, { entries: [before, question], running })?.running).toBe(true);
    expect(visibleTurn(lost, { entries: [before, question], running: null })).toBeNull();
    expect(visibleTurn(lost, { entries: [before], running: null })).toBe(lost);
  });
});
