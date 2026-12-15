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

  it("anuncia a interrupção quando o turno permanece com texto parcial", () => {
    const stopped = { ...running, running: false, interrupted: true, draft: "Começo da resposta" };
    expect(nextAnnouncement(announcements.responding, stopped)).toBe(announcements.stopped);
  });

  it("quando houve texto, anuncia que a resposta parou no meio e informa o motivo", () => {
    const failed = { ...running, running: false, draft: "Começo da resposta", error: { kind: "network" as const, message: "Caiu" } };
    expect(nextAnnouncement(announcements.responding, failed)).toBe("A resposta parou no meio: sem conexão com o provedor.");
  });

  it("erro diz o motivo, mesmo sem tipo", () => {
    expect(nextAnnouncement("", { ...running, running: false, error: { kind: "limit", message: "429" } })).toBe(
      "O orientador não respondeu: um limite ou um problema de cobrança.",
    );
    expect(nextAnnouncement("", { ...running, running: false, error: { kind: "invalid", message: "x" } })).toBe(
      "O orientador não respondeu: a resposta não pôde ser usada.",
    );
    const noKind = { ...running, running: false, error: { message: "caiu" } } as typeof running;
    expect(nextAnnouncement("", noKind)).toBe("O orientador não respondeu: algo deu errado.");
  });

  it("erro de login avisa que falta entrar, sem ler os passos", () => {
    const said = nextAnnouncement(announcements.responding, { ...running, running: false, error: { kind: "auth", message: "401" } });
    expect(said).toBe("Falta entrar no Claude Code: os passos estão na conversa.");
    expect(said).not.toContain("claude auth login");
  });

  it("sem turno e sem aviso anterior, fica calado", () => {
    expect(nextAnnouncement("", null)).toBe("");
  });
});
