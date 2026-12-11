import { randomBytes, randomUUID, timingSafeEqual } from "node:crypto";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";
import { TOOL_SETS } from "@tino/agent";
import type { ToolContext } from "@tino/agent";
import { Router, json } from "express";

type Round = {
  context: ToolContext;
  token: Buffer;
  expiresAt: number;
  allowWrites: boolean;
  revoke(): void;
};

export function createMcpHttp(options: {
  port: number;
  serialize: ToolContext["serialize"];
  now: () => number;
  allowWrites?: boolean;
}) {
  const rounds = new Map<string, Round>();
  const router = Router();
  const host = `127.0.0.1:${options.port}`;
  let closed = false;

  function active(id: string, round: Round) {
    return rounds.get(id) === round && options.now() < round.expiresAt && !round.context.signal.aborted;
  }

  router.all("/mcp/:roundId", (req, res, next) => {
    res.setHeader("cache-control", "no-store");
    if (req.headers.host !== host || req.socket.localAddress !== "127.0.0.1" || req.headers.origin !== undefined) {
      res.status(403).end();
      return;
    }

    const id = req.params.roundId;
    const token = req.headers.authorization?.match(/^Bearer ([A-Za-z0-9_-]{43})$/i)?.[1];
    const round = rounds.get(id);
    if (!round || !token || !timingSafeEqual(round.token, Buffer.from(token, "ascii")) || !active(id, round)) {
      res.setHeader("www-authenticate", "Bearer");
      res.status(401).end();
      return;
    }
    if (req.method !== "POST") {
      res.setHeader("allow", "POST");
      res.status(405).end();
      return;
    }
    if (!req.is("application/json")) {
      res.status(415).end();
      return;
    }
    next();
  }, json({ limit: "64kb", type: "application/json" }), async (req, res) => {
    const id = req.params.roundId;
    const round = rounds.get(id);
    if (!round || !active(id, round)) {
      res.setHeader("www-authenticate", "Bearer");
      res.status(401).end();
      return;
    }

    const server = new McpServer({ name: "tino", version: "0.0.0" });
    const transport = new StreamableHTTPServerTransport({ enableJsonResponse: true });
    res.once("close", () => void server.close());
    for (const spec of TOOL_SETS.chat) {
      if (!spec.readOnly && !round.allowWrites) continue;
      server.registerTool(spec.name, {
        description: spec.description,
        inputSchema: spec.shape,
        annotations: { readOnlyHint: spec.readOnly },
      }, async (input) => {
        // As ferramentas de escrita entram na fila só na hora de gravar.
        const serialize: ToolContext["serialize"] = (task) => options.serialize(() => {
          if (!active(id, round)) throw new Error("Rodada indisponível.");
          return task();
        });
        if (!active(id, round)) throw new Error("Rodada indisponível.");
        const outcome = spec.readOnly
          ? await serialize(() => spec.call(input, round.context))
          : await spec.call(input, { ...round.context, serialize });
        if (!active(id, round)) throw new Error("Rodada indisponível.");
        return { content: [{ type: "text", text: outcome.text }], isError: !outcome.ok };
      });
    }
    await server.connect(transport);
    await transport.handleRequest(req, res, req.body);
  });

  return {
    router,
    /** Só código do servidor registra rodadas. A credencial vai apenas para o cliente da rodada. */
    async withRound<T>(
      context: ToolContext,
      run: (access: { url: string; token: string }) => Promise<T>,
      scope?: { allowWrites: boolean },
    ): Promise<T> {
      if (closed || context.signal.aborted) throw new Error("Rodada indisponível.");
      const id = randomUUID();
      const token = randomBytes(32).toString("base64url");
      const duration = context.limits.chat.turnTimeoutMs;
      const expiresAt = options.now() + duration;
      const timer = setTimeout(revoke, duration).unref();
      function revoke() {
        clearTimeout(timer);
        rounds.delete(id);
      }
      const allowWrites = options.allowWrites === true && scope?.allowWrites === true;
      rounds.set(id, { context, token: Buffer.from(token, "ascii"), expiresAt, allowWrites, revoke });
      try {
        return await run({ url: `http://${host}/mcp/${id}`, token });
      } finally {
        revoke();
      }
    },
    close() {
      closed = true;
      for (const round of rounds.values()) round.revoke();
    },
  };
}
