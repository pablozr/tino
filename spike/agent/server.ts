import http from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { query } from "@anthropic-ai/claude-agent-sdk";

const PORT = 47821;
const here = path.dirname(fileURLToPath(import.meta.url));

const apiKeyWasSet = !!process.env.ANTHROPIC_API_KEY || process.env.STUDY_API_KEY_WAS_SET === "1";
const authTokenWasSet = !!process.env.ANTHROPIC_AUTH_TOKEN;

const cleanEnv: Record<string, string | undefined> = {};
for (const [k, v] of Object.entries(process.env)) {
  if (k.startsWith("ANTHROPIC_") || k.startsWith("CLAUDE_CODE_")) continue;
  cleanEnv[k] = v;
}

if (apiKeyWasSet || authTokenWasSet) {
  console.warn("!!! ATENCAO: ANTHROPIC_API_KEY/AUTH_TOKEN encontrada no ambiente; removida do agente. Verifique.");
}

if (!process.stdin.isTTY && process.env.SPIKE_NO_STDIN_EXIT !== "1") {
  process.stdin.on("end", () => process.exit(0));
  process.stdin.resume();
}
process.on("SIGTERM", () => process.exit(0));

const ALLOWED_ORIGINS = new Set([
  "http://localhost:1420",
  "http://tauri.localhost",
  "https://tauri.localhost",
  "tauri://localhost",
  "app://study",
]);

let lastApiKeySource: string | null = null;

function readBody(req: http.IncomingMessage): Promise<string> {
  return new Promise((resolve, reject) => {
    let data = "";
    req.on("data", (c) => (data += c));
    req.on("end", () => resolve(data));
    req.on("error", reject);
  });
}

const server = http.createServer(async (req, res) => {
  const origin = req.headers.origin;
  if (origin !== undefined) {
    if (!ALLOWED_ORIGINS.has(origin)) {
      console.warn(`origin recusada: ${origin}`);
      res.writeHead(403).end();
      return;
    }
    res.setHeader("Access-Control-Allow-Origin", origin);
    res.setHeader("Vary", "Origin");
  }

  if (req.method === "OPTIONS") {
    res.setHeader("Access-Control-Allow-Methods", "GET,POST");
    res.setHeader("Access-Control-Allow-Headers", "content-type");
    res.writeHead(204).end();
    return;
  }

  if (req.method === "GET" && req.url === "/health") {
    res.writeHead(200, { "content-type": "application/json" });
    res.end(JSON.stringify({ ok: true, pid: process.pid, node: process.version, apiKeyWasSet, authTokenWasSet, lastApiKeySource }));
    return;
  }

  if (req.method === "POST" && req.url === "/chat") {
    if (!req.headers["content-type"]?.startsWith("application/json")) {
      res.writeHead(415).end();
      return;
    }
    let message: string;
    try {
      const body = JSON.parse(await readBody(req));
      if (typeof body.message !== "string" || !body.message) throw new Error("message");
      message = body.message;
    } catch {
      res.writeHead(400).end();
      return;
    }

    const started = Date.now();
    console.log(`chat inicio origin=${origin ?? "-"}`);
    res.writeHead(200, { "content-type": "application/x-ndjson" });
    const send = (obj: unknown) => res.write(JSON.stringify(obj) + "\n");

    const abortController = new AbortController();
    let finished = false;
    res.on("close", () => {
      if (!finished) abortController.abort();
    });

    try {
      for await (const msg of query({
        prompt: message,
        options: {
          includePartialMessages: true,
          settingSources: [],
          tools: [],
          maxTurns: 1,
          env: cleanEnv,
          cwd: here,
          abortController,
        },
      })) {
        if (msg.type === "system" && msg.subtype === "init") {
          lastApiKeySource = msg.apiKeySource;
          send({ type: "init", apiKeySource: msg.apiKeySource, model: msg.model, claude_code_version: msg.claude_code_version });
        } else if (msg.type === "stream_event") {
          const ev = msg.event;
          if (ev.type === "content_block_delta" && ev.delta.type === "text_delta") {
            send({ type: "delta", text: ev.delta.text });
          }
        } else if (msg.type === "result") {
          send({
            type: "result",
            subtype: msg.subtype,
            is_error: msg.is_error,
            duration_ms: msg.duration_ms,
            total_cost_usd: msg.total_cost_usd,
            errors: "errors" in msg ? msg.errors : undefined,
          });
        }
      }
    } catch (e) {
      send({ type: "error", message: e instanceof Error ? e.message : String(e) });
    } finally {
      finished = true;
      res.end();
      console.log(`chat fim duration_ms=${Date.now() - started}`);
    }
    return;
  }

  res.writeHead(404).end();
});

server.on("error", (e: NodeJS.ErrnoException) => {
  if (e.code === "EADDRINUSE") {
    console.error(`porta ${PORT} ocupada, provavel processo orfao`);
  } else {
    console.error(e);
  }
  process.exit(1);
});

server.listen(PORT, "127.0.0.1", () => console.log(`listening ${PORT} pid=${process.pid}`));
