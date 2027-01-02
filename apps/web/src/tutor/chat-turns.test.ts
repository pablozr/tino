import { QueryClient } from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { turnText } from "./chat-stream.ts";
import { getTurn, sendTurn, stopTurn, subscribeTurns } from "./chat-turns.ts";
import { keepDraft, readDraft, resetDrafts } from "./draftStore.ts";

const encoder = new TextEncoder();
const line = (event: object) => encoder.encode(`${JSON.stringify(event)}\n`);

/** Cada POST /api/chat abre um stream que o teste alimenta e fecha à mão, como o servidor durante a resposta. */
function openChat() {
  const controllers: ReadableStreamDefaultController<Uint8Array>[] = [];
  vi.stubGlobal("fetch", vi.fn(async (url: string, init: RequestInit) => {
    if (url.endsWith("/api/chat/stop")) return new Response(null, { status: 204 });
    const body = new ReadableStream<Uint8Array>({
      start(controller) {
        controllers.push(controller);
        init.signal?.addEventListener("abort", () => controller.error(new DOMException("abort", "AbortError")));
      },
    });
    return new Response(body);
  }));
  return {
    emit: (event: object) => controllers.forEach((controller) => controller.enqueue(line(event))),
    end: () => controllers.forEach((controller) => controller.close()),
  };
}

const tick = () => new Promise((resolve) => setTimeout(resolve, 0));

describe("chat-turns", () => {
  let queryClient: QueryClient;

  beforeEach(() => {
    vi.stubGlobal("location", { search: "", protocol: "http:", port: "" });
    queryClient = new QueryClient();
  });
  afterEach(() => vi.unstubAllGlobals());

  it("o turno continua guardado sem nenhuma tela inscrita e é visto por quem se inscreve depois", async () => {
    const chat = openChat();
    const seen = vi.fn();
    const unsubscribe = subscribeTurns(seen);
    const sending = sendTurn("", queryClient, "oi", {}, 0);
    chat.emit({ type: "text_delta", text: "Olá" });
    await tick();
    unsubscribe(); // a tela foi desmontada no meio da resposta
    chat.emit({ type: "text_delta", text: ", mundo" });
    await tick();

    const remounted = getTurn("");
    expect(remounted).toMatchObject({ running: true, user: "oi", baseline: 0, draft: "Olá, mundo" });

    const refetch = vi.spyOn(queryClient, "invalidateQueries");
    chat.emit({ type: "text", text: "Olá, mundo" });
    chat.emit({ type: "done", entry: { at: "2026-05-01T10:00:00.000Z", role: "assistant", text: "Olá, mundo" } });
    chat.end();
    await sending;
    expect(refetch).toHaveBeenCalledWith({ queryKey: ["conversation"], refetchType: "all" });
    expect(getTurn("")).toBeNull();
  });

  it("não aceita outra mensagem na mesma conversa enquanto uma está em andamento", async () => {
    const chat = openChat();
    const first = sendTurn("", queryClient, "primeira", {}, 0);
    await sendTurn("", queryClient, "segunda", {}, 0);
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(getTurn("")?.user).toBe("primeira");
    chat.emit({ type: "done", entry: { at: "2026-05-01T10:00:00.000Z", role: "assistant", text: "x" } });
    chat.end();
    await first;
  });

  it("o histórico do turno anterior não limpa um novo turno já em andamento", async () => {
    const history = Promise.withResolvers<void>();
    const refetch = vi.spyOn(queryClient, "invalidateQueries").mockImplementationOnce(() => history.promise);
    const chat = openChat();
    const first = sendTurn("", queryClient, "primeira", {}, 0);
    chat.emit({ type: "done", entry: { at: "2026-05-01T10:00:00.000Z", role: "assistant", text: "pronto" } });
    chat.end();
    await vi.waitFor(() => expect(refetch).toHaveBeenCalledOnce());

    const nextChat = openChat();
    const second = sendTurn("", queryClient, "segunda", {}, 0);
    history.resolve();
    await first;
    expect(getTurn("")).toMatchObject({ user: "segunda", running: true });

    nextChat.emit({ type: "done", entry: { at: "2026-05-01T10:00:01.000Z", role: "assistant", text: "pronto" } });
    nextChat.end();
    await second;
    expect(getTurn("")).toBeNull();
  });

  it("guarda um turno por conversa, sem misturar o geral com o do curso", async () => {
    openChat();
    const general = sendTurn("", queryClient, "pergunta geral", {}, 0);
    expect(getTurn("curso-a")).toBeNull();
    const course = sendTurn("curso-a", queryClient, "pergunta do curso", { courseId: "curso-a" }, 2);
    await tick();
    expect(getTurn("")?.user).toBe("pergunta geral");
    expect(getTurn("curso-a")).toMatchObject({ user: "pergunta do curso", baseline: 2 });
    void stopTurn("curso-a", queryClient);
    await course;
    expect(getTurn("curso-a")).toMatchObject({ running: false, interrupted: true });
    expect(getTurn("")?.running).toBe(true);
    void stopTurn("", queryClient);
    await general;
  });

  it("parar depois de voltar à tela mantém o rascunho e marca o turno como interrompido", async () => {
    const chat = openChat();
    const sending = sendTurn("", queryClient, "oi", {}, 0);
    chat.emit({ type: "text", text: "Primeiro bloco." });
    chat.emit({ type: "text_delta", text: "Segundo bloco pela metade" });
    await tick();
    void stopTurn("", queryClient); // quem chama é a tela remontada, sem ter criado o turno
    await sending;
    const stopped = getTurn("")!;
    expect(stopped).toMatchObject({ running: false, interrupted: true, error: null, status: null });
    expect(turnText(stopped)).toBe("Primeiro bloco.\n\nSegundo bloco pela metade");
    expect(fetch).toHaveBeenLastCalledWith(expect.stringContaining("/api/chat/stop"), expect.objectContaining({ method: "POST", body: "{}" }));
  });

  it("o turno que só roda no servidor também para com um pedido", async () => {
    openChat();
    await stopTurn("curso-a", queryClient);
    expect(fetch).toHaveBeenCalledExactlyOnceWith(expect.stringContaining("/api/chat/stop"), expect.objectContaining({ body: JSON.stringify({ courseId: "curso-a" }) }));
  });

  it("se o pedido de parar não chega, não diz que parou", async () => {
    openChat();
    const streaming = fetch;
    vi.stubGlobal("fetch", vi.fn((url: string, init: RequestInit) => (url.endsWith("/stop") ? Promise.reject(new Error("caiu")) : streaming(url, init))));
    const sending = sendTurn("", queryClient, "oi", {}, 0);
    await tick();
    void stopTurn("", queryClient);
    await sending;
    expect(getTurn("")).toMatchObject({ running: false, interrupted: false, lost: true, error: { kind: "network" } });
  });

  it.each([
    [409, "conflict", "O orientador ainda está respondendo nesta conversa."],
    [400, "invalid_input", "Este texto é longo demais: o limite é de 8.000 caracteres."],
    [503, "storage_failed", "O Tino não terminou de salvar: o disco está cheio."],
  ])("recusada com motivo (%i): devolve a frase do servidor e não deixa turno na tela", async (status, code, message) => {
    vi.stubGlobal("fetch", vi.fn(async () => Response.json({ error: { code, message } }, { status })));
    expect(await sendTurn("", queryClient, "segunda aba", {}, 0)).toBe(message);
    expect(getTurn("")).toBeNull();
  });

  it("com a pergunta já gravada, o turno que falhou dá lugar à conversa", async () => {
    const chat = openChat();
    const sending = sendTurn("", queryClient, "oi", {}, 0);
    chat.emit({ type: "error", kind: "timeout", message: "Demorou demais." });
    chat.emit({ type: "done", entry: { at: "2026-05-01T10:00:01.000Z", role: "assistant", text: "" } });
    chat.end();
    queryClient.setQueryData(["conversation"], { entries: [{ at: "2026-05-01T10:00:00.000Z", role: "user", text: "oi" }], running: null });
    await sending;
    expect(getTurn("")).toBeNull();
  });

  const question = { at: "2026-05-01T10:00:00.000Z", role: "user", text: "oi" };

  it("a resposta que não foi salva continua na tela, mesmo com a pergunta gravada", async () => {
    const chat = openChat();
    const sending = sendTurn("", queryClient, "oi", {}, 0);
    chat.emit({ type: "text", text: "Resposta inteira" });
    chat.emit({ type: "done", unsaved: true, entry: { at: "2026-05-01T10:00:01.000Z", role: "assistant", text: "Resposta inteira" } });
    chat.end();
    queryClient.setQueryData(["conversation"], { entries: [question], running: null });
    await sending;
    expect(getTurn("")).toMatchObject({ running: false, unsaved: true, text: "Resposta inteira", error: null });
  });

  it.each([
    ["não foi gravado", [], true],
    ["foi gravado", [{ at: "2026-05-01T10:00:01.000Z", role: "assistant", text: "Começo" }], false],
  ])("parar com texto na tela: quando o parcial %s", async (_name, reply, kept) => {
    const chat = openChat();
    const sending = sendTurn("", queryClient, "oi", {}, 0);
    chat.emit({ type: "text_delta", text: "Começo" });
    await tick();
    queryClient.setQueryData(["conversation"], { entries: [question, ...reply], running: null });
    void stopTurn("", queryClient);
    await sending;
    if (kept) expect(getTurn("")).toMatchObject({ interrupted: true, unsaved: true, draft: "Começo" });
    else expect(getTurn("")).toBeNull();
  });

  it("mantém a resposta parcial e o erro depois de done com texto vazio", async () => {
    const chat = openChat();
    const sending = sendTurn("", queryClient, "oi", {}, 0);
    chat.emit({ type: "text_delta", text: "Texto recebido antes da falha" });
    chat.emit({ type: "error", kind: "timeout", message: "Demorou demais." });
    chat.emit({ type: "done", entry: { at: "2026-05-01T10:00:00.000Z", role: "assistant", text: "" } });
    chat.end();
    await sending;
    expect(getTurn("")).toMatchObject({
      running: false,
      interrupted: false,
      draft: "Texto recebido antes da falha",
      error: { kind: "timeout", message: "Demorou demais." },
    });
  });

  it("mantém o rascunho se a conexão terminar sem done", async () => {
    const chat = openChat();
    const sending = sendTurn("", queryClient, "oi", {}, 0);
    chat.emit({ type: "text_delta", text: "Ainda escrevendo" });
    chat.end();
    await sending;
    expect(getTurn("")).toMatchObject({ running: false, draft: "Ainda escrevendo", error: { kind: "network" } });
  });

  it("falha de rede deixa o turno com o erro, para tentar de novo", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => Promise.reject(new Error("caiu"))));
    await sendTurn("", queryClient, "oi", {}, 0);
    expect(getTurn("")).toMatchObject({ running: false, error: { kind: "network", message: "caiu" } });
    vi.stubGlobal("fetch", vi.fn(async () => new Response(null, { status: 500 })));
    await sendTurn("", queryClient, "oi", {}, 0);
    expect(getTurn("")?.error?.message).toBe("HTTP 500");
    const chat = openChat();
    const retried = sendTurn("", queryClient, "oi", {}, 0);
    chat.emit({ type: "done", entry: { at: "2026-05-01T10:00:00.000Z", role: "assistant", text: "" } });
    chat.end();
    await retried;
    expect(getTurn("")).toBeNull();
  });
});

describe("rascunho da mensagem e queda do servidor", () => {
  beforeEach(() => {
    vi.stubGlobal("location", { search: "", protocol: "http:", port: "" });
    resetDrafts();
  });
  afterEach(() => vi.unstubAllGlobals());

  it("o rascunho só some quando o servidor aceita a mensagem", async () => {
    const chat = openChat();
    keepDraft("conversa", "explica filas");
    const sending = sendTurn("", new QueryClient(), "explica filas", {}, 0);
    await tick();
    expect(readDraft("conversa")).toBe("explica filas");
    chat.emit({ type: "status", text: "pensando" });
    await tick();
    expect(readDraft("conversa")).toBe("");
    chat.emit({ type: "done", entry: { at: "2026-05-01T10:00:00.000Z", role: "assistant", text: "x" } });
    chat.end();
    await sending;
  });

  it("envio que falha guarda o rascunho e diz que quem caiu foi o Tino", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => Promise.reject(new TypeError("Failed to fetch"))));
    keepDraft("conversa", "explica filas");
    await sendTurn("", new QueryClient(), "explica filas", {}, 0);
    expect(readDraft("conversa")).toBe("explica filas");
    expect(getTurn("")?.error).toMatchObject({ kind: "network", tino: true });
    await stopTurn("", new QueryClient());
  });

  it("recusa do servidor não é queda nem apaga o rascunho", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response("", { status: 500 })));
    keepDraft("conversa", "explica filas");
    await sendTurn("", new QueryClient(), "explica filas", {}, 0);
    expect(readDraft("conversa")).toBe("explica filas");
    expect(getTurn("")?.error).toMatchObject({ kind: "unknown" });
    expect(getTurn("")?.error).not.toHaveProperty("tino");
    await stopTurn("", new QueryClient());
  });
});
