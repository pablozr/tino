import { QueryClient } from "@tanstack/react-query";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { answerText, makeAnswer, pickedNow } from "./answered-by.ts";
import { answerFor, sendTurn } from "./chat-turns.ts";
import { MessageList } from "./MessageList.tsx";

// Card 247: dado simulado no formato do card 246 (o `--tutor fake` não informa engine nem model).
const sonnet = { engine: "claude" as const, model: "claude-sonnet-5-5" };
const sol = { engine: "codex" as const, model: "gpt-6.2-sol" };
const at = "2026-05-01T10:00:01.000Z";
const entries = [
  { at: "2026-05-01T10:00:00.000Z", role: "user" as const, text: "Oi" },
  { at, role: "assistant" as const, text: "Olá" },
];
const render = (answer?: ReturnType<typeof makeAnswer>) =>
  renderToStaticMarkup(<MessageList entries={entries} turn={null} opening={null} answer={answer ? () => answer : undefined} />);

describe("quem respondeu (card 247)", () => {
  it("o escolhido respondeu: provedor e modelo discretos ao lado da hora, sem aviso", () => {
    const text = answerText(makeAnswer("claude", "claude-sonnet-5-5", sonnet), "pt");
    expect(text).toEqual({ via: "via Claude · Sonnet 5.5", spoken: "Respondido por Claude · Sonnet 5.5", note: null });
    const html = render(makeAnswer("claude", "claude-sonnet-5-5", sonnet));
    expect(html).toContain('<span aria-hidden="true">via Claude · Sonnet 5.5</span>');
    expect(html).toContain('<span class="sr-only">Respondido por Claude · Sonnet 5.5</span>');
    expect(html).not.toContain("Você escolheu");
  });

  it("outro provedor respondeu: aviso curto com o escolhido e o que respondeu", () => {
    const html = render(makeAnswer("claude", "claude-sonnet-5-5", sol));
    expect(html).toMatch(/<p class="[^"]*">Você escolheu Codex · GPT-6.2 Sol, mas respondeu Claude · Sonnet 5.5.<\/p>/);
  });

  it("mesmo provedor com outro modelo também avisa", () => {
    expect(answerText(makeAnswer("claude", "claude-haiku-5-5", sonnet), "pt").note).toBe(
      "Você escolheu Claude · Sonnet 5.5, mas respondeu Claude · Haiku 5.5.",
    );
  });

  it("em inglês mostra quem respondeu e o aviso de escolha em inglês", () => {
    const same = answerText(makeAnswer("claude", "claude-sonnet-5-5", sonnet), "en");
    expect(same).toEqual({ via: "via Claude · Sonnet 5.5", spoken: "Answered by Claude · Sonnet 5.5", note: null });
    expect(answerText(makeAnswer("claude", "claude-haiku-5-5", sonnet), "en").note).toBe(
      "You chose Claude · Sonnet 5.5, but Claude · Haiku 5.5 answered.",
    );
    expect(answerText(makeAnswer("claude", "claude-haiku-5-5", sonnet), "en").spoken).toBe("Answered by Claude · Haiku 5.5");
  });

  it("sem engine nem model, nada muda na mensagem", () => {
    expect(render(makeAnswer(undefined, undefined, sonnet))).toBe(render());
    expect(render()).not.toContain("via ");
  });

  it("pickedNow segue o seletor: Codex não instalado cai no Claude", () => {
    const engines = [
      { id: "claude" as const, name: "Claude" as const, status: "available" as const, loginStatus: "logged_in" as const, models: [{ id: "claude-sonnet-5-5", efforts: ["default" as const] }] },
      { id: "codex" as const, name: "Codex" as const, status: "not_installed" as const, loginStatus: "unknown" as const, models: [{ id: "gpt-6.2-sol", efforts: ["default" as const] }] },
    ];
    expect(pickedNow({ provider: "codex", model: "gpt-6.2-sol", effort: null }, engines)).toEqual(sonnet);
  });
});

describe("quem respondeu no fim do stream (card 247)", () => {
  beforeEach(() => vi.stubGlobal("location", { search: "", protocol: "http:", port: "" }));
  afterEach(() => vi.unstubAllGlobals());

  async function answerTurn(key: string, wanted: ReturnType<typeof pickedNow> | null, done: object) {
    const body = new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(new TextEncoder().encode(`${JSON.stringify({ type: "done", entry: entries[1], ...done })}\n`));
        controller.close();
      },
    });
    vi.stubGlobal("fetch", vi.fn(async () => new Response(body)));
    await sendTurn(key, new QueryClient(), "Oi", {}, 0, wanted);
  }

  it("com a flag (escolha no envio), guarda quem respondeu pela hora da resposta", async () => {
    await answerTurn("flag-ligada", sol, { engine: "claude", model: "claude-sonnet-5-5" });
    expect(answerFor("flag-ligada", at)).toEqual({ engine: "claude", model: "claude-sonnet-5-5", wanted: sol });
  });

  it("sem a flag (sem escolha no envio), nada é guardado, mesmo com engine no fim", async () => {
    await answerTurn("flag-desligada", null, { engine: "claude", model: "claude-sonnet-5-5" });
    expect(answerFor("flag-desligada", at)).toBeUndefined();
  });

  it("fim sem engine nem model: nada é guardado", async () => {
    await answerTurn("sem-campos", sonnet, {});
    expect(answerFor("sem-campos", at)).toBeUndefined();
  });
});
