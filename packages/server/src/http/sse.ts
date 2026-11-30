import type { ServerEvent } from "@tino/core";
import type { RequestHandler, Response } from "express";

const PING_MS = 25_000;

/** Clientes de GET /api/events; `hello` ao conectar, `: ping` a cada 25 s para manter a conexão. */
export function createSseHub(options: { startedAt: string; pingMs?: number }): {
  handler: RequestHandler;
  broadcast(ev: ServerEvent): void;
  closeAll(): void;
} {
  const clients = new Set<Response>();
  const frame = (ev: ServerEvent) => `data: ${JSON.stringify(ev)}\n\n`;
  const timer = setInterval(() => {
    for (const res of clients) res.write(": ping\n\n");
  }, options.pingMs ?? PING_MS);
  timer.unref();

  return {
    handler: (req, res) => {
      res.status(200).type("text/event-stream").setHeader("cache-control", "no-cache");
      res.setHeader("connection", "keep-alive");
      res.flushHeaders();
      clients.add(res);
      req.on("close", () => clients.delete(res));
      res.write(frame({ type: "hello", serverStartedAt: options.startedAt }));
    },
    broadcast: (ev) => {
      for (const res of clients) res.write(frame(ev));
    },
    closeAll: () => {
      clearInterval(timer);
      for (const res of clients) res.end();
      clients.clear();
    },
  };
}
