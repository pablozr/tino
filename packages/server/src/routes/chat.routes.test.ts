import { join } from "node:path";
import { agentMessages, createClaudeTutor, createCodexRuntime, DEFAULT_LIMITS, DEFAULT_MODELS } from "@tino/agent";
import { chatStreamEventSchema, conversationResponseSchema } from "@tino/core";
import type { RunningTurn, RunRecord, TutorEvent } from "@tino/core";
import express from "express";
import { afterEach, expect, it, vi } from "vitest";
import { createRunningWork } from "../queue/running-work.ts";
import { createFakeQuery } from "../../../agent/src/runtime/claude/fake-query.test-data.ts";
import { assistantText, resultMessage, streamTextDelta } from "../../../agent/src/runtime/claude/sdk-messages.test-data.ts";
import { createEngineCatalog } from "../config/engine-catalog.ts";
import { enginePreferenceStore } from "../config/engine-preference.ts";
import { createApp } from "../http/create-app.ts";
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
  const local = await vaults.make();
  const store = enginePreferenceStore({ file: join(local.root, "engine-preference.json"), vaultDir: root });
  const chatPreference = { store, catalog: createEngineCatalog(DEFAULT_MODELS) };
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
      const preference = await store.read();
      const choice = preference?.engineId === "codex" ? await chatPreference.catalog.catalogPreference(preference) : null;
      return choice ? {
        model: choice.modelId,
        open: () => createCodexRuntime({
          model: choice.modelId, effort: choice.effort, runCli,
          withRound: async (_signal, task) => task({ url: "http://127.0.0.1:1/mcp/fixture", token: "fake-token" }),
        }),
      } : null;
    },
  });
  const now = () => new Date(2026, 10, 30, 12);
  const turns = createRunningWork<RunningTurn>();
  const { port, close } = await startTestServer(() =>
    express().use(express.json(), chatRoutes({ vault, tutor, turns, now, log: vi.fn(), chatPreference }), conversationRoutes({ vault, turns, now })),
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

    await store.write({ engineId: "codex", modelId: "gpt-6.2-astra", effort: "low" });
    expect((await chat()).at(-1)).toMatchObject({
      type: "done", engine: "codex", model: "gpt-6.2-astra", entry: { engine: "codex", text: "Codex selecionado" },
    });
    const firstArgs = runCli.mock.calls[0]![0].args;
    expect(firstArgs[firstArgs.indexOf("--model") + 1]).toBe("gpt-6.2-astra");
    expect(firstArgs).toContain('model_reasoning_effort="low"');

    await store.write({ engineId: "codex", modelId: "gpt-6.2-sol", effort: "default" });
    expect((await chat()).at(-1)).toMatchObject({ type: "done", engine: "codex", model: "gpt-6.2-sol" });
    const secondArgs = runCli.mock.calls[1]![0].args;
    expect(secondArgs[secondArgs.indexOf("--model") + 1]).toBe("gpt-6.2-sol");
    expect(secondArgs.some((arg) => arg.startsWith("model_reasoning_effort="))).toBe(false);

    failing = true;
    const failed = await chat();
    expect(failed).toContainEqual(expect.objectContaining({ type: "error" }));
    expect(JSON.stringify(failed)).not.toContain("diagnóstico privado");
    expect(failed.at(-1)).not.toHaveProperty("engine");
    expect(failed.at(-1)).not.toHaveProperty("model");
    expect(fake.calls).toHaveLength(1);
    expect(runCli).toHaveBeenCalledTimes(3);
    const saved = conversationResponseSchema.parse((await send(port, { path: "/api/conversation" })).json);
    expect(saved.entries.find((entry) => entry.text === "Codex selecionado")).toMatchObject({ engine: "codex" });
  } finally {
    await tutor.close();
    await close();
  }
});

/** Um turno que fica no meio da resposta até `finish` ou até o sinal abortar. */
async function bootSlowTurn(end: () => TutorEvent[] = () => [{ type: "text", text: "Resposta inteira" }]) {
  const { vault } = await vaults.make();
  const now = () => new Date(2026, 10, 30, 12);
  const tutor = createScriptedTutor({});
  const finish = Promise.withResolvers<void>();
  vi.spyOn(tutor, "chat").mockImplementation(async function* ({ signal }) {
    yield { type: "status", text: "Escrevendo a aula" };
    yield { type: "text_delta", text: "Começo da resposta" };
    yield { type: "status", text: "Escrevendo a aula" };
    await Promise.race([finish.promise, new Promise<void>((resolve) => signal.addEventListener("abort", () => resolve(), { once: true }))]);
    if (!signal.aborted) yield* end();
  });
  const log = vi.fn();
  const turns = createRunningWork<RunningTurn>();
  const { port, close } = await startTestServer((port) =>
    createApp({ port, devOrigins: false, webDist: null, log, routers: [chatRoutes({ vault, tutor, turns, now, log }), conversationRoutes({ vault, turns, now })] }),
  );
  const post = (path: string, body: object) =>
    send(port, { path, method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
  /** Pergunta, lê o começo da resposta e devolve como ir embora. */
  const ask = async () => {
    const client = new AbortController();
    const response = await fetch(`http://127.0.0.1:${port}/api/chat`, {
      method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ message: "oi" }), signal: client.signal,
    });
    const reader = response.body!.getReader();
    let text = "";
    while (!text.includes("Começo da resposta")) text += new TextDecoder().decode((await reader.read()).value);
    return () => client.abort();
  };
  const conversation = async () => conversationResponseSchema.parse((await send(port, { path: "/api/conversation" })).json);
  return { finish, turns, log, post, ask, conversation, close };
}

it("o cliente que sai não cancela: a conversa mostra o turno em andamento e depois a resposta inteira", async () => {
  const { finish, log, ask, conversation, close } = await bootSlowTurn();
  try {
    const leave = await ask();
    leave();
    await vi.waitFor(async () => expect((await conversation()).running?.status).toBe("Escrevendo a aula"), 10_000);
    const during = await conversation();
    expect(during.running).toMatchObject({ message: "oi" });
    expect(during.entries).toMatchObject([{ role: "user", text: "oi" }]);
    finish.resolve();
    await vi.waitFor(async () => expect((await conversation()).running).toBeNull(), 10_000);
    const { entries } = await conversation();
    expect(entries).toMatchObject([{ role: "user" }, { role: "assistant", text: "Resposta inteira" }]);
    expect(entries[1]).not.toHaveProperty("error");
    expect(log).not.toHaveBeenCalled();
  } finally {
    await close();
  }
});

it("o erro que acontece depois de o cliente sair fica na conversa", async () => {
  const { finish, ask, conversation, close } = await bootSlowTurn(() => [{ type: "error", kind: "network", message: "sem rede" }]);
  try {
    const leave = await ask();
    leave();
    finish.resolve();
    await vi.waitFor(async () => expect((await conversation()).running).toBeNull(), 10_000);
    expect((await conversation()).entries.at(-1)).toMatchObject({ role: "assistant", error: { kind: "network", message: "sem rede" } });
  } finally {
    await close();
  }
});

it.each([
  { how: "parar, mesmo por quem reabriu a página", stop: ({ post }: Awaited<ReturnType<typeof bootSlowTurn>>) => post("/api/chat/stop", {}).then((reply) => expect(reply.status).toBe(204)) },
  { how: "desligar o servidor", stop: ({ turns }: Awaited<ReturnType<typeof bootSlowTurn>>) => turns.stopAll() },
])("$how grava o parcial como interrompido antes de responder", async ({ stop }) => {
  const server = await bootSlowTurn();
  try {
    const leave = await server.ask();
    leave();
    await stop(server);
    expect(await server.conversation()).toMatchObject({
      running: null,
      entries: [
        { role: "user", text: "oi" },
        { role: "assistant", text: "Começo da resposta", error: { kind: "unknown", message: "Resposta interrompida." } },
      ],
    });
    expect(server.log).not.toHaveBeenCalled();
  } finally {
    await server.close();
  }
});

it("recusa a segunda mensagem da mesma conversa sem gravá-la; parar outra conversa ou parar depois do fim não muda nada", async () => {
  const { finish, post, ask, conversation, close } = await bootSlowTurn();
  try {
    await ask();
    const refused = await post("/api/chat", { message: "outra" });
    expect(refused.status).toBe(409);
    expect(refused.json).toMatchObject({ error: { code: "conflict", message: expect.stringContaining("ainda está respondendo") } });
    expect((await post("/api/chat/stop", { courseId: "exemplo" })).status).toBe(204);
    expect((await conversation()).running).not.toBeNull();
    finish.resolve();
    await vi.waitFor(async () => expect((await conversation()).running).toBeNull(), 10_000);
    expect((await post("/api/chat/stop", {})).status).toBe(204);
    expect((await conversation()).entries.map(({ text }) => text)).toEqual(["oi", "Resposta inteira"]);
  } finally {
    await close();
  }
});

it("em inglês localiza só o status ao vivo da IA no SSE", async () => {
  const { vault } = await vaults.make();
  const now = () => new Date(2026, 10, 30, 12);
  const tutor = createScriptedTutor({
    chat: [
      { type: "status", text: "Escrevendo a aula 03-filas. Isso leva de 3 a 6 minutos." },
      { type: "text", text: "Pronto." },
    ],
  });
  const turns = createRunningWork<RunningTurn>();
  const { port, close } = await startTestServer(() =>
    express().use(express.json(), chatRoutes({ vault, tutor, turns, now, log: vi.fn(), language: { current: async () => "en" as const } })),
  );
  try {
    const response = await send(port, {
      path: "/api/chat", method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ message: "Oi" }),
    });
    const events = response.text.trim().split("\n").map((line) => chatStreamEventSchema.parse(JSON.parse(line)));
    expect(events).toContainEqual({ type: "status", text: "Writing the lesson 03-filas. This takes 3 to 6 minutes." });
    expect(events).toContainEqual({ type: "text", text: "Pronto." });
  } finally {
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
  const turns = createRunningWork<RunningTurn>();
  const { port, close } = await startTestServer(() => express().use(express.json(), chatRoutes({ vault, tutor, turns, now, log: vi.fn() })));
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

type ChatErrorKind = "network" | "invalid" | "timeout" | "unknown";
type FakeTurn = Parameters<typeof createFakeQuery>[0][number];

/** Roteiro da IA falsa que termina em cada tipo de erro, opcionalmente depois de um pedaço da resposta. */
function errorTurn(kind: ChatErrorKind, mid: boolean): FakeTurn {
  const partial = mid ? [streamTextDelta("Começo da resposta")] : [];
  if (kind === "network") return [...partial, resultMessage({ subtype: "error_during_execution", errors: ["network down"] })];
  if (kind === "invalid") return [...partial, assistantText("", "invalid_request"), resultMessage({ subtype: "error_during_execution", errors: ["x"] })];
  if (kind === "timeout") return [...partial, { hang: true }];
  return [...partial, resultMessage({ subtype: "error_during_execution", errors: ["falha inesperada"] })];
}

const chatErrorCases = (["pt", "en"] as const).flatMap((language) =>
  (["network", "invalid", "timeout", "unknown"] as const).flatMap((kind) =>
    (["antes", "meio"] as const).map((position) => ({
      language, kind, position, mid: position === "meio",
      label: `${kind} ${position} (${language})`,
    })),
  ),
);

it.each(chatErrorCases)("entrega erro $label até a conversa gravada e volta a responder", async ({ language, kind, position, mid }) => {
  const { root, vault } = await vaults.make();
  const query = createFakeQuery([errorTurn(kind, mid), [assistantText("Depois do erro"), resultMessage()]]);
  const limits = structuredClone(DEFAULT_LIMITS);
  if (kind === "timeout") limits.chat.turnTimeoutMs = 50;
  const now = () => new Date(2026, 10, 30, 12);
  const tutor = createClaudeTutor({
    vault, index: createFakeIndex(), cwd: root, env: {}, models: DEFAULT_MODELS, limits,
    queryFn: query.queryFn, language: async () => language,
  });
  const preference = { current: async () => language };
  const turns = createRunningWork<RunningTurn>();
  const { port, close } = await startTestServer(() => express().use(express.json(),
    chatRoutes({ vault, tutor, turns, now, log: vi.fn(), language: preference }),
    conversationRoutes({ vault, turns, now, language: preference }),
  ));
  const chat = async (message: string) => {
    const reply = await send(port, {
      path: "/api/chat", method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ message }),
    });
    expect(reply.status).toBe(200);
    return reply.text.trim().split("\n").map((line) => chatStreamEventSchema.parse(JSON.parse(line)));
  };
  const expected = agentMessages[language].errors[kind];
  try {
    const events = await chat("Oi");
    expect(events.filter((event) => event.type === "error")).toEqual([{ type: "error", kind, message: expected }]);
    if (mid) expect(events).toContainEqual({ type: "text_delta", text: "Começo da resposta" });
    else expect(events.some((event) => event.type === "text" || event.type === "text_delta")).toBe(false);
    expect(events.at(-1)).toMatchObject({
      type: "done",
      entry: { role: "assistant", text: mid ? "Começo da resposta" : "", error: { kind, message: expected } },
    });
    if (language === "en") expect(JSON.stringify(events)).not.toContain(agentMessages.pt.errors[kind]);

    const saved = conversationResponseSchema.parse((await send(port, { path: "/api/conversation" })).json);
    expect(saved.entries).toMatchObject([
      { role: "user", text: "Oi" },
      { role: "assistant", text: mid ? "Começo da resposta" : "", error: { kind, message: expected } },
    ]);
    expect((await vault.readConversation("2026-11-30"))[1]?.error).toEqual({ kind, message: agentMessages.pt.errors[kind] });

    const recovered = await chat("De novo");
    expect(recovered.some((event) => event.type === "error")).toBe(false);
    expect(recovered.at(-1)).toMatchObject({
      type: "done", entry: { role: "assistant", text: "Depois do erro" },
    });
  } finally {
    await tutor.close();
    await close();
  }
});

it.each([
  { enabled: true, selected: true, effort: "high", model: "claude-sonnet-5-5", sdkEffort: "high", applies: true },
  { enabled: true, selected: true, effort: "default", model: "claude-opus-5-5", sdkEffort: undefined, applies: true },
  { enabled: true, selected: true, effort: "high", model: "claude-opus-5-5", sdkEffort: undefined, applies: false },
  { enabled: true, selected: false, effort: "default", model: "claude-opus-5-5", sdkEffort: undefined, applies: false },
  { enabled: false, selected: true, effort: "high", model: "claude-sonnet-5-5", sdkEffort: undefined, applies: false },
] as const)("aplica apenas a preferencia Claude valida com a flag ligada: %j", async ({ enabled, selected, effort, model, sdkEffort, applies }) => {
  const { root, vault } = await vaults.make();
  const models = { ...DEFAULT_MODELS, chat: "haiku" as const };
  const local = await vaults.make();
  const store = enginePreferenceStore({ file: join(local.root, "engine-preference.json"), vaultDir: root });
  if (selected) await store.write({ engineId: "claude", modelId: model, effort });

  const fake = createFakeQuery([[assistantText("Vamos estudar filas."), resultMessage()]]);
  const runs: RunRecord[] = [];
  const tutor = createClaudeTutor({
    vault, index: createFakeIndex(), cwd: root, env: {}, models, queryFn: fake.queryFn, onRun: (record) => runs.push(record),
  });
  const now = () => new Date(2026, 10, 30, 12);
  const chatPreference = enabled ? { store, catalog: createEngineCatalog(models) } : undefined;
  const turns = createRunningWork<RunningTurn>();
  const { port, close } = await startTestServer(() => express().use(express.json(), chatRoutes({ vault, tutor, turns, now, log: vi.fn(), chatPreference })));
  try {
    const response = await send(port, { path: "/api/chat", method: "POST", headers: { "content-type": "application/json" }, body: '{"message":"Oi"}' });
    expect(response.status).toBe(200);
    const events = response.text.trim().split("\n").map((line) => chatStreamEventSchema.parse(JSON.parse(line)));
    expect(fake.calls).toHaveLength(1);
    expect(fake.calls[0]?.options.model).toBe(applies ? model : "haiku");
    expect(fake.calls[0]?.options.effort).toBe(sdkEffort);
    expect(runs).toHaveLength(1);
    expect(runs[0]?.model).toBe(applies ? model : "haiku");
    expect(runs[0]?.effort).toBe(applies ? effort : undefined);
    const done = events.at(-1);
    expect(done).toMatchObject({ type: "done", entry: { text: "Vamos estudar filas." } });
    if (enabled) expect(done).toMatchObject({ engine: "claude", model: applies ? model : "claude-haiku-5-5" });
    else {
      expect(done).not.toHaveProperty("engine");
      expect(done).not.toHaveProperty("model");
    }
  } finally {
    await tutor.close();
    await close();
  }
});
