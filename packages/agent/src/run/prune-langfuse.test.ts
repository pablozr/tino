import { mkdtempDisposable } from "node:fs/promises";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { expect, it, vi } from "vitest";
import { recordLangfuseTrace, readLangfuseTraces } from "./langfuse-ledger.ts";
import { withLangfuse } from "./langfuse.ts";
import { pruneLangfuse } from "./prune-langfuse.ts";
import { createRunRecorder } from "./run-recorder.ts";

const origin = "https://cloud.langfuse.com";
const projectId = "test-project";
const now = new Date("2026-12-11T12:00:00Z");
const cutoff = new Date("2026-11-11T12:00:00Z");
const old = cutoff.getTime() - 1;
const traceId = (value: number) => value.toString(16).padStart(32, "0");

function fixture(path: string) {
  const env = {
    LOCALAPPDATA: path,
    LANGFUSE_PUBLIC_KEY: "public-test",
    LANGFUSE_SECRET_KEY: "secret-test",
    LANGFUSE_SYNTHETIC_PROJECT_ID: projectId,
  };
  const file = join(path, "Tino", "telemetry", "langfuse.sqlite");
  const report = vi.fn<(line: string) => void>();
  return { env, file, report };
}

async function fakeLangfuse(project = projectId, deleteStatuses = [200]) {
  const calls: { method: string | undefined; url: string | undefined; body: string; authorization?: string }[] = [];
  let deletes = 0;
  const server = createServer(async (req, res) => {
    req.setEncoding("utf8");
    let body = "";
    for await (const chunk of req) body += chunk;
    const { method, url, headers: { authorization } } = req;
    calls.push({ method, url, body, authorization });
    const projects = url === "/api/public/projects" && method === "GET";
    const traces = url === "/api/public/traces" && method === "DELETE";
    const otel = url === "/api/public/otel/v1/traces" && method === "POST";
    res.writeHead(projects || otel ? 200 : traces ? (deleteStatuses[deletes++] ?? 200) : 404, { "content-type": "application/json" });
    res.end(JSON.stringify(projects ? { data: [{ id: project }] } : { message: "test" }));
  });
  await new Promise<void>((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", resolve);
  });
  const address = server.address();
  if (!address || typeof address === "string") throw new Error("fake Langfuse has no TCP port");
  const transport: typeof fetch = (input, init) => fetch("http://127.0.0.1:" + address.port + new URL(String(input)).pathname, init);
  return { server, calls, transport };
}

it("fica inerte sem chaves, e a prévia não escreve no registro nem consulta a rede", async () => {
  await using local = await mkdtempDisposable(join(tmpdir(), "tino-prune-"));
  const { env, file, report } = fixture(local.path);
  const { server, calls, transport } = await fakeLangfuse();
  await using close = server;
  recordLangfuseTrace(file, origin, projectId, traceId(1), old);

  expect(await pruneLangfuse(["--apply", "--before", cutoff.toISOString()], { ...env, LANGFUSE_SECRET_KEY: undefined }, report, transport, now)).toBe(0);
  expect(await pruneLangfuse([], env, report, transport, now)).toBe(0);
  expect(report).toHaveBeenCalledWith(expect.stringContaining("1 pendente(s), 0 com pedido já aceito"));
  expect(await pruneLangfuse(["--apply"], env, report, transport, now)).toBe(1);
  expect(await pruneLangfuse(["--apply", "--before", now.toISOString()], env, report, transport, now)).toBe(1);
  expect(calls).toEqual([]);
  using db = new DatabaseSync(file);
  expect(readLangfuseTraces(db, origin, projectId, cutoff.getTime())[0]?.accepted_at).toBeNull();
});

it("persiste o ID antes do POST e exclui só os traces antigos do projeto e da região", async () => {
  await using local = await mkdtempDisposable(join(tmpdir(), "tino-prune-"));
  const { env, file, report } = fixture(local.path);
  const { server, calls, transport } = await fakeLangfuse();
  await using close = server;
  const recorder = createRunRecorder({ kind: "chat-turn", model: null, promptVersions: {}, now: () => new Date(old) });
  let idsBeforePost: string[] = [];
  const intercepted: typeof fetch = (url, init) => {
    if (init?.method === "POST") {
      using db = new DatabaseSync(file, { readOnly: true });
      idsBeforePost = readLangfuseTraces(db, origin, projectId, cutoff.getTime()).map(row => row.trace_id);
    }
    return transport(url, init);
  };
  await withLangfuse(env, undefined, intercepted)(recorder.finish({ outcome: "ok", errorKind: null }));
  const remoteId = JSON.parse(calls[1]!.body).resourceSpans[0].scopeSpans[0].spans[0].traceId as string;
  expect(idsBeforePost).toEqual([remoteId]);
  recordLangfuseTrace(file, origin, projectId, traceId(1), cutoff.getTime());
  recordLangfuseTrace(file, origin, projectId, traceId(2), now.getTime());
  recordLangfuseTrace(file, origin, "other-project", traceId(3), old);
  recordLangfuseTrace(file, "https://us.cloud.langfuse.com", projectId, traceId(4), old);

  const args = ["--apply", "--before", cutoff.toISOString()];
  const wrong = await fakeLangfuse("other-project");
  await using closeWrong = wrong.server;
  expect(await pruneLangfuse(args, env, report, wrong.transport, now)).toBe(1);
  expect(wrong.calls.map(call => call.method)).toEqual(["GET"]);
  expect(await pruneLangfuse(args, { ...env, LANGFUSE_PUBLIC_KEY: "rotated-test" }, report, transport, now)).toBe(0);
  expect(calls.map(call => call.method)).toEqual(["GET", "POST", "GET", "DELETE"]);
  expect(JSON.parse(calls[3]!.body)).toEqual({ traceIds: [remoteId] });
  expect(calls[3]?.authorization).toBe("Basic " + Buffer.from("rotated-test:secret-test").toString("base64"));
  using db = new DatabaseSync(file);
  expect(readLangfuseTraces(db, origin, projectId, cutoff.getTime())).toEqual([
    { trace_id: remoteId, started_at: old, accepted_at: expect.any(Number) },
  ]);
  expect(await pruneLangfuse(args, env, report, transport, now)).toBe(0);
  expect(calls).toHaveLength(4);
});

it("mantém o lote recusado pendente e, ao repetir, pula os pedidos aceitos", async () => {
  await using local = await mkdtempDisposable(join(tmpdir(), "tino-prune-"));
  const { env, file, report } = fixture(local.path);
  const { server, calls, transport } = await fakeLangfuse(projectId, [200, 429, 200]);
  await using close = server;
  recordLangfuseTrace(file, origin, projectId, traceId(0), old);
  using db = new DatabaseSync(file);
  db.prepare(`
    WITH RECURSIVE numbers(n) AS (SELECT 1 UNION ALL SELECT n + 1 FROM numbers WHERE n < 1000)
    INSERT INTO langfuse_trace(origin, project_id, trace_id, started_at)
    SELECT ?, ?, printf('%032x', n), ? FROM numbers
  `).run(origin, projectId, old);

  const args = ["--apply", "--before", cutoff.toISOString()];
  expect(await pruneLangfuse(args, env, report, transport, now)).toBe(1);
  const pending = readLangfuseTraces(db, origin, projectId, cutoff.getTime()).filter(row => row.accepted_at === null);
  expect(pending.map(row => row.trace_id)).toEqual([traceId(1000)]);
  expect(JSON.parse(calls[1]!.body).traceIds).toHaveLength(1000);
  expect(await pruneLangfuse(args, env, report, transport, now)).toBe(0);
  expect(JSON.parse(calls[4]!.body)).toEqual({ traceIds: [traceId(1000)] });
});

it("pula o envio se o registro local não puder ser gravado", async () => {
  await using local = await mkdtempDisposable(join(tmpdir(), "tino-prune-"));
  const { env, file } = fixture(local.path);
  const { server, calls, transport } = await fakeLangfuse();
  await using close = server;
  recordLangfuseTrace(file, origin, projectId, traceId(0), old);
  using db = new DatabaseSync(file);
  db.exec("CREATE TRIGGER refuse_insert BEFORE INSERT ON langfuse_trace BEGIN SELECT RAISE(ABORT, 'test'); END");
  const onRun = vi.fn();
  const recorder = createRunRecorder({ kind: "chat-turn", model: null, promptVersions: {}, now: () => new Date(old) });
  await withLangfuse(env, onRun, transport)(recorder.finish({ outcome: "ok", errorKind: null }));
  expect(onRun).toHaveBeenCalledOnce();
  expect(calls.map(call => call.method)).toEqual(["GET"]);
});
