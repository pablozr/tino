import assert from "node:assert/strict";
import { once } from "node:events";
import { mkdir, mkdtemp, rm } from "node:fs/promises";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { basename, dirname, join, resolve } from "node:path";
import { setTimeout as pause } from "node:timers/promises";
import { DEFAULT_MODELS } from "@tino/agent";
import { healthResponseSchema, reviewAssessmentsResponseSchema, todayResponseSchema, trailResponseSchema } from "@tino/core";
import { createSqliteIndex } from "@tino/index";
import { compose } from "../src/compose.ts";
import { writeLargeVaultFixture } from "./large-vault-fixture.ts";

async function timed<T>(task: () => Promise<T>): Promise<{ ms: number; result: T }> {
  const start = performance.now();
  const result = await task();
  return { ms: performance.now() - start, result };
}

async function samples(task: () => Promise<void>) {
  await task();
  const ms: number[] = [];
  for (let i = 0; i < 9; i++) ms.push((await timed(task)).ms);
  return ms.sort((a, b) => a - b)[4]!;
}

const temp = resolve(tmpdir());
const prefix = "tino-bench-large-vault-";
const root = await mkdtemp(join(temp, prefix));

try {
  const dataDir = join(root, "vault");
  const indexFile = join(root, "index.sqlite");
  await mkdir(dataDir);
  const { vault, ref, counts } = await writeLargeVaultFixture(dataDir, new Date());

  const index = createSqliteIndex({ file: indexFile, vaultRoot: dataDir, source: vault });
  let fullMs: number;
  let incrementalMs: number;
  let searchMs: number;
  try {
    const lesson = await vault.readLesson(ref);
    assert(lesson.ok, "A aula de teste precisa existir.");
    const full = await timed(() => index.rebuild());
    assert.equal(full.result.invalid, 0);
    assert(full.result.added >= counts.lessons + counts.courses);
    fullMs = full.ms;

    await vault.writeLesson(ref.courseId, { ...lesson.value, explanation: `${lesson.value.explanation}\n\nmarcadorincremental` });
    index.markDirty();
    const incremental = await timed(() => index.sync());
    assert.equal(incremental.result.updated, 1);
    assert.equal(incremental.result.invalid, 0);
    incrementalMs = incremental.ms;
    assert((await index.search({ text: "marcadorincremental" })).length > 0);
    searchMs = await samples(async () => {
      assert.equal((await index.search({ text: "deduplicação", limit: 10 })).length, 10);
    });
  } finally {
    index.close();
  }

  const reservation = createServer().listen(0, "127.0.0.1");
  await once(reservation, "listening");
  const address = reservation.address();
  assert(address && typeof address === "object");
  const { port } = address;
  await new Promise<void>((done, reject) => reservation.close((error) => error ? reject(error) : done()));
  const serverStarted = performance.now();
  const server = compose({
    dataDir, indexFile, port, logDir: join(root, "logs"), webDist: null,
    enginePreferenceFile: join(root, "engine-preference.json"),
    languageFile: join(root, "language.json"),
    tutor: "fake", parent: "none", rebuildIndex: false, devOrigins: false, models: DEFAULT_MODELS,
  }, console.error);

  async function get(path: string): Promise<unknown> {
    const response = await fetch(`http://127.0.0.1:${port}${path}`, { signal: AbortSignal.timeout(30_000) });
    assert(response.ok, `${path} retornou ${response.status}.`);
    return response.json();
  }

  try {
    await server.start();
    const startupMs = performance.now() - serverStarted;
    while (healthResponseSchema.parse(await get("/health")).index.state !== "ready") {
      assert(performance.now() - serverStarted < 30_000, "O índice não ficou pronto.");
      await pause(20);
    }
    const startupReadyMs = performance.now() - serverStarted;
    const todayMs = await samples(async () => {
      assert.equal(todayResponseSchema.parse(await get("/api/today")).session?.items[0]?.kind, "review");
    });
    const trailMs = await samples(async () => {
      assert.equal(trailResponseSchema.parse(await get(`/api/courses/${ref.courseId}/trail`)).units.length, counts.lessons / counts.courses);
    });
    const reviewMs = await samples(async () => {
      const params = new URLSearchParams(ref);
      assert.equal(reviewAssessmentsResponseSchema.parse(await get(`/api/reviews/assessments?${params}`)).assessments.length, counts.cards / counts.lessons);
    });
    const { rss, heapUsed } = process.memoryUsage();
    console.log(JSON.stringify({
      counts, startupMs, startupReadyMs, fullMs, incrementalMs, searchMs, todayMs, trailMs, reviewMs,
      rssMiB: rss / 1024 ** 2, heapUsedMiB: heapUsed / 1024 ** 2, peakRssMiB: process.resourceUsage().maxRSS / 1024,
    }));
  } finally {
    await server.stop();
  }
} finally {
  // A única árvore removida foi criada acima, como filha direta da pasta temporária.
  if (dirname(root) === temp && basename(root).startsWith(prefix)) {
    await rm(root, { recursive: true, maxRetries: 5, retryDelay: 100 });
  }
}
