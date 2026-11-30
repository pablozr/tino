import { afterEach, describe, expect, it, vi } from "vitest";
import { apiBase, getJson, postJson } from "./client.ts";

afterEach(() => vi.unstubAllGlobals());

describe("apiBase", () => {
  it("usa a própria origem quando servido pelo servidor", () => {
    vi.stubGlobal("location", { port: "47821" });
    expect(apiBase()).toBe("");
  });

  it("aponta para o servidor local nas demais portas", () => {
    vi.stubGlobal("location", { port: "5173" });
    expect(apiBase()).toBe("http://127.0.0.1:47821");
  });
});

describe("getJson e postJson", () => {
  it("lê o corpo JSON da resposta", async () => {
    vi.stubGlobal("location", { port: "47821" });
    const fetchMock = vi.fn(async () => new Response(JSON.stringify({ ok: true })));
    vi.stubGlobal("fetch", fetchMock);
    expect(await getJson<{ ok: boolean }>("/api/today")).toEqual({ ok: true });
    expect(fetchMock).toHaveBeenCalledWith("/api/today");
  });

  it("envia JSON no POST e aceita resposta vazia", async () => {
    vi.stubGlobal("location", { port: "47821" });
    const fetchMock = vi.fn(async () => new Response(null, { status: 204 }));
    vi.stubGlobal("fetch", fetchMock);
    expect(await postJson<void>("/api/progress/lessons", { courseId: "a", lessonId: "01-b" })).toBeUndefined();
    expect(fetchMock).toHaveBeenCalledWith("/api/progress/lessons", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ courseId: "a", lessonId: "01-b" }),
    });
  });

  it("falha com o status quando a resposta não é ok", async () => {
    vi.stubGlobal("location", { port: "47821" });
    vi.stubGlobal("fetch", vi.fn(async () => new Response("{}", { status: 404 })));
    await expect(getJson("/api/board")).rejects.toThrow("HTTP 404");
  });
});
