import { describe, expect, it } from "vitest";
import { applyChatEvent, readChatStream, startTurn } from "./chat-stream.ts";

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
  it("o status some no próximo texto e o texto se acumula", () => {
    let turn = startTurn("oi", 2);
    turn = applyChatEvent(turn, { type: "status", text: "Escrevendo" });
    expect(turn.status).toBe("Escrevendo");
    turn = applyChatEvent(turn, { type: "text", text: "a" });
    turn = applyChatEvent(turn, { type: "text", text: "b" });
    expect(turn).toMatchObject({ text: "ab", status: null, running: true });
  });

  it("guarda ações e erro, e o done encerra o turno", () => {
    let turn = startTurn("oi", 0);
    turn = applyChatEvent(turn, { type: "action", action: { verb: "changed", target: "plan", label: "Plano" } });
    turn = applyChatEvent(turn, { type: "error", kind: "limit", message: "x" });
    turn = applyChatEvent(turn, { type: "status", text: "…" });
    turn = applyChatEvent(turn, { type: "done", entry: { at: "2026-05-04T10:00:00.000Z", role: "assistant", text: "" } });
    expect(turn).toMatchObject({ running: false, status: null, error: { kind: "limit" } });
    expect(turn.actions).toHaveLength(1);
  });
});
