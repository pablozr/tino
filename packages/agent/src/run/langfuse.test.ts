import { mkdtempDisposable } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it, vi } from "vitest";
import { resultMessage } from "../testing/sdk-messages.ts";
import { withLangfuse } from "./langfuse.ts";
import { createRunRecorder } from "./run-recorder.ts";

const keys = { LANGFUSE_PUBLIC_KEY: "public-test", LANGFUSE_SECRET_KEY: "secret-test", LANGFUSE_SYNTHETIC_PROJECT_ID: "test-project" };

function runRecord() {
  const recorder = createRunRecorder({
    kind: "chat-turn",
    model: "claude-sonnet-5-5",
    promptVersions: { "tutor.system": "0123456789ab", "nome-da-aluna": "aluna@example.test" },
    parentRunId: "conversa-local-privada",
    now: () => new Date("2026-12-11T12:00:00Z"),
  });
  recorder.onToolCall({ name: "read_lesson", durationMs: 35, ok: true, errorCode: null });
  recorder.onToolCall({ name: "Ler dados da aluna", durationMs: 10, ok: false, errorCode: "rua fictícia 10" });
  recorder.onMessage(resultMessage({
    cost: 0.03,
    usage: { inputTokens: 11, outputTokens: 12, cacheReadInputTokens: 13, cacheCreationInputTokens: 14 },
  }));
  return recorder.finish({ outcome: "ok", errorKind: null });
}

describe("Langfuse opcional", () => {
  it.each([
    {},
    { LANGFUSE_PUBLIC_KEY: "public-test", LANGFUSE_SECRET_KEY: "secret-test" },
    { LANGFUSE_PUBLIC_KEY: keys.LANGFUSE_PUBLIC_KEY },
    { LANGFUSE_SECRET_KEY: keys.LANGFUSE_SECRET_KEY },
    { ...keys, LANGFUSE_SECRET_KEY: " " },
    { ...keys, CI: "true" },
  ])("preserva o sink local sem exportar com configuração incompleta ou CI", async (env) => {
    const fetchTrace = vi.fn<typeof fetch>();
    const onRun = vi.fn();
    const record = runRecord();
    await withLangfuse(env, onRun, fetchTrace)(record);
    expect(onRun).toHaveBeenCalledExactlyOnceWith(record);
    expect(fetchTrace).not.toHaveBeenCalled();
  });

  it("só envia medidas e identificadores técnicos, com texto livre mascarado", async () => {
    await using local = await mkdtempDisposable(join(tmpdir(), "tino-langfuse-"));
    const fetchTrace = vi.fn<typeof fetch>()
      .mockResolvedValueOnce(Response.json({ data: [{ id: "test-project" }] }))
      .mockResolvedValueOnce(new Response(null));
    const onRun = vi.fn();
    const record = runRecord();
    await withLangfuse({ ...keys, LOCALAPPDATA: local.path }, onRun, fetchTrace)(record);

    expect(onRun).toHaveBeenCalledExactlyOnceWith(record);
    expect(fetchTrace).toHaveBeenCalledTimes(2);
    const [url, request] = fetchTrace.mock.calls[1]!;
    expect(url).toBe("https://cloud.langfuse.com/api/public/otel/v1/traces");
    expect(request).toMatchObject({
      method: "POST",
      redirect: "error",
      headers: {
        "content-type": "application/json",
        authorization: "Basic " + Buffer.from("public-test:secret-test").toString("base64"),
        "x-langfuse-ingestion-version": "4",
      },
    });
    const body = String(request?.body);
    for (const personal of [record.runId, "conversa-local-privada", "nome-da-aluna", "aluna@example.test", "Ler dados da aluna", "rua fictícia 10", "public-test", "secret-test"]) {
      expect(body).not.toContain(personal);
    }

    const [span] = JSON.parse(body).resourceSpans[0].scopeSpans[0].spans;
    expect(span).toMatchObject({
      traceId: expect.stringMatching(/^[a-f0-9]{32}$/),
      spanId: expect.stringMatching(/^[a-f0-9]{16}$/),
      name: "chat",
      startTimeUnixNano: "1796990400000000000",
      status: { code: 1 },
    });
    const attrs = Object.fromEntries(span.attributes.map(({ key, value }: { key: string; value: { stringValue: string } }) => [key, value.stringValue]));
    expect(attrs["langfuse.observation.model.name"]).toBe("claude-sonnet-5-5");
    expect(JSON.parse(attrs["langfuse.observation.metadata.promptVersions"]!)).toEqual([
      { name: "tutor.system", version: "0123456789ab" },
      { name: "[REDACTED]", version: "[REDACTED]" },
    ]);
    expect(JSON.parse(attrs["langfuse.observation.metadata.toolCalls"]!)).toEqual([
      { name: "read_lesson", durationMs: 35, ok: true },
      { name: "[REDACTED]", durationMs: 10, ok: false },
    ]);
    expect(JSON.parse(attrs["langfuse.observation.usage_details"]!)).toEqual({
      input: 11, output: 12, cache_read_input_tokens: 13, cache_creation_input_tokens: 14,
    });
    expect(JSON.parse(attrs["langfuse.observation.cost_details"]!)).toEqual({ total: 0.03 });
  });

  it("continua registrando localmente após erro de rede ou HTTP e pula o juiz", async () => {
    await using local = await mkdtempDisposable(join(tmpdir(), "tino-langfuse-"));
    const fetchTrace = vi.fn<typeof fetch>()
      .mockResolvedValueOnce(Response.json({ data: [{ id: "test-project" }] }))
      .mockRejectedValueOnce(new Error("falha de rede"))
      .mockResolvedValueOnce(new Response("falha do serviço", { status: 503 }));
    const onRun = vi.fn();
    const sink = withLangfuse({ ...keys, LOCALAPPDATA: local.path }, onRun, fetchTrace);
    await expect(sink(runRecord())).resolves.toBeUndefined();
    await expect(sink(runRecord())).resolves.toBeUndefined();
    await sink({ ...runRecord(), kind: "judge" });
    expect(onRun).toHaveBeenCalledTimes(3);
    expect(fetchTrace).toHaveBeenCalledTimes(3);
  });
});
