import { describe, expect, it } from "vitest";
import { z } from "zod";
import { buildToolOptions } from "../config/agent-options.ts";
import { createTestContext, sampleCourse, sampleLesson } from "../testing/tool-test-data.ts";
import { createToolRunner, createToolServer, TOOL_SETS } from "./tool-sets.ts";

describe("TOOL_SETS", () => {
  it("define as ferramentas de cada modo, sem nunca expor Agent", () => {
    const names = (set: keyof typeof TOOL_SETS) => TOOL_SETS[set].map((t) => t.name);
    expect(names("chat")).toEqual(["read_study_state", "read_lesson", "search_vault", "author_lesson", "author_course", "discover_topics", "save_interest", "update_saved", "write_profile", "write_plan"]);
    expect(names("interview")).toEqual(["read_study_state", "write_profile", "write_plan", "author_course"]);
    expect(names("session")).toEqual(["read_study_state", "read_lesson", "search_vault", "propose_session"]);
    for (const set of Object.values(TOOL_SETS)) expect(set.map((t) => t.name)).not.toContain("Agent");
  });

  it("somente leitura só nas ferramentas que não gravam", () => {
    const writers = Object.values(TOOL_SETS).flat().filter((t) => !t.readOnly).map((t) => t.name);
    expect(new Set(writers)).toEqual(new Set(["author_lesson", "author_course", "discover_topics", "save_interest", "update_saved", "write_profile", "write_plan", "propose_session"]));
  });
});

describe("createToolRunner", () => {
  it("executa pelo nome simples e recusa nome fora do conjunto", async () => {
    const { ctx } = createTestContext({ seed: { courses: [sampleCourse()], lessons: [{ courseId: "backend", lesson: sampleLesson() }] } });
    const runner = createToolRunner("session", ctx);
    expect(await runner.call("read_lesson", { courseId: "backend", lessonId: "01-filas" })).toMatchObject({ ok: true });
    expect(await runner.call("write_profile", { body: "x" })).toMatchObject({ ok: false, code: "invalid_input" });
  });
});

describe("createToolServer", () => {
  it("cria o servidor in-process chamado tino", () => {
    const { ctx } = createTestContext();
    const server = createToolServer("chat", ctx);
    expect(server).toMatchObject({ type: "sdk", name: "tino" });
  });
});

async function listMcpTools(server: ReturnType<typeof createToolServer>) {
  type Transport = Parameters<typeof server.instance.connect>[0];
  const reply = Promise.withResolvers<Parameters<Transport["send"]>[0]>();
  const transport: Transport = {
    start: async () => {},
    close: async () => {},
    send: async (message) => reply.resolve(message),
  };
  await server.instance.connect(transport);
  try {
    transport.onmessage?.({ jsonrpc: "2.0", id: 1, method: "tools/list" });
    const message = await reply.promise;
    if (!("result" in message)) throw new Error("tools/list falhou");
    return z.object({ tools: z.array(z.looseObject({ name: z.string(), _meta: z.record(z.string(), z.unknown()).optional() })) }).parse(message.result);
  } finally {
    await server.instance.close();
  }
}

describe("carregamento das ferramentas MCP", () => {
  const rare = ["author_lesson", "author_course", "discover_topics", "write_profile", "write_plan"];
  const alwaysLoaded = { "anthropic/alwaysLoad": true };

  it.each([undefined, "0", "true"])("carrega todas no chat com a opção %s", async (value) => {
    const { ctx } = createTestContext();
    if (value !== undefined) ctx.env.TINO_DEFER_RARE_TOOLS = value;
    const result = await listMcpTools(createToolServer("chat", ctx));
    expect(result.tools).toEqual(TOOL_SETS.chat.map((spec) => expect.objectContaining({
      name: spec.name,
      description: spec.description,
      _meta: alwaysLoaded,
    })));
  });

  it("adia só as cinco definições raras e preserva a configuração do chat", async () => {
    const { ctx } = createTestContext();
    const standard = createToolServer("chat", ctx);
    ctx.env.TINO_DEFER_RARE_TOOLS = "1";
    const pilot = createToolServer("chat", ctx);
    const before = await listMcpTools(standard);
    const after = await listMcpTools(pilot);
    expect(after.tools).toEqual(before.tools.map(({ _meta, ...definition }) =>
      rare.includes(definition.name) ? definition : { ...definition, _meta },
    ));
    const options = (toolServer: ReturnType<typeof createToolServer>) => buildToolOptions({
      model: ctx.models.chat, env: ctx.env, cwd: ctx.cwd, toolServer,
      toolNames: TOOL_SETS.chat.map((tool) => tool.name), web: true, maxTurns: 5,
    });
    const { mcpServers: _standard, ...standardOptions } = options(standard);
    const { mcpServers: _pilot, ...pilotOptions } = options(pilot);
    expect(pilotOptions).toEqual(standardOptions);
    expect(pilotOptions).toMatchObject({ tools: ["WebSearch", "WebFetch"], settingSources: [], persistSession: false, permissionMode: "dontAsk" });
    expect(pilot.timeout).toBe(standard.timeout);

    const runner = createToolRunner("chat", ctx);
    expect(await runner.call("write_profile", { body: "Quero estudar backend." })).toMatchObject({ ok: true });
    expect(await runner.call("propose_session", {})).toMatchObject({ ok: false, code: "invalid_input" });
  });

  it.each(["interview", "session"] as const)("mantém o catálogo de %s com a opção ligada", async (mode) => {
    const { ctx } = createTestContext();
    const before = await listMcpTools(createToolServer(mode, ctx));
    ctx.env.TINO_DEFER_RARE_TOOLS = "1";
    const after = await listMcpTools(createToolServer(mode, ctx));
    expect(after).toEqual(before);
    expect(after.tools).toEqual(TOOL_SETS[mode].map((tool) => expect.objectContaining({ name: tool.name, _meta: alwaysLoaded })));
  });
});
