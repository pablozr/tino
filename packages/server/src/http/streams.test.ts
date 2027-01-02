import { request } from "node:http";
import express from "express";
import { afterEach, describe, expect, it } from "vitest";
import { createApp } from "./create-app.ts";
import { openNdjson } from "./ndjson.ts";
import { createSseHub } from "./sse.ts";
import { startTestServer } from "../testing/test-server.ts";

let running: Awaited<ReturnType<typeof startTestServer>> | null = null;
afterEach(async () => {
  await running?.close();
  running = null;
});

/** Abre GET e devolve o que chegou até `until` ser verdadeiro; fechar a conexão é por conta do chamador. */
function openStream(port: number, path: string): Promise<{ res: import("node:http").IncomingMessage; req: import("node:http").ClientRequest; chunks: string[] }> {
  return new Promise((resolve, reject) => {
    const req = request({ host: "127.0.0.1", port, path }, (res) => {
      const chunks: string[] = [];
      res.setEncoding("utf8");
      res.on("data", (c: string) => chunks.push(c));
      resolve({ res, req, chunks });
    });
    req.on("error", reject);
    req.end();
  });
}

async function waitFor(check: () => boolean): Promise<void> {
  for (let i = 0; i < 100 && !check(); i++) await new Promise((r) => setTimeout(r, 20));
  expect(check()).toBe(true);
}

describe("NDJSON", () => {
  it("manda uma linha por evento e ignora o que vem depois de o cliente fechar", async () => {
    let sendLate = (): void => {};
    let closed = false;
    const router = express.Router();
    router.get("/api/stream", (_req, res) => {
      const stream = openNdjson(res);
      res.on("close", () => (closed = true));
      sendLate = () => {
        stream.send({ type: "text", text: "tarde" });
        stream.end();
      };
      stream.send({ type: "text", text: "a" });
      stream.send({ type: "text", text: "b" });
    });
    running = await startTestServer((port) => createApp({ port, devOrigins: false, routers: [router], webDist: null, log: () => {} }));
    const { req, res, chunks } = await openStream(running.port, "/api/stream");
    await waitFor(() => chunks.join("").split("\n").length >= 3);
    expect(res.headers["content-type"]).toContain("application/x-ndjson");
    expect(chunks.join("").split("\n").filter(Boolean).map((l) => JSON.parse(l))).toEqual([
      { type: "text", text: "a" },
      { type: "text", text: "b" },
    ]);
    req.destroy();
    await waitFor(() => closed);
    expect(sendLate).not.toThrow();
  });
});

describe("SSE", () => {
  it("manda hello ao conectar, o broadcast depois e encerra no closeAll", async () => {
    const hub = createSseHub();
    const router = express.Router();
    router.get("/api/events", hub.handler);
    running = await startTestServer((port) => createApp({ port, devOrigins: false, routers: [router], webDist: null, log: () => {} }));
    const { res, chunks } = await openStream(running.port, "/api/events");
    await waitFor(() => chunks.join("").includes("hello"));
    expect(res.headers["content-type"]).toContain("text/event-stream");
    hub.broadcast({ type: "change", topics: ["today"] });
    await waitFor(() => chunks.join("").includes('"change"'));
    expect(chunks.join("")).toContain('data: {"type":"hello"}\n\n');
    const ended = new Promise<void>((resolve) => res.on("end", resolve));
    hub.closeAll();
    await ended;
  });

  it("manda o ping no intervalo configurado", async () => {
    const hub = createSseHub({ pingMs: 30 });
    const router = express.Router();
    router.get("/api/events", hub.handler);
    running = await startTestServer((port) => createApp({ port, devOrigins: false, routers: [router], webDist: null, log: () => {} }));
    const { req, chunks } = await openStream(running.port, "/api/events");
    await waitFor(() => chunks.join("").includes(": ping"));
    req.destroy();
    hub.closeAll();
  });
});
