import { join } from "node:path";
import { PassThrough } from "node:stream";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import express from "express";
import { afterEach, expect, it, vi } from "vitest";
import { createTestContext } from "../../../agent/src/testing/tool-test-data.ts";
import { compose } from "../compose.ts";
import { loadConfig } from "../config/load-config.ts";
import { createApp } from "../http/create-app.ts";
import { createSerialQueue } from "../queue/serial-queue.ts";
import { createTempVaults } from "../testing/temp-vault.ts";
import { send, startTestServer } from "../testing/test-server.ts";
import * as windowsCredential from "./desktop-credential.ts";
import { createMcpHttp } from "./read-only-http.ts";

const launcher = join(import.meta.dirname, "stdio.ts");
const fixtureToken = "A".repeat(43);
const fixtureId = "12345678-1234-4234-9234-123456789abc";
const vaults = createTempVaults();
afterEach(() => vaults.cleanup());

/** Aguarda o resultado real do bootstrap usando HTTP local, sem o custo de iniciar outro Node. */
async function runFailingLauncher({ url, port, proxy }: { url?: string; port?: number; proxy?: boolean }) {
  const exitSignal = new Error("process.exit");
  const exit = vi.spyOn(process, "exit").mockImplementation(() => { throw exitSignal; });
  const stdout = vi.spyOn(process.stdout, "write").mockReturnValue(true);
  const stderr = vi.spyOn(console, "error").mockImplementation(() => {});
  const previousExitCode = process.exitCode;
  vi.stubEnv("TINO_MCP_STDIO", "1");
  vi.stubEnv("TINO_MCP_ROUND_URL", url);
  vi.stubEnv("TINO_MCP_ROUND_TOKEN", url ? fixtureToken : undefined);
  vi.stubEnv("TINO_MCP_DESKTOP_PORT", port === undefined ? undefined : String(port));
  vi.stubEnv("NODE_USE_ENV_PROXY", proxy ? "1" : "0");
  vi.stubEnv("NODE_OPTIONS", undefined);
  vi.resetModules();
  try {
    await import("./stdio.ts").catch((error: unknown) => {
      if (error !== exitSignal) throw error;
    });
    expect(stdout).not.toHaveBeenCalled();
    return {
      code: exit.mock.calls[0]?.[0] ?? process.exitCode,
      messages: stderr.mock.calls.map(([message]) => message),
    };
  } finally {
    process.exitCode = previousExitCode;
    vi.unstubAllEnvs();
    exit.mockRestore();
    stdout.mockRestore();
    stderr.mockRestore();
  }
}

it("repassa só as ferramentas de leitura do cofre fictício por stdio", async () => {
  const { vault } = await vaults.make();
  const { ctx } = createTestContext();
  let mcp!: ReturnType<typeof createMcpHttp>;
  const listener = await startTestServer((port) => {
    mcp = createMcpHttp({ port, now: Date.now, serialize: createSerialQueue() });
    return createApp({ port, devOrigins: false, routers: [], webDist: null, log: () => {}, mcpRouter: mcp.router });
  });
  try {
    await mcp.withRound({ ...ctx, vault }, async ({ url, token }) => {
      // Mantém o protocolo stdio real nos dois sentidos, sem iniciar outro Node.
      const requests = new PassThrough();
      const responses = new PassThrough();
      const launcherTransport = new StdioServerTransport(requests, responses);
      const client = new Client({ name: "stdio-test", version: "0.0.0" });
      const stdin = vi.spyOn(process, "stdin", "get").mockReturnValue(requests as unknown as typeof process.stdin);
      const exit = vi.spyOn(process, "exit").mockImplementation((code) => { throw new Error(`Lançador encerrou: ${code}`); });
      vi.stubEnv("TINO_MCP_STDIO", "1");
      vi.stubEnv("TINO_MCP_ROUND_URL", url);
      vi.stubEnv("TINO_MCP_ROUND_TOKEN", token);
      vi.stubEnv("NODE_USE_ENV_PROXY", "0");
      vi.stubEnv("NODE_OPTIONS", undefined);
      vi.doMock("@modelcontextprotocol/sdk/server/stdio.js", () => ({
        StdioServerTransport: function () { return launcherTransport; },
      }));
      vi.resetModules();
      try {
        await import("./stdio.ts");
        await client.connect(new StdioServerTransport(responses, requests));
        const { tools } = await client.listTools();
        expect(tools.map((tool) => tool.name).sort()).toEqual(["read_lesson", "read_study_state", "search_vault"]);
        await expect(client.callTool({ name: "write_plan", arguments: {} })).rejects.toThrow("Ferramenta de leitura desconhecida.");
        const result = await client.callTool({ name: "read_lesson", arguments: { courseId: "exemplo", lessonId: "01-primeira" } });
        expect(result).toMatchObject({
          content: [{ type: "text", text: expect.stringContaining("cursos/exemplo/01-primeira.md") }],
          isError: false,
        });
      } finally {
        await client.close();
        await launcherTransport.close();
        requests.destroy();
        responses.destroy();
        vi.doUnmock("@modelcontextprotocol/sdk/server/stdio.js");
        vi.unstubAllEnvs();
        stdin.mockRestore();
        exit.mockRestore();
      }
    });
  } finally {
    mcp.close();
    await listener.close();
  }
});

it.each([
  { label: "sem opt-in", optIn: "", token: fixtureToken, host: "127.0.0.1", message: "MCP stdio desligado." },
  { label: "sem token", optIn: "1", token: "", host: "127.0.0.1", message: "MCP stdio desligado ou sem credencial temporária válida." },
  { label: "com host fora do formato local", optIn: "1", token: fixtureToken, host: "localhost", message: "MCP stdio desligado ou sem credencial temporária válida." },
])("encerra $label sem escrever no canal MCP", async ({ optIn, token, host, message }) => {
  const exitSignal = new Error("process.exit");
  const exit = vi.spyOn(process, "exit").mockImplementation(() => { throw exitSignal; });
  const stdout = vi.spyOn(process.stdout, "write").mockReturnValue(true);
  const stderr = vi.spyOn(console, "error").mockImplementation(() => {});
  const createTransport = vi.fn(function () {
    throw new Error("configuração inválida tentou abrir transporte MCP");
  });
  vi.stubEnv("TINO_MCP_STDIO", optIn);
  vi.stubEnv("TINO_MCP_ROUND_TOKEN", token);
  vi.stubEnv("TINO_MCP_ROUND_URL", `http://${host}:1/mcp/${fixtureId}`);
  vi.doMock("@modelcontextprotocol/sdk/client/streamableHttp.js", () => ({
    StreamableHTTPClientTransport: createTransport,
  }));
  // Cada import roda a validação do lançador sem esperar outro Node iniciar.
  vi.resetModules();
  try {
    await expect(import("./stdio.ts")).rejects.toBe(exitSignal);
    expect(exit).toHaveBeenCalledExactlyOnceWith(1);
    expect(stdout).not.toHaveBeenCalled();
    expect(stderr).toHaveBeenCalledExactlyOnceWith(message);
    expect(createTransport).not.toHaveBeenCalled();
  } finally {
    vi.doUnmock("@modelcontextprotocol/sdk/client/streamableHttp.js");
    vi.unstubAllEnvs();
    exit.mockRestore();
    stdout.mockRestore();
    stderr.mockRestore();
  }
});

it("encerra com o servidor desligado e sem mostrar a credencial", async () => {
  const reservation = await startTestServer(() => express());
  await reservation.close();
  await expect(runFailingLauncher({ url: `http://127.0.0.1:${reservation.port}/mcp/${fixtureId}` }))
    .resolves.toEqual({ code: 1, messages: ["MCP local indisponível ou rodada encerrada."] });
});

it("recusa redirecionamento antes de repassar a credencial", async () => {
  const paths: string[] = [];
  const listener = await startTestServer(() => express()
    .use((req, _res, next) => { paths.push(req.path); next(); })
    .post("/mcp/:round", (_req, res) => res.redirect(307, "/other"))
    .post("/other", (_req, res) => res.sendStatus(401)));
  try {
    await expect(runFailingLauncher({ url: `http://127.0.0.1:${listener.port}/mcp/${fixtureId}` }))
      .resolves.toMatchObject({ code: 1 });
    expect(paths).toEqual([`/mcp/${fixtureId}`]);
  } finally {
    await listener.close();
  }
});

it("recusa o modo proxy do Node antes de enviar a credencial", async () => {
  await expect(runFailingLauncher({ url: `http://127.0.0.1:1/mcp/${fixtureId}`, proxy: true }))
    .resolves.toEqual({ code: 1, messages: [expect.stringContaining("MCP stdio exige conexão local direta")] });
});

it("o lançador encerra sem credencial emitida", async () => {
  const listener = await startTestServer((port) => {
    const mcp = createMcpHttp({ port, now: Date.now, serialize: createSerialQueue() });
    return createApp({ port, devOrigins: false, routers: [], webDist: null, log: () => {}, mcpRouter: mcp.router });
  });
  try {
    await expect(runFailingLauncher({ port: listener.port }))
      .resolves.toEqual({ code: 1, messages: [expect.stringContaining("sem credencial")] });
  } finally {
    await listener.close();
  }
});

it("mantém o ticket do Desktop em leitura mesmo com escritas HTTP habilitadas", async ({ onTestFinished }) => {
  const ticketVault = createTempVaults();
  const exercise = ticketVault.make().then(({ root }) => checkReadOnlyDesktopTicket(root));
  onTestFinished(async () => {
    // O timeout do Vitest não cancela o corpo. Espere o app fechar o SQLite antes de remover o cofre.
    await Promise.allSettled([exercise]);
    await ticketVault.cleanup();
  });
  await exercise;
});

async function checkReadOnlyDesktopTicket(root: string): Promise<void> {
  const { port, close } = await startTestServer(() => express());
  await close();
  const config = loadConfig([
    "--data-dir", root, "--index-file", join(root, "index.sqlite"), "--log-dir", join(root, "logs"),
    "--port", String(port), "--mcp-http", "--mcp-http-writes", "--mcp-desktop", "--rebuild-index",
  ], {});
  if (!config.ok) throw new Error(config.error.message);
  const app = compose(config.value, () => {});
  const sealed = Buffer.from("ticket-ficticio").toString("base64");
  const protect = vi.spyOn(windowsCredential, "desktopCredential").mockResolvedValue(sealed);
  const ticketPath = "/mcp/desktop-ticket";
  try {
    await app.start();
    expect((await send(port, { path: "/api/today/ensure", method: "POST", headers: { "content-type": "application/json" }, body: "{}" })).status).toBe(404);
    expect((await send(port, { path: ticketPath, headers: { origin: "http://127.0.0.1" } })).status).toBe(403);
    const ticket = await send(port, { path: ticketPath });
    expect(ticket.status).toBe(200);
    expect(ticket.headers["cache-control"]).toBe("no-store");
    expect(ticket.text).toBe(sealed);
    expect(protect).toHaveBeenCalledTimes(1);
    expect(protect).toHaveBeenCalledWith("seal", expect.any(String));
    const input = protect.mock.calls[0]![1];
    const { url, token } = JSON.parse(Buffer.from(input, "base64").toString("utf8"));
    const path = new URL(url).pathname;
    expect((await send(port, { path, method: "DELETE" })).status).toBe(401);
    const headers = { authorization: `Bearer ${token}` };
    const listed = await send(port, {
      path, method: "POST",
      headers: { ...headers, "content-type": "application/json", accept: "application/json, text/event-stream" },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/list" }),
    });
    expect(listed.status).toBe(200);
    expect(JSON.parse(listed.text).result.tools.map((tool: { name: string }) => tool.name).sort()).toEqual([
      "read_lesson", "read_study_state", "search_vault",
    ]);
    expect((await send(port, { path, headers, method: "DELETE" })).status).toBe(204);
    expect((await send(port, { path, headers })).status).toBe(401);
    expect((await send(port, { path: ticketPath })).status).toBe(404);
  } finally {
    protect.mockRestore();
    await app.stop();
  }
}

// A integração com DPAPI no filho requer Windows local; o CI roda HTTP com um selo
// fictício e continua rodando DPAPI real no teste de expiração abaixo.
it.skipIf(process.platform !== "win32" || process.env.GITHUB_ACTIONS === "true")("emite e revoga por stdio uma credencial de leitura selada pelo Windows", async () => {
  const { root } = await vaults.make();
  const { port, close } = await startTestServer(() => express());
  await close();
  const config = loadConfig([
    "--data-dir", root, "--index-file", join(root, "index.sqlite"), "--log-dir", join(root, "logs"),
    "--port", String(port), "--mcp-http", "--mcp-desktop", "--rebuild-index",
  ], {});
  if (!config.ok) throw new Error(config.error.message);
  const messages: string[] = [];
  const app = compose(config.value, (message) => {
    if (message.startsWith("Credencial de leitura do Desktop indisponível.")) messages.push(message);
  });
  const client = new Client({ name: "desktop-test", version: "0.0.0" });
  const ticketPath = "/mcp/desktop-ticket";
  try {
    await app.start();
    expect((await send(port, { path: "/api/today/ensure", method: "POST", headers: { "content-type": "application/json" }, body: "{}" })).status).toBe(404);
    expect((await send(port, { path: ticketPath, headers: { origin: "http://127.0.0.1" } })).status).toBe(403);
    const ticket = await send(port, { path: ticketPath });
    expect(ticket.status, messages.join("\n") || "Credencial não publicada pelo servidor.").toBe(200);
    expect(ticket.headers["cache-control"]).toBe("no-store");
    const plaintext = await windowsCredential.desktopCredential("unseal", ticket.text);
    const { url } = JSON.parse(Buffer.from(plaintext, "base64").toString("utf8"));
    expect((await send(port, { path: new URL(url).pathname, method: "DELETE" })).status).toBe(401);

    // O worker do Vitest exige a grafia exata de SystemRoot; o SDK busca SYSTEMROOT.
    const systemRoot = process.env.SystemRoot;
    if (!systemRoot) throw new Error("SystemRoot ausente no teste Windows.");
    const transport = new StdioClientTransport({
      command: process.execPath, args: [launcher], stderr: "pipe",
      env: {
        SYSTEMROOT: systemRoot, TINO_MCP_STDIO: "1",
        TINO_MCP_DESKTOP_PORT: String(port), NODE_USE_ENV_PROXY: "0",
      },
    });
    let diagnostics = "";
    transport.stderr?.on("data", (chunk: Buffer) => { diagnostics += chunk.toString("utf8"); });
    try {
      await client.connect(transport);
    } catch (error) {
      throw new Error(diagnostics.trim() || "O lançador encerrou sem diagnóstico.", { cause: error });
    }
    const { tools } = await client.listTools();
    expect(tools.map(({ name }) => name).sort()).toEqual(["read_lesson", "read_study_state", "search_vault"]);
    const result = await client.callTool({ name: "read_lesson", arguments: { courseId: "exemplo", lessonId: "01-primeira" } });
    expect(result).toMatchObject({ isError: false, content: [{ text: expect.stringContaining("cursos/exemplo/01-primeira.md") }] });
    await client.close();
    expect((await send(port, { path: ticketPath })).status).toBe(404);
  } finally {
    await client.close();
    await app.stop();
  }
}, 50_000); // Três operações do DPAPI, mais a inicialização do servidor e do cliente.

it.skipIf(process.platform !== "win32")("recusa a credencial do Desktop depois do vencimento", async () => {
  let now = 0;
  let mcp!: ReturnType<typeof createMcpHttp>;
  const listener = await startTestServer((port) => {
    mcp = createMcpHttp({ port, now: () => now, serialize: createSerialQueue() });
    return createApp({ port, devOrigins: false, routers: [], webDist: null, log: () => {}, mcpRouter: mcp.router });
  });
  try {
    const { ctx } = createTestContext();
    await mcp.offerDesktopRound(ctx);
    const ticket = await send(listener.port, { path: "/mcp/desktop-ticket" });
    expect(ticket.status).toBe(200);
    const plaintext = await windowsCredential.desktopCredential("unseal", ticket.text);
    const { url, token } = JSON.parse(Buffer.from(plaintext, "base64").toString("utf8"));
    const path = new URL(url).pathname;
    const headers = { authorization: `Bearer ${token}` };
    expect((await send(listener.port, { path, headers })).status).toBe(405);
    now += ctx.limits.chat.turnTimeoutMs;
    expect((await send(listener.port, { path: "/mcp/desktop-ticket" })).status).toBe(404);
    expect((await send(listener.port, { path, headers })).status).toBe(401);
  } finally {
    mcp.close();
    await listener.close();
  }
}, 35_000); // Duas operações do DPAPI.
