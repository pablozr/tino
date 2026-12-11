import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { Server } from "@modelcontextprotocol/sdk/server/index.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { CallToolRequestSchema, CallToolResultSchema, ErrorCode, ListToolsRequestSchema, McpError } from "@modelcontextprotocol/sdk/types.js";
import { TOOL_SETS } from "@tino/agent";
import { z } from "zod";

const config = z.object({
  optIn: z.literal("1"),
  url: z.url().regex(/^http:\/\/127\.0\.0\.1:[1-9][0-9]{0,4}\/mcp\/[a-f0-9-]{36}$/),
  token: z.string().regex(/^[A-Za-z0-9_-]{43}$/),
}).safeParse({
  optIn: process.env.TINO_MCP_STDIO,
  url: process.env.TINO_MCP_ROUND_URL,
  token: process.env.TINO_MCP_ROUND_TOKEN,
});

if (!config.success) {
  console.error("MCP stdio desligado ou sem credencial temporária válida.");
  process.exit(1);
}

// Um proxy herdado poderia receber o token em vez do servidor local.
const envProxyFlag = /--use[-_]env[-_]proxy\b/;
if (process.env.NODE_USE_ENV_PROXY === "1" || envProxyFlag.test(process.env.NODE_OPTIONS ?? "")
  || process.execArgv.some((arg) => envProxyFlag.test(arg))) {
  console.error("MCP stdio exige conexão local direta. Desative o modo proxy do Node neste processo.");
  process.exit(1);
}
const upstream = new Client({ name: "tino-stdio", version: "0.0.0" });
const http = new StreamableHTTPClientTransport(new URL(config.data.url), {
  requestInit: { redirect: "error", headers: { authorization: `Bearer ${config.data.token}` } },
});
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
server.onclose = () => void upstream.close();

try {
  await upstream.connect(http, { timeout: 3000 });
  process.stdin.once("end", () => void server.close());
  await server.connect(new StdioServerTransport());
} catch {
  await upstream.close();
  console.error("MCP local indisponível ou rodada encerrada.");
  process.exitCode = 1;
}
