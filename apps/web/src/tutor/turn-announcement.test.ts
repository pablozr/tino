import { describe, expect, it } from "vitest";
import { startTurn } from "./chat-stream.ts";
import { announcements, nextAnnouncement } from "./turn-announcement.ts";

const running = startTurn("Oi", 0, 0);

describe("nextAnnouncement", () => {
  it("diz uma frase só enquanto a resposta chega, sem o texto", () => {
    expect(nextAnnouncement("", running)).toBe(announcements.responding);
    expect(nextAnnouncement(announcements.responding, { ...running, draft: "Funções puras são" })).toBe(announcements.responding);
  });

  it("avisa a resposta pronta no fim e mantém o aviso quando o turno some", () => {
    const ready = nextAnnouncement(announcements.responding, { ...running, running: false, text: "Pronto" });
    expect(ready).toBe(announcements.ready);
    expect(nextAnnouncement(ready, null)).toBe(announcements.ready);
  });

  it("turno que some ainda respondendo foi parado", () => {
    expect(nextAnnouncement(announcements.responding, null)).toBe(announcements.stopped);
  });

  it("erro diz o motivo, mesmo sem tipo", () => {
    expect(nextAnnouncement("", { ...running, running: false, error: { kind: "limit", message: "429" } })).toBe(
      "O orientador não respondeu: o limite da assinatura foi atingido.",
    );
    const noKind = { ...running, running: false, error: { message: "caiu" } } as typeof running;
    expect(nextAnnouncement("", noKind)).toBe("O orientador não respondeu: erro inesperado.");
  });

  it("sem turno e sem aviso anterior, fica calado", () => {
    expect(nextAnnouncement("", null)).toBe("");
  });
});
