import { QueryClient } from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { getTurn, sendTurn, stopTurn, subscribeTurns } from "./chat-turns.ts";

const encoder = new TextEncoder();
const line = (event: object) => encoder.encode(`${JSON.stringify(event)}\n`);

/** Cada POST /api/chat abre um stream que o teste alimenta e fecha à mão, como o servidor durante a resposta. */
function openChat() {
  const controllers: ReadableStreamDefaultController<Uint8Array>[] = [];
  vi.stubGlobal("fetch", vi.fn(async (_url: string, init: RequestInit) => {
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
    const sending = sendTurn("geral", queryClient, "oi", {}, 0);
    chat.emit({ type: "text_delta", text: "Olá" });
    await tick();
    unsubscribe(); // a tela foi desmontada no meio da resposta
    chat.emit({ type: "text_delta", text: ", mundo" });
    await tick();

    const remounted = getTurn("geral");
    expect(remounted).toMatchObject({ running: true, user: "oi", baseline: 0, draft: "Olá, mundo" });

    const refetch = vi.spyOn(queryClient, "invalidateQueries");
    chat.emit({ type: "text", text: "Olá, mundo" });
    chat.emit({ type: "done", entry: { at: "2026-05-01T10:00:00.000Z", role: "assistant", text: "Olá, mundo" } });
    chat.end();
    await sending;
    expect(refetch).toHaveBeenCalledWith({ queryKey: ["conversation"], refetchType: "all" });
    expect(getTurn("geral")).toBeNull();
  });

  it("não aceita outra mensagem na mesma conversa enquanto uma está em andamento", async () => {
    const chat = openChat();
    const first = sendTurn("geral", queryClient, "primeira", {}, 0);
    await sendTurn("geral", queryClient, "segunda", {}, 0);
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(getTurn("geral")?.user).toBe("primeira");
    chat.emit({ type: "done", entry: { at: "2026-05-01T10:00:00.000Z", role: "assistant", text: "x" } });
    chat.end();
    await first;
  });

  it("guarda um turno por conversa, sem misturar o geral com o do curso", async () => {
    openChat();
    const general = sendTurn("geral", queryClient, "pergunta geral", {}, 0);
    expect(getTurn("curso-a")).toBeNull();
    const course = sendTurn("curso-a", queryClient, "pergunta do curso", { courseId: "curso-a" }, 2);
    await tick();
    expect(getTurn("geral")?.user).toBe("pergunta geral");
    expect(getTurn("curso-a")).toMatchObject({ user: "pergunta do curso", baseline: 2 });
    stopTurn("curso-a");
    await course;
    expect(getTurn("curso-a")).toBeNull();
    expect(getTurn("geral")?.running).toBe(true);
    stopTurn("geral");
    await general;
  });

  it("parar funciona depois de voltar à tela e deixa o turno sair", async () => {
    openChat();
    const sending = sendTurn("geral", queryClient, "oi", {}, 0);
    await tick();
    stopTurn("geral"); // quem chama é a tela remontada, sem ter criado o turno
    await sending;
    expect(getTurn("geral")).toBeNull();
  });

  it("falha de rede deixa o turno com o erro, para tentar de novo", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => Promise.reject(new Error("caiu"))));
    await sendTurn("geral", queryClient, "oi", {}, 0);
    expect(getTurn("geral")).toMatchObject({ running: false, error: { kind: "network", message: "caiu" } });
    vi.stubGlobal("fetch", vi.fn(async () => new Response(null, { status: 500 })));
    await sendTurn("geral", queryClient, "oi", {}, 0);
    expect(getTurn("geral")?.error?.message).toBe("HTTP 500");
    const chat = openChat();
    const retried = sendTurn("geral", queryClient, "oi", {}, 0);
    await tick();
    chat.end();
    await retried;
    expect(getTurn("geral")).toBeNull();
  });
});
