import { Server } from "node:http";
import { join } from "node:path";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { afterEach, expect, it, vi } from "vitest";
import { createTestContext } from "../../../agent/src/testing/tool-test-data.ts";
import { compose } from "../compose.ts";
import { loadConfig } from "../config/load-config.ts";
import { createApp } from "../http/create-app.ts";
import { createSerialQueue } from "../queue/serial-queue.ts";
import { createTempVaults } from "../testing/temp-vault.ts";
import { send, startTestServer } from "../testing/test-server.ts";
import { createMcpHttp } from "./read-only-http.ts";

const vaults = createTempVaults();
afterEach(async () => {
  vi.restoreAllMocks();
  await vaults.cleanup();
});

const list = { jsonrpc: "2.0", id: 1, method: "tools/list" };
const lesson = { name: "read_lesson", arguments: { courseId: "exemplo", lessonId: "01-primeira" } };

async function setup(allowWrites = false) {
  const { vault } = await vaults.make();
  const { ctx } = createTestContext();
  ctx.vault = vault;
  const serialize = createSerialQueue();
  const queued = vi.fn();
  let time = 0;
  let mcp!: ReturnType<typeof createMcpHttp>;
  const { port, close } = await startTestServer((port) => {
    mcp = createMcpHttp({
      port, now: () => time, allowWrites,
      serialize: (task) => {
        queued();
        return serialize(task);
      },
    });
    return createApp({ port, devOrigins: false, routers: [], webDist: null, log: () => {}, mcpRouter: mcp.router });
  });

  return {
    ctx,
    mcp,
    serialize,
    queued,
    expire: () => { time += ctx.limits.chat.turnTimeoutMs; },
    async close() {
      mcp.close();
      await close();
    },
    post(url: string, token?: string, extraHeaders: Record<string, string> = {}, body: unknown = list) {
      return send(port, {
        path: new URL(url).pathname,
        method: "POST",
        headers: {
          "content-type": "application/json",
          accept: "application/json, text/event-stream",
          ...(token ? { authorization: `Bearer ${token}` } : {}),
          ...extraHeaders,
        },
        body: JSON.stringify(body),
      });
    },
  };
}

it("exige o token da rodada, rejeita origens HTTP e revoga a credencial no fim", async () => {
  const fixture = await setup();
  try {
    const original = await fixture.mcp.withRound(fixture.ctx, async (access) => {
      expect((await fixture.post(access.url)).status).toBe(401);
      expect((await fixture.post(access.url, access.token)).status).toBe(200);
      expect((await fixture.post(access.url, access.token, { origin: new URL(access.url).origin })).status).toBe(403);
      expect((await fixture.post(access.url, access.token, { host: "outro.example" })).status).toBe(403);

      await fixture.mcp.withRound(fixture.ctx, async (other) => {
        expect((await fixture.post(other.url, access.token)).status).toBe(401);
        expect((await fixture.post(access.url, other.token)).status).toBe(401);
      });
      return access;
    });
    expect((await fixture.post(original.url, original.token)).status).toBe(401);
  } finally {
    await fixture.close();
  }
});

it("rejeita o token vencido e uma rodada abortada", async () => {
  const fixture = await setup();
  try {
    await fixture.mcp.withRound(fixture.ctx, async (access) => {
      fixture.expire();
      expect((await fixture.post(access.url, access.token)).status).toBe(401);
    });
    const controller = new AbortController();
    await fixture.mcp.withRound({ ...fixture.ctx, signal: controller.signal }, async (access) => {
      controller.abort();
      expect((await fixture.post(access.url, access.token)).status).toBe(401);
    });
  } finally {
    await fixture.close();
  }
});

it("lista só leituras e despacha a aula fictícia pela fila compartilhada", async () => {
  const fixture = await setup();
  try {
    const onCall = vi.fn();
    await fixture.mcp.withRound({ ...fixture.ctx, onCall }, async (access) => {
      const client = new Client({ name: "tino-test", version: "0.0.0" });
      try {
        await client.connect(new StreamableHTTPClientTransport(new URL(access.url), {
          requestInit: { headers: { authorization: `Bearer ${access.token}` } },
        }));
        const { tools } = await client.listTools();
        expect(tools.map(({ name }) => name).sort()).toEqual(["read_lesson", "read_study_state", "search_vault"]);
        expect(tools.every(({ annotations }) => annotations?.readOnlyHint === true)).toBe(true);
        expect(await client.callTool({ name: "write_plan", arguments: {} })).toMatchObject({ isError: true });
        expect(onCall).not.toHaveBeenCalled();

        const hold = Promise.withResolvers<void>();
        const enqueued = Promise.withResolvers<void>();
        const earlier = fixture.serialize(() => hold.promise);
        fixture.queued.mockImplementationOnce(enqueued.resolve);
        const reading = client.callTool(lesson);
        try {
          await Promise.race([enqueued.promise, reading]);
          expect(fixture.queued).toHaveBeenCalledTimes(1);
          expect(onCall).not.toHaveBeenCalled();
        } finally {
          hold.resolve();
          await earlier;
        }
        const result = await reading;
        expect(result).toMatchObject({
          content: [{ type: "text", text: expect.stringContaining("cursos/exemplo/01-primeira.md") }],
          isError: false,
        });
        expect(onCall).toHaveBeenCalledWith(expect.objectContaining({ name: "read_lesson", ok: true }));
      } finally {
        await client.close();
      }
    });
  } finally {
    await fixture.close();
  }
});

it("só habilita escritas no servidor e na rodada autorizada", async () => {
  const fixture = await setup(true);
  try {
    const plan = { jsonrpc: "2.0", id: 2, method: "tools/call", params: {
      name: "write_plan", arguments: { dailyMinutes: 30, body: "Plano fictício." },
    } };
    await fixture.mcp.withRound(fixture.ctx, async (access) => {
      expect((await fixture.post(access.url, access.token)).text).not.toContain('"write_plan"');
      expect((await fixture.post(access.url, access.token, {}, plan)).text).toContain('"isError":true');
    });
    await fixture.mcp.withRound(fixture.ctx, async (access) => {
      expect((await fixture.post(access.url)).status).toBe(401);
      expect((await fixture.post(access.url, undefined, {}, plan)).status).toBe(401);
      const { json } = await fixture.post(access.url, access.token);
      const writes = ["author_lesson", "author_course", "discover_topics", "save_interest", "update_saved", "write_profile", "write_plan"];
      expect(json).toMatchObject({ result: { tools: expect.arrayContaining(
        writes.map((name) => expect.objectContaining({ name, annotations: { readOnlyHint: false } })),
      ) } });
      expect(fixture.queued).not.toHaveBeenCalled();
    }, { allowWrites: true });
  } finally {
    await fixture.close();
  }
});

it.each([false, true])("ordena escritas concorrentes com a fila do app (expira=%s)", async (expires) => {
  const fixture = await setup(true);
  try {
    const writePlan = vi.spyOn(fixture.ctx.vault, "writePlan");
    await fixture.mcp.withRound(fixture.ctx, async (access) => {
      const hold = Promise.withResolvers<void>();
      const firstQueued = Promise.withResolvers<void>();
      const secondQueued = Promise.withResolvers<void>();
      const appWrite = fixture.serialize(() => hold.promise);
      const write = (id: number, body: string) => fixture.post(access.url, access.token, {}, {
        jsonrpc: "2.0", id, method: "tools/call", params: { name: "write_plan", arguments: { dailyMinutes: 30, body } },
      });
      fixture.queued.mockImplementationOnce(firstQueued.resolve).mockImplementationOnce(secondQueued.resolve);
      const first = write(1, "Primeiro plano.");
      let second: ReturnType<typeof write> | undefined;
      try {
        await Promise.race([firstQueued.promise, first]);
        expect(fixture.queued).toHaveBeenCalledTimes(1);
        second = write(2, "Segundo plano.");
        await Promise.race([secondQueued.promise, second]);
        expect(fixture.queued).toHaveBeenCalledTimes(2);
        expect(writePlan).not.toHaveBeenCalled();
        if (expires) fixture.expire();
      } finally {
        hold.resolve();
        await appWrite;
      }
      const responses = await Promise.all([first, second]);
      for (const response of responses) {
        expect(response).toMatchObject({ status: 200, json: { result: { isError: expires } } });
      }
      expect(writePlan.mock.calls.map(([plan]) => plan.body)).toEqual(expires ? [] : ["Primeiro plano.", "Segundo plano."]);
      if (!expires) expect((await fixture.ctx.vault.readPlan())?.body.trim()).toBe("Segundo plano.");
    }, { allowWrites: true });
  } finally {
    await fixture.close();
  }
});

it("reutiliza o limite de save_interest do agente na mesma rodada", async () => {
  const fixture = await setup(true);
  try {
    await fixture.mcp.withRound(fixture.ctx, async (access) => {
      const limit = fixture.ctx.limits.chat.perMessage.save_interest!;
      const save = (id: number) => fixture.post(access.url, access.token, {}, {
        jsonrpc: "2.0", id, method: "tools/call", params: { name: "save_interest", arguments: { text: `Assunto fictício ${id}` } },
      });
      for (let id = 1; id <= limit; id += 1) expect((await save(id)).text).toContain('"isError":false');
      expect((await save(limit + 1)).text).toContain("ERROR limit_exceeded");
      expect(fixture.queued).toHaveBeenCalledTimes(limit);
    }, { allowWrites: true });
  } finally {
    await fixture.close();
  }
});

it.each([[false, false], [false, true], [true, false], [true, true]])("compõe em 127.0.0.1 com MCP=%s e escritas=%s", async (enabled, writes) => {
  const { root } = await vaults.make();
  const reservation = await startTestServer(() => createApp({
    port: 0, devOrigins: false, routers: [], webDist: null, log: () => {},
  }));
  await reservation.close();
  const config = loadConfig([
    "--port", String(reservation.port), "--data-dir", root, "--log-dir", join(root, "logs"),
    "--index-file", join(root, "index.sqlite"), "--tutor", "fake", "--rebuild-index",
    ...(enabled ? ["--mcp-http"] : []),
    ...(writes ? ["--mcp-http-writes"] : []),
  ], {});
  if (!config.ok) throw new Error(config.error.message);
  expect(config.value.mcpHttp).toBe(enabled);
  expect(config.value.mcpHttpWrites).toBe(writes);
  const listen = vi.spyOn(Server.prototype, "listen");
  const app = compose(config.value, () => {});
  try {
    await app.start();
    // A inicialização também abre o dia. Aguarde a escrita antes de fechar o cofre fictício.
    expect((await send(reservation.port, {
      path: "/api/today/ensure", method: "POST", headers: { "content-type": "application/json" }, body: "{}",
    })).status).toBe(204);
    expect(listen).toHaveBeenCalledWith(reservation.port, "127.0.0.1", expect.any(Function));
    expect((await send(reservation.port, { path: "/mcp/fixture" })).status).toBe(enabled ? 401 : 404);
    expect(typeof app.withMcpRound).toBe(enabled ? "function" : "undefined");
    if (app.withMcpRound) {
      const { ctx } = createTestContext();
      await app.withMcpRound(ctx, async ({ url, token }) => {
        const result = await send(reservation.port, {
          path: new URL(url).pathname, method: "POST", body: JSON.stringify(list),
          headers: { "content-type": "application/json", accept: "application/json, text/event-stream", authorization: `Bearer ${token}` },
        });
        expect(result.status).toBe(200);
        expect(result.text.includes('"write_plan"')).toBe(writes);
      }, { allowWrites: true });
    }
  } finally {
    await app.stop();
  }
});
