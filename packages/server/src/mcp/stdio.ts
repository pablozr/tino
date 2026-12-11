import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { Server } from "@modelcontextprotocol/sdk/server/index.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { CallToolRequestSchema, CallToolResultSchema, ErrorCode, ListToolsRequestSchema, McpError } from "@modelcontextprotocol/sdk/types.js";
import { TOOL_SETS } from "@tino/agent";
import { z } from "zod";
import { desktopCredential } from "./desktop-credential.ts";

const accessSchema = z.object({
  url: z.url().regex(/^http:\/\/127\.0\.0\.1:[1-9][0-9]{0,4}\/mcp\/[a-f0-9-]{36}$/),
  token: z.string().regex(/^[A-Za-z0-9_-]{43}$/),
});

if (process.env.TINO_MCP_STDIO !== "1") {
  console.error("MCP stdio desligado.");
  process.exit(1);
}

// Um proxy herdado poderia receber o token em vez do servidor local.
const envProxyFlag = /--use[-_]env[-_]proxy\b/;
if (process.env.NODE_USE_ENV_PROXY === "1" || envProxyFlag.test(process.env.NODE_OPTIONS ?? "")
  || process.execArgv.some((arg) => envProxyFlag.test(arg))) {
  console.error("MCP stdio exige conexão local direta. Desative o modo proxy do Node neste processo.");
  process.exit(1);
}
async function acquireAccess() {
  const { TINO_MCP_ROUND_URL: url, TINO_MCP_ROUND_TOKEN: token, TINO_MCP_DESKTOP_PORT: port } = process.env;
  if (url !== undefined || token !== undefined) return { ...accessSchema.parse({ url, token }), desktop: false };
  const validPort = z.string().regex(/^[1-9][0-9]{0,4}$/).transform(Number).pipe(z.number().max(65535)).parse(port);
  const origin = `http://127.0.0.1:${validPort}`;
  const res = await fetch(`${origin}/mcp/desktop-ticket`, { redirect: "error", signal: AbortSignal.timeout(3000) });
  const length = Number(res.headers.get("content-length"));
  if (!res.ok || length < 1 || length > 8192 || res.headers.has("content-encoding")) throw new Error();
  const sealed = z.string().regex(/^[A-Za-z0-9+/]+={0,2}$/).parse(await res.text());
  const plaintext = await desktopCredential("unseal", sealed);
  const access = accessSchema.parse(JSON.parse(Buffer.from(plaintext, "base64").toString("utf8")));
  if (new URL(access.url).origin !== origin) throw new Error();
  return { ...access, desktop: true };
}

let access: Awaited<ReturnType<typeof acquireAccess>>;
try {
  access = await acquireAccess();
} catch {
  console.error("MCP stdio desligado ou sem credencial temporária válida.");
  process.exit(1);
}

const upstream = new Client({ name: "tino-stdio", version: "0.0.0" });
const headers = { authorization: `Bearer ${access.token}` };
const http = new StreamableHTTPClientTransport(new URL(access.url), { requestInit: { redirect: "error", headers } });
const server = new Server({ name: "tino", version: "0.0.0" }, { capabilities: { tools: {} } });
const allowed = new Set(TOOL_SETS.chat.filter((tool) => tool.readOnly).map((tool) => tool.name));
const unavailable = () => new McpError(ErrorCode.InternalError, "MCP local indisponível ou rodada encerrada.");

server.setRequestHandler(ListToolsRequestSchema, async (_request, { signal }) => {
  try {
    const result = await upstream.listTools({}, { signal });
    return { tools: result.tools.filter((tool) => allowed.has(tool.name) && tool.annotations?.readOnlyHint === true) };
  } catch {
    throw unavailable();
  }
});
server.setRequestHandler(CallToolRequestSchema, async ({ params }, { signal }) => {
  if (!allowed.has(params.name)) throw new McpError(ErrorCode.InvalidParams, "Ferramenta de leitura desconhecida.");
  try {
    return await upstream.callTool({ name: params.name, arguments: params.arguments }, CallToolResultSchema, { signal });
  } catch {
    throw unavailable();
  }
});
async function release() {
  await upstream.close();
  if (access.desktop) {
    await fetch(access.url, { method: "DELETE", headers, redirect: "error", signal: AbortSignal.timeout(1000) })
      .then((res) => res.body?.cancel(), () => {});
  }
}
server.onclose = () => void release();

try {
  await upstream.connect(http, { timeout: 3000 });
  process.stdin.once("end", () => void server.close());
  await server.connect(new StdioServerTransport());
} catch {
  await release();
  console.error("MCP local indisponível ou rodada encerrada.");
  process.exitCode = 1;
}
