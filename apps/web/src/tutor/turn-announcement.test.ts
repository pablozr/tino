import { interruptedReply } from "@tino/core/conversation/conversation.schema.ts";
import { describe, expect, it } from "vitest";
import { startTurn } from "./chat-stream.ts";
import { tutorMessages } from "./messages.ts";
import { nextAnnouncement } from "./turn-announcement.ts";

const announcements = tutorMessages.pt.announce;

const running = startTurn("Oi", 0, 0);

describe("nextAnnouncement", () => {
  it("diz uma frase só enquanto a resposta chega, sem o texto", () => {
    expect(nextAnnouncement("", running, "pt")).toBe(announcements.responding);
    expect(nextAnnouncement(announcements.responding, { ...running, draft: "Funções puras são" }, "pt")).toBe(announcements.responding);
  });

  it("avisa a resposta pronta no fim e mantém o aviso quando o turno some", () => {
    const ready = nextAnnouncement(announcements.responding, { ...running, running: false, text: "Pronto" }, "pt");
    expect(ready).toBe(announcements.ready);
    expect(nextAnnouncement(ready, null, "pt")).toBe(announcements.ready);
  });

  it("resposta que não foi salva é dita antes de qualquer outro fim", () => {
    const unsaved = { ...running, running: false, text: "Pronto", unsaved: true };
    expect(nextAnnouncement(announcements.responding, unsaved, "pt")).toBe("Esta resposta não foi salva. Copie o texto: ele some quando você enviar outra mensagem ou fechar o Tino.");
    expect(nextAnnouncement(announcements.responding, { ...unsaved, interrupted: true }, "en")).toMatch(/^This reply wasn't saved/);
  });

  it("turno que some ainda respondendo foi parado", () => {
    expect(nextAnnouncement(announcements.responding, null, "pt")).toBe(announcements.stopped);
  });

  it("turno que seguia no servidor termina como diz a última mensagem gravada", () => {
    const reply = { at: "2026-05-01T10:00:00.000Z", role: "assistant" as const, text: "Pronto" };
    const end = (last: Parameters<typeof nextAnnouncement>[3]) => nextAnnouncement(announcements.responding, null, "pt", last);
    expect(end(reply)).toBe(announcements.ready);
    expect(end({ ...reply, role: "user" })).toBe(announcements.stopped);
    expect(end({ ...reply, error: interruptedReply })).toBe(announcements.stopped);
    expect(end({ ...reply, text: "", error: { kind: "timeout", message: "x" } })).toBe("O orientador não respondeu: a resposta demorou demais.");
  });

  it("anuncia a interrupção quando o turno permanece com texto parcial", () => {
    const stopped = { ...running, running: false, interrupted: true, draft: "Começo da resposta" };
    expect(nextAnnouncement(announcements.responding, stopped, "pt")).toBe(announcements.stopped);
  });

  it("quando houve texto, anuncia que a resposta parou no meio e informa o motivo", () => {
    const failed = { ...running, running: false, draft: "Começo da resposta", error: { kind: "network" as const, message: "Caiu" } };
    expect(nextAnnouncement(announcements.responding, failed, "pt")).toBe("A resposta parou no meio: sem conexão com o provedor.");
  });

  it("erro diz o motivo, mesmo sem tipo", () => {
    expect(nextAnnouncement("", { ...running, running: false, error: { kind: "limit", message: "429" } }, "pt")).toBe(
      "O orientador não respondeu: um limite ou um problema de cobrança.",
    );
    expect(nextAnnouncement("", { ...running, running: false, error: { kind: "invalid", message: "x" } }, "pt")).toBe(
      "O orientador não respondeu: a resposta não pôde ser usada.",
    );
    const noKind = { ...running, running: false, error: { message: "caiu" } } as typeof running;
    expect(nextAnnouncement("", noKind, "pt")).toBe("O orientador não respondeu: algo deu errado.");
  });

  it("erro de login avisa que falta entrar, sem ler os passos", () => {
    const said = nextAnnouncement(announcements.responding, { ...running, running: false, error: { kind: "auth", message: "401" } }, "pt");
    expect(said).toBe("Falta entrar no Claude Code: os passos estão na conversa.");
    expect(said).not.toContain("claude auth login");
  });

  it("sem turno e sem aviso anterior, fica calado", () => {
    expect(nextAnnouncement("", null, "pt")).toBe("");
  });

  it("em inglês anuncia os estados e os motivos de erro em inglês", () => {
    const en = tutorMessages.en.announce;
    expect(nextAnnouncement("", running, "en")).toBe(en.responding);
    expect(nextAnnouncement(en.responding, { ...running, running: false, text: "Done" }, "en")).toBe(en.ready);
    expect(nextAnnouncement(en.responding, null, "en")).toBe(en.stopped);
    const failed = { ...running, running: false, draft: "Partial", error: { kind: "network" as const, message: "Caiu" } };
    expect(nextAnnouncement(en.responding, failed, "en")).toBe("The reply stopped halfway: no connection to the provider.");
    const limit = { ...running, running: false, error: { kind: "limit" as const, message: "429" } };
    expect(nextAnnouncement("", limit, "en")).toBe("The tutor didn't reply: a limit or a billing problem.");
    const auth = { ...running, running: false, error: { kind: "auth" as const, message: "401" } };
    expect(nextAnnouncement(en.responding, auth, "en")).toBe("You need to sign in to Claude Code: the steps are in the chat.");
  });

  it.each((["pt", "en"] as const).flatMap((language) =>
    (["network", "invalid", "timeout", "unknown"] as const).flatMap((kind) =>
      ([false, true] as const).map((partial) => ({
        language, kind, partial,
        label: `${kind} ${partial ? "no meio" : "antes"} (${language})`,
      })),
    ),
  ))("anuncia o erro de $label com o motivo localizado", ({ language, kind, partial }) => {
    const expected = partial
      ? tutorMessages[language].error.partial(tutorMessages[language].error.reasons[kind])
      : tutorMessages[language].error.none(tutorMessages[language].error.reasons[kind]);
    const turn = { ...running, running: false, text: partial ? "Pedaço" : "", error: { kind, message: "detalhe" } };
    expect(nextAnnouncement("", turn, language)).toBe(expected);
  });
});
