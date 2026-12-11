import { createClaudeTutor, DEFAULT_MODELS } from "@tino/agent";
import { chatStreamEventSchema, conversationResponseSchema } from "@tino/core";
import express from "express";
import { afterEach, expect, it, vi } from "vitest";
import { createFakeQuery } from "../../../agent/src/runtime/claude/fake-query.test-data.ts";
import { assistantText, resultMessage } from "../../../agent/src/runtime/claude/sdk-messages.test-data.ts";
import { createFakeIndex } from "../testing/fake-index.ts";
import { createScriptedTutor } from "../testing/fake-tutor-port.ts";
import { createTempVaults } from "../testing/temp-vault.ts";
import { send, startTestServer } from "../testing/test-server.ts";
import { chatRoutes } from "./chat.routes.ts";
import { conversationRoutes } from "./conversation.routes.ts";

const vaults = createTempVaults();
afterEach(() => vaults.cleanup());

it("reabre a conversa com o parcial depois de interromper o stream HTTP", async () => {
  const { vault } = await vaults.make();
  const now = () => new Date(2026, 10, 30, 12);
  const tutor = createScriptedTutor({});
  vi.spyOn(tutor, "chat").mockImplementation(async function* ({ signal }) {
    yield { type: "text_delta", text: "Começo da resposta" };
    if (!signal.aborted) await new Promise<void>((resolve) => signal.addEventListener("abort", () => resolve(), { once: true }));
  });
  const log = vi.fn();
  const { port, close } = await startTestServer(() =>
    express().use(express.json(), chatRoutes({ vault, tutor, now, log }), conversationRoutes({ vault, now })),
  );
  const abort = new AbortController();
  try {
    const response = await fetch(`http://127.0.0.1:${port}/api/chat`, {
      method: "POST", headers: { "content-type": "application/json" },
      body: JSON.stringify({ message: "oi" }), signal: abort.signal,
    });
    const chunk = await response.body?.getReader().read();
    expect(new TextDecoder().decode(chunk?.value)).toContain("Começo da resposta");
    abort.abort();
    await vi.waitFor(async () => {
      const reopened = conversationResponseSchema.parse((await send(port, { path: "/api/conversation" })).json);
      expect(reopened.entries).toMatchObject([
        { role: "user", text: "oi" },
        { role: "assistant", text: "Começo da resposta", error: { kind: "unknown", message: "Resposta interrompida." } },
      ]);
    });
    expect(log).not.toHaveBeenCalled();
  } finally {
    abort.abort();
    await close();
  }
});

it("avisa quando falta autenticação e volta a responder após a nova tentativa", async () => {
  const { root, vault } = await vaults.make();
  const fake = createFakeQuery([
    [resultMessage({ subtype: "error_during_execution", errors: ["Not logged in · Please run /login"] })],
    [assistantText("Vamos estudar filas."), resultMessage()],
  ]);
  const tutor = createClaudeTutor({ vault, index: createFakeIndex(), cwd: root, env: {}, models: DEFAULT_MODELS, queryFn: fake.queryFn });
  const now = () => new Date(2026, 10, 30, 12);
  const { port, close } = await startTestServer(() => express().use(express.json(), chatRoutes({ vault, tutor, now, log: vi.fn() })));
  const chat = async () => {
    const result = await send(port, {
      path: "/api/chat",
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ message: "Quero estudar filas." }),
    });
    expect(result.status).toBe(200);
    return result.text.trim().split("\n").map((line) => chatStreamEventSchema.parse(JSON.parse(line)));
  };

  try {
    const failed = await chat();
    expect(failed).toContainEqual(expect.objectContaining({ type: "error", kind: "auth" }));
    expect(failed.at(-1)).toMatchObject({ type: "done", entry: { error: { kind: "auth" } } });

    const recovered = await chat();
    expect(recovered).toContainEqual({ type: "text", text: "Vamos estudar filas." });
    expect(recovered.some((event) => event.type === "error")).toBe(false);
    expect(recovered.at(-1)).toMatchObject({ type: "done", entry: { text: "Vamos estudar filas." } });
    expect(fake.calls).toHaveLength(2);
  } finally {
    await tutor.close();
    await close();
  }
});
