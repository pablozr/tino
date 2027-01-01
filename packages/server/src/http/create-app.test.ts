import express from "express";
import { writeFile } from "node:fs/promises";
import { join } from "node:path";
import { z } from "zod";
import { afterEach, describe, expect, it } from "vitest";
import { createTempVaults } from "../testing/temp-vault.ts";
import { send, startTestServer } from "../testing/test-server.ts";
import { createApp } from "./create-app.ts";
import { HttpError } from "./http-error.ts";
import { parseInput } from "./parse-input.ts";

const bodySchema = z.object({ status: z.enum(["done", "skipped"]) });
const logs: string[] = [];
const fixtures = createTempVaults();
let running: Awaited<ReturnType<typeof startTestServer>> | null = null;

async function boot(devOrigins = false, webDist: string | null = null): Promise<number> {
  const router = express.Router();
  router.get("/health", (_req, res) => res.json({ ok: true }));
  router.post("/api/echo", (req, res) => res.json(parseInput(bodySchema, req.body)));
  router.get("/api/boom", () => {
    throw new Error("segredo-interno");
  });
  router.get("/api/nope", () => {
    throw new HttpError(409, "conflict", "Já existe.");
  });
  running = await startTestServer((port) => createApp({ port, devOrigins, routers: [router], webDist, log: (m) => logs.push(m) }));
  return running.port;
}

afterEach(async () => {
  try {
    await running?.close();
  } finally {
    running = null;
    logs.length = 0;
    await fixtures.cleanup();
  }
});

describe("createApp", () => {
  it("recusa Host de outro nome", async () => {
    const port = await boot();
    const res = await send(port, { path: "/health", headers: { host: "evil.example" } });
    expect(res.status).toBe(403);
  });

  it("sem Origin, recusa requisição que o navegador marca como vinda de outro site", async () => {
    const port = await boot();
    expect((await send(port, { path: "/health", headers: { "sec-fetch-site": "cross-site" } })).status).toBe(403);
    expect((await send(port, { path: "/health", headers: { "sec-fetch-site": "same-site" } })).status).toBe(403);
    expect((await send(port, { path: "/health", headers: { "sec-fetch-site": "same-origin" } })).status).toBe(200);
    expect((await send(port, { path: "/health", headers: { "sec-fetch-site": "none" } })).status).toBe(200);
  });

  it("recusa Origin desconhecida e libera a permitida", async () => {
    const port = await boot();
    const bad = await send(port, { path: "/health", headers: { origin: "https://evil.example" } });
    expect(bad.status).toBe(403);
    const good = await send(port, { path: "/health", headers: { origin: "app://tino" } });
    expect(good.status).toBe(200);
    expect(good.headers["access-control-allow-origin"]).toBe("app://tino");
    expect(good.headers.vary).toBe("origin");
  });

  it("aceita a origem do Vite só com devOrigins", async () => {
    const dev = await send(await boot(true), { path: "/health", headers: { origin: "http://localhost:5173" } });
    expect(dev.status).toBe(200);
    expect(dev.headers["access-control-allow-origin"]).toBe("http://localhost:5173");
    await running?.close();
    const prod = await send(await boot(false), { path: "/health", headers: { origin: "http://127.0.0.1:5173" } });
    expect(prod.status).toBe(403);
  });

  it("responde OPTIONS com 204", async () => {
    const port = await boot();
    const res = await send(port, { method: "OPTIONS", path: "/api/echo", headers: { origin: "app://tino" } });
    expect(res.status).toBe(204);
    expect(res.headers["access-control-allow-methods"]).toBe("GET, POST, PUT");
  });

  it("exige application/json no POST e no PUT", async () => {
    const port = await boot();
    expect((await send(port, { method: "PUT", path: "/api/echo", headers: { "content-type": "text/plain" }, body: "{}" })).status).toBe(415);
    const res = await send(port, { method: "POST", path: "/api/echo", headers: { "content-type": "text/plain" }, body: "{}" });
    expect(res.status).toBe(415);
    const none = await send(port, { method: "POST", path: "/api/echo" });
    expect(none.status).toBe(415);
  });

  it("recusa corpo acima de 64 KB com 413", async () => {
    const port = await boot();
    const body = JSON.stringify({ status: "x".repeat(70 * 1024) });
    const res = await send(port, { method: "POST", path: "/api/echo", headers: { "content-type": "application/json" }, body });
    expect(res.status).toBe(413);
    expect(res.json).toMatchObject({ error: { code: "payload_too_large" } });
  });

  it("recusa JSON quebrado com 400", async () => {
    const port = await boot();
    const res = await send(port, { method: "POST", path: "/api/echo", headers: { "content-type": "application/json" }, body: "{oops" });
    expect(res.status).toBe(400);
    expect(res.json).toMatchObject({ error: { code: "invalid_input" } });
  });

  it("responde 415 quando o JSON usa uma codificação não suportada", async () => {
    const port = await boot();
    const res = await send(port, {
      method: "POST",
      path: "/api/echo",
      headers: { "content-type": "application/json; charset=iso-8859-1" },
      body: '{"status":"done"}',
    });
    expect(res.status).toBe(415);
    expect(res.json).toEqual({ error: { code: "unsupported_media_type", message: "Codificação não suportada." } });
  });

  it("serve a interface compilada com a política de conteúdo e mantém o 404 de arquivo ausente", async () => {
    const { root } = await fixtures.make();
    await writeFile(join(root, "index.html"), "<h1>Tino de teste</h1>", "utf8");
    const port = await boot(false, root);

    const page = await send(port, { path: "/" });
    expect(page.status).toBe(200);
    expect(page.text).toBe("<h1>Tino de teste</h1>");
    expect(page.headers["content-security-policy"]).toContain("img-src 'self' data:");
    expect(page.headers["content-security-policy"]).toContain("frame-ancestors 'none'");
    const missing = await send(port, { path: "/nao-existe.css" });
    expect(missing.status).toBe(404);
    expect(missing.json).toMatchObject({ error: { code: "not_found" } });
  });

  it("recusa corpo fora do esquema com o caminho da issue", async () => {
    const port = await boot();
    const res = await send(port, { method: "POST", path: "/api/echo", headers: { "content-type": "application/json" }, body: '{"status":"zzz"}' });
    expect(res.status).toBe(400);
    expect(res.json).toMatchObject({ error: { code: "invalid_input", issues: [{ path: "status" }] } });
  });

  it("aceita corpo válido", async () => {
    const port = await boot();
    const res = await send(port, { method: "POST", path: "/api/echo", headers: { "content-type": "application/json" }, body: '{"status":"done"}' });
    expect(res.status).toBe(200);
    expect(res.json).toEqual({ status: "done" });
  });

  it("devolve HttpError com o status dele", async () => {
    const port = await boot();
    const res = await send(port, { path: "/api/nope" });
    expect(res.status).toBe(409);
    expect(res.json).toEqual({ error: { code: "conflict", message: "Já existe." } });
  });

  it("transforma erro inesperado em 500 sem pilha, e registra no log", async () => {
    const port = await boot();
    const res = await send(port, { path: "/api/boom" });
    expect(res.status).toBe(500);
    expect(res.json).toEqual({ error: { code: "internal", message: "erro interno" } });
    expect(res.text).not.toContain("segredo-interno");
    expect(logs.join("\n")).toContain("segredo-interno");
  });

  it("devolve 404 no formato de erro para rota desconhecida", async () => {
    const port = await boot();
    const res = await send(port, { path: "/api/x" });
    expect(res.status).toBe(404);
    expect(res.json).toMatchObject({ error: { code: "not_found" } });
  });
});
