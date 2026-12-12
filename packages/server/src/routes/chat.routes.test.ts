import { createClaudeTutor, createCodexRuntime, DEFAULT_MODELS } from "@tino/agent";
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

it("usa Claude por padrão e registra Codex na conversa só quando selecionado", async () => {
  const { root, vault } = await vaults.make();
  const fake = createFakeQuery([[assistantText("Claude padrão"), resultMessage()]]);
  let selected = false;
  let failing = false;
  const runCli = vi.fn<Parameters<typeof createCodexRuntime>[0]["runCli"]>(async (_input, line) => {
    if (failing) {
      line(JSON.stringify({ type: "turn.failed", error: { message: "diagnóstico privado" } }));
      return false;
    }
    line(JSON.stringify({ type: "item.completed", item: { id: "answer", type: "agent_message", text: "Codex selecionado" } }));
    line(JSON.stringify({ type: "turn.completed", usage: { input_tokens: 2, cached_input_tokens: 0, output_tokens: 1 } }));
    return true;
  });
  const tutor = createClaudeTutor({
    vault, index: createFakeIndex(), cwd: root, env: {}, models: DEFAULT_MODELS, queryFn: fake.queryFn,
    async selectChatRuntime() {
      return selected ? {
        model: "gpt-6.2-sol",
        open: () => createCodexRuntime({
          model: "gpt-6.2-sol", effort: "low", runCli,
          withRound: async (_signal, task) => task({ url: "http://127.0.0.1:1/mcp/fixture", token: "fake-token" }),
        }),
      } : null;
    },
  });
  const now = () => new Date(2026, 10, 30, 12);
  const { port, close } = await startTestServer(() =>
    express().use(express.json(), chatRoutes({ vault, tutor, now, log: vi.fn() }), conversationRoutes({ vault, now })),
  );
  const chat = async () => {
    const reply = await send(port, {
      path: "/api/chat", method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ message: "Oi" }),
    });
    expect(reply.status).toBe(200);
    return reply.text.trim().split("\n").map((line) => chatStreamEventSchema.parse(JSON.parse(line)));
  };
  try {
    expect((await chat()).at(-1)).toMatchObject({ type: "done", entry: { text: "Claude padrão" } });
    expect(runCli).not.toHaveBeenCalled();

    selected = true;
    expect((await chat()).at(-1)).toMatchObject({ type: "done", entry: { engine: "codex", text: "Codex selecionado" } });
    expect(runCli.mock.calls[0]?.[0].args).toContain('model_reasoning_effort="low"');

    failing = true;
    const failed = await chat();
    expect(failed).toContainEqual(expect.objectContaining({ type: "error" }));
    expect(JSON.stringify(failed)).not.toContain("diagnóstico privado");
    expect(fake.calls).toHaveLength(1);
    expect(runCli).toHaveBeenCalledTimes(2);
    const saved = conversationResponseSchema.parse((await send(port, { path: "/api/conversation" })).json);
    expect(saved.entries.find((entry) => entry.text === "Codex selecionado")).toMatchObject({ engine: "codex" });
  } finally {
    await tutor.close();
    await close();
  }
});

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
