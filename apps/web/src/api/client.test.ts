import { z } from "zod";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ApiError, apiBase, getJson, postForJson, postJson, putJson, serverPort, serverPortBusy } from "./client.ts";

afterEach(() => vi.unstubAllGlobals());

describe("apiBase", () => {
  const stub = (location: { protocol: string; port: string; search: string }) => vi.stubGlobal("location", location);

  it("usa a própria origem quando servido pelo servidor em qualquer porta", () => {
    stub({ protocol: "http:", port: "50000", search: "" });
    expect(apiBase()).toBe("");
  });

  it("aponta para a porta padrão no Vite e no app:", () => {
    stub({ protocol: "http:", port: "5173", search: "" });
    expect(apiBase()).toBe("http://127.0.0.1:47821");
    stub({ protocol: "app:", port: "", search: "" });
    expect(apiBase()).toBe("http://127.0.0.1:47821");
  });

  it("o parâmetro port vale mais que a origem", () => {
    stub({ protocol: "app:", port: "", search: "?port=50001" });
    expect(apiBase()).toBe("http://127.0.0.1:50001");
  });

  it("ignora um parâmetro port inválido", () => {
    stub({ protocol: "app:", port: "", search: "?port=abc" });
    expect(apiBase()).toBe("http://127.0.0.1:47821");
    stub({ protocol: "http:", port: "50000", search: "?port=70000" });
    expect(apiBase()).toBe("");
  });
});

describe("serverPort", () => {
  const stub = (location: { protocol: string; port: string; search: string }) => vi.stubGlobal("location", location);

  it("segue a mesma regra do apiBase", () => {
    stub({ protocol: "app:", port: "", search: "?port=50001" });
    expect(serverPort()).toBe(50001);
    stub({ protocol: "app:", port: "", search: "" });
    expect(serverPort()).toBe(47821);
    stub({ protocol: "http:", port: "50000", search: "" });
    expect(serverPort()).toBe(50000);
    stub({ protocol: "http:", port: "", search: "" });
    expect(serverPort()).toBeNull();
  });
});

describe("serverPortBusy", () => {
  it("só é verdadeiro com ?server=port-busy, que o desktop põe", () => {
    vi.stubGlobal("location", { protocol: "app:", port: "", search: "?port=50001&server=port-busy" });
    expect(serverPortBusy()).toBe(true);
    vi.stubGlobal("location", { protocol: "app:", port: "", search: "?port=50001" });
    expect(serverPortBusy()).toBe(false);
  });
});

describe("getJson e postJson", () => {
  const schema = z.object({ ok: z.boolean() });

  it("getJson desiste de um pedido que nunca responde", async () => {
    const limit = new AbortController();
    const timeout = vi.spyOn(AbortSignal, "timeout").mockReturnValue(limit.signal);
    vi.stubGlobal("location", { protocol: "http:", port: "50000", search: "" });
    vi.stubGlobal("fetch", (_url: string, init?: RequestInit) => new Promise((_resolve, reject) => {
      init?.signal?.addEventListener("abort", () => reject(init.signal!.reason as Error));
    }));
    const pending = getJson("/api/overview", schema);
    limit.abort(new DOMException("sem resposta", "TimeoutError"));
    await expect(pending).rejects.toMatchObject({ name: "TimeoutError" });
    expect(timeout).toHaveBeenCalledWith(30_000);
    timeout.mockRestore();
  });

  it("devolve o corpo validado pelo esquema", async () => {
    vi.stubGlobal("location", { protocol: "http:", port: "47821", search: "" });
    const fetchMock = vi.fn(async () => new Response(JSON.stringify({ ok: true })));
    vi.stubGlobal("fetch", fetchMock);
    expect(await getJson("/api/today", schema)).toEqual({ ok: true });
    expect(fetchMock).toHaveBeenCalledWith("/api/today", { signal: expect.any(AbortSignal) });
  });

  it("rejeita uma resposta fora do esquema", async () => {
    vi.stubGlobal("location", { protocol: "http:", port: "47821", search: "" });
    vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({ ok: "sim" }))));
    await expect(getJson("/api/today", schema)).rejects.toThrow();
  });

  it("envia JSON no POST e aceita resposta vazia", async () => {
    vi.stubGlobal("location", { protocol: "http:", port: "47821", search: "" });
    const fetchMock = vi.fn(async () => new Response(null, { status: 204 }));
    vi.stubGlobal("fetch", fetchMock);
    await postJson("/api/progress/lessons", { courseId: "a", lessonId: "01-b" });
    expect(fetchMock).toHaveBeenCalledWith("/api/progress/lessons", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ courseId: "a", lessonId: "01-b" }),
    });
  });

  it("envia JSON no PUT e leva o sinal de cancelar do POST", async () => {
    vi.stubGlobal("location", { protocol: "http:", port: "47821", search: "" });
    const fetchMock = vi.fn(async (_url: string, _init?: RequestInit) => new Response(null, { status: 204 }));
    vi.stubGlobal("fetch", fetchMock);
    await putJson("/api/focus", { courseId: "a" });
    expect(fetchMock).toHaveBeenCalledWith("/api/focus", {
      method: "PUT",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ courseId: "a" }),
    });
    const { signal } = new AbortController();
    await postJson("/api/x", {}, signal);
    expect(fetchMock.mock.calls[1]?.[1]?.signal).toBe(signal);
  });

  it("valida o corpo da resposta de um POST", async () => {
    vi.stubGlobal("location", { protocol: "http:", port: "47821", search: "" });
    vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({ ok: true }))));
    expect(await postForJson("/api/x", { a: 1 }, schema)).toEqual({ ok: true });
    vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({ ok: 1 }))));
    await expect(postForJson("/api/x", { a: 1 }, schema)).rejects.toThrow();
  });

  it("falha com o status quando a resposta não é ok", async () => {
    vi.stubGlobal("location", { protocol: "http:", port: "47821", search: "" });
    vi.stubGlobal("fetch", vi.fn(async () => new Response("{}", { status: 404 })));
    await expect(getJson("/api/board", schema)).rejects.toThrow("HTTP 404");
  });

  it("guarda status e código quando a API devolve um erro no formato do core", async () => {
    vi.stubGlobal("location", { protocol: "http:", port: "47821", search: "" });
    const body = { error: { code: "not_found", message: "Aula não encontrada: sd/99-nada" } };
    vi.stubGlobal("fetch", vi.fn(async () => Response.json(body, { status: 404 })));
    const error = await getJson("/api/courses/sd/lessons/99-nada", schema).catch((caught: unknown) => caught);
    expect(error).toBeInstanceOf(ApiError);
    expect(error).toMatchObject({ status: 404, code: "not_found", message: body.error.message });
  });
});
