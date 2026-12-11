import { execFile } from "node:child_process";
import { join } from "node:path";
import { promisify } from "node:util";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import express from "express";
import { afterEach, expect, it, vi } from "vitest";
import { createTestContext } from "../../../agent/src/testing/tool-test-data.ts";
import { createApp } from "../http/create-app.ts";
import { createSerialQueue } from "../queue/serial-queue.ts";
import { createTempVaults } from "../testing/temp-vault.ts";
import { startTestServer } from "../testing/test-server.ts";
import { createMcpHttp } from "./read-only-http.ts";

const launcher = join(import.meta.dirname, "stdio.ts");
const fixtureToken = "A".repeat(43);
const fixtureId = "12345678-1234-4234-9234-123456789abc";
const vaults = createTempVaults();
afterEach(() => vaults.cleanup());

const exec = promisify(execFile);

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
      const client = new Client({ name: "stdio-test", version: "0.0.0" });
      try {
        await client.connect(new StdioClientTransport({
          command: process.execPath, args: [launcher], stderr: "pipe",
          env: {
            TINO_MCP_STDIO: "1", TINO_MCP_ROUND_URL: url, TINO_MCP_ROUND_TOKEN: token,
            NODE_USE_ENV_PROXY: "0",
          },
        }));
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
      }
    });
  } finally {
    mcp.close();
    await listener.close();
  }
});

it.each([
  { label: "sem opt-in", optIn: "", token: fixtureToken, host: "127.0.0.1" },
  { label: "sem token", optIn: "1", token: "", host: "127.0.0.1" },
  { label: "com host fora do formato local", optIn: "1", token: fixtureToken, host: "localhost" },
])("encerra $label sem escrever no canal MCP", async ({ optIn, token, host }) => {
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
    expect(stderr).toHaveBeenCalledExactlyOnceWith("MCP stdio desligado ou sem credencial temporária válida.");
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
  await expect(exec(process.execPath, [launcher], {
    env: {
      ...process.env, TINO_MCP_STDIO: "1", TINO_MCP_ROUND_TOKEN: fixtureToken,
      TINO_MCP_ROUND_URL: `http://127.0.0.1:${reservation.port}/mcp/${fixtureId}`,
    },
    timeout: 4000,
  })).rejects.toMatchObject({ code: 1, stdout: "", stderr: "MCP local indisponível ou rodada encerrada.\n" });
});

it("recusa redirecionamento antes de repassar a credencial", async () => {
  const paths: string[] = [];
  const listener = await startTestServer(() => express()
    .use((req, _res, next) => { paths.push(req.path); next(); })
    .post("/mcp/:round", (_req, res) => res.redirect(307, "/other"))
    .post("/other", (_req, res) => res.sendStatus(401)));
  try {
    await expect(exec(process.execPath, [launcher], {
      env: {
        ...process.env, TINO_MCP_STDIO: "1", TINO_MCP_ROUND_TOKEN: fixtureToken,
        TINO_MCP_ROUND_URL: `http://127.0.0.1:${listener.port}/mcp/${fixtureId}`,
      },
      timeout: 4000,
    })).rejects.toMatchObject({ code: 1, stdout: "" });
    expect(paths).toEqual([`/mcp/${fixtureId}`]);
  } finally {
    await listener.close();
  }
});

it("recusa o modo proxy do Node antes de enviar a credencial", async () => {
  await expect(exec(process.execPath, [launcher], {
    env: {
      ...process.env, TINO_MCP_STDIO: "1", TINO_MCP_ROUND_TOKEN: fixtureToken,
      TINO_MCP_ROUND_URL: `http://127.0.0.1:1/mcp/${fixtureId}`,
      NODE_USE_ENV_PROXY: "1",
    },
    timeout: 4000,
  })).rejects.toMatchObject({ code: 1, stdout: "", stderr: expect.stringContaining("MCP stdio exige conexão local direta") });
});
