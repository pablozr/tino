import { randomBytes, randomUUID, timingSafeEqual } from "node:crypto";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";
import { TOOL_SETS } from "@tino/agent";
import type { ToolContext } from "@tino/agent";
import { Router, json } from "express";
import { desktopCredential } from "./desktop-credential.ts";

type Round = {
  context: ToolContext;
  token: Buffer;
  expiresAt: number;
  desktop: boolean;
  revoke(): void;
};

export function createMcpHttp(options: {
  port: number;
  serialize: ToolContext["serialize"];
  now: () => number;
}) {
  const rounds = new Map<string, Round>();
  const tools = TOOL_SETS.chat.filter((spec) => spec.readOnly);
  const router = Router();
  const host = `127.0.0.1:${options.port}`;
  let closed = false;
  let desktopTicket: { id: string; round: Round; sealed: string } | undefined;

  function active(id: string, round: Round) {
    return rounds.get(id) === round && options.now() < round.expiresAt && !round.context.signal.aborted;
  }

  router.use("/mcp", (req, res, next) => {
    res.setHeader("cache-control", "no-store");
    if (req.headers.host !== host || req.socket.localAddress !== "127.0.0.1" || req.headers.origin !== undefined) {
      res.status(403).end();
      return;
    }
    next();
  });

  router.get("/mcp/desktop-ticket", (_req, res) => {
    if (!desktopTicket || !active(desktopTicket.id, desktopTicket.round)) {
      res.status(404).end();
      return;
    }
    res.type("text/plain").send(desktopTicket.sealed);
  });

  router.all("/mcp/:roundId", (req, res, next) => {
    const id = req.params.roundId;
    const token = req.headers.authorization?.match(/^Bearer ([A-Za-z0-9_-]{43})$/i)?.[1];
    const round = rounds.get(id);
    if (!round || !token || !timingSafeEqual(round.token, Buffer.from(token, "ascii")) || !active(id, round)) {
      res.setHeader("www-authenticate", "Bearer");
      res.status(401).end();
      return;
    }
    if (req.method === "DELETE" && round.desktop) {
      round.revoke();
      res.status(204).end();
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
    for (const spec of tools) {
      server.registerTool(spec.name, {
        description: spec.description,
        inputSchema: spec.shape,
        annotations: { readOnlyHint: true },
      }, (input) => options.serialize(async () => {
        // A credencial pode vencer enquanto a chamada espera a fila ou lê o cofre.
        if (!active(id, round)) throw new Error("Rodada indisponível.");
        const outcome = await spec.call(input, round.context);
        if (!active(id, round)) throw new Error("Rodada indisponível.");
        return { content: [{ type: "text", text: outcome.text }], isError: !outcome.ok };
      }));
    }
    await server.connect(transport);
    await transport.handleRequest(req, res, req.body);
  });

  function openRound(context: ToolContext, desktop: boolean) {
    if (closed || context.signal.aborted) throw new Error("Rodada indisponível.");
    const id = randomUUID();
    const token = randomBytes(32).toString("base64url");
    const duration = context.limits.chat.turnTimeoutMs;
    const expiresAt = options.now() + duration;
    const timer = setTimeout(revoke, duration).unref();
    function revoke() {
      clearTimeout(timer);
      rounds.delete(id);
      if (desktopTicket?.id === id) desktopTicket = undefined;
    }
    const round = { context, token: Buffer.from(token, "ascii"), expiresAt, desktop, revoke };
    rounds.set(id, round);
    return { id, round, access: { url: `http://${host}/mcp/${id}`, token } };
  }

  return {
    router,
    async offerDesktopRound(context: ToolContext) {
      if (desktopTicket) throw new Error("Já existe uma rodada do Desktop.");
      const { id, round, access } = openRound(context, true);
      try {
        const sealed = await desktopCredential("seal", Buffer.from(JSON.stringify(access)).toString("base64"));
        if (!active(id, round) || desktopTicket) throw new Error("Rodada indisponível.");
        desktopTicket = { id, round, sealed };
      } catch (error) {
        round.revoke();
        throw error;
      }
    },
    /** Só código do servidor registra rodadas. A credencial vai apenas para o cliente da rodada. */
    async withRound<T>(context: ToolContext, run: (access: { url: string; token: string }) => Promise<T>): Promise<T> {
      const { round, access } = openRound(context, false);
      try {
        return await run(access);
      } finally {
        round.revoke();
      }
    },
    close() {
      closed = true;
      for (const round of rounds.values()) round.revoke();
    },
  };
}
