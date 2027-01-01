import { mkdir, mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import type { IndexPort, KnownManifestEntry } from "@tino/core";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createSqliteIndex } from "./create-sqlite-index.ts";
import { createFakeSource } from "./testing/fake-source.ts";
import { sampleCourse, sampleLesson, sampleSession } from "./testing/sample-data.ts";

let dir: string | undefined;
let vault: ReturnType<typeof createFakeSource>;
let manifestCalls: number;
let manifestArgs: (ReadonlyMap<string, KnownManifestEntry> | undefined)[];
let clock: Date;
let index: IndexPort;

function create(overrides: { file?: string; maxAgeMs?: number } = {}): IndexPort {
  const source = { ...vault.source, manifest: (known?: ReadonlyMap<string, KnownManifestEntry>) => (manifestCalls++, manifestArgs.push(known), vault.source.manifest()) };
  index = createSqliteIndex({ file: ":memory:", vaultRoot: "vault", source, now: () => clock, ...overrides });
  return index;
}

beforeEach(() => {
  manifestCalls = 0;
  manifestArgs = [];
  clock = new Date("2026-11-30T12:00:00.000Z");
  vault = createFakeSource();
  vault.putCourse(sampleCourse());
  vault.putLesson("sistemas", sampleLesson({ concepts: ["filas"] }));
  vault.putSession(sampleSession("2026-11-29"));
});

afterEach(async () => {
  index.close();
  if (dir !== undefined) await rm(dir, { recursive: true, force: true });
  dir = undefined;
});

/** Todas as linhas das tabelas derivadas, sem o que varia entre uma sincronização e outra. */
function dump(file: string): Record<string, string[]> {
  const db = new DatabaseSync(file, { readOnly: true });
  try {
    const names = db
      .prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'search\\_%' ESCAPE '\\' AND name <> 'meta' ORDER BY name")
      .all()
      .map((row) => String(row["name"]));
    return Object.fromEntries(
      names.map((name) => {
        const rows = db.prepare(`SELECT * FROM ${name}`).all().map((row) => {
          const { indexed_at: _indexedAt, ...rest } = row;
          return JSON.stringify(rest);
        });
        return [name, rows.sort()];
      }),
    );
  } finally {
    db.close();
  }
}

describe("createSqliteIndex", () => {
  it("fica vazio, sincroniza na primeira consulta e passa a pronto", async () => {
    create();
    expect(index.status()).toMatchObject({ state: "empty", documents: 0, error: null });
    const hits = await index.search({ text: "idempotencia", kinds: ["lesson"] });
    expect(hits).toHaveLength(1);
    expect(index.status()).toMatchObject({ state: "ready", documents: 3, lastSyncAt: "2026-11-30T12:00:00.000Z" });
  });

  it("um erro passageiro não deixa o índice degradado: tenta de novo após o intervalo", async () => {
    let fail = true;
    const manifest = () => (fail ? Promise.reject(new Error("EBUSY")) : vault.source.manifest());
    index = createSqliteIndex({ file: ":memory:", vaultRoot: "vault", source: { ...vault.source, manifest }, now: () => clock, maxAgeMs: 1000 });

    await index.sync();
    expect(index.status()).toMatchObject({ state: "degraded", error: "EBUSY" });
    fail = false;
    await expect(index.search({ text: "idempotencia", kinds: ["lesson"] })).rejects.toThrow("EBUSY");

    clock = new Date(clock.getTime() + 1001);
    expect(await index.search({ text: "idempotencia", kinds: ["lesson"] })).toHaveLength(1);
    expect(index.status()).toMatchObject({ state: "ready", error: null });

    fail = true;
    await index.sync();
    fail = false;
    await index.sync();
    expect(index.status()).toMatchObject({ state: "ready", error: null });
  });

  it("nova falha reinicia a espera e consultas simultâneas na retomada recebem o resultado", async () => {
    let fail = true;
    const manifest = () => (fail ? Promise.reject(new Error("EBUSY")) : vault.source.manifest());
    index = createSqliteIndex({ file: ":memory:", vaultRoot: "vault", source: { ...vault.source, manifest }, now: () => clock, maxAgeMs: 1000 });
    const query = () => index.search({ text: "idempotencia", kinds: ["lesson"] });

    await index.sync();
    clock = new Date(clock.getTime() + 1001);
    await expect(query()).rejects.toThrow("EBUSY");
    fail = false;
    await expect(query()).rejects.toThrow("EBUSY");
    clock = new Date(clock.getTime() + 1001);
    const results = await Promise.all([query(), query(), query()]);
    expect(results.map((r) => r.length)).toEqual([1, 1, 1]);
    expect(index.status()).toMatchObject({ state: "ready", error: null });
  });

  it("banco que não abriu é reaberto após o intervalo, mas não depois de fechado", async () => {
    dir = await mkdtemp(join(tmpdir(), "tino-index-"));
    const file = join(dir, "index.sqlite");
    // Uma pasta no lugar do arquivo impede a abertura.
    await mkdir(file);
    create({ file, maxAgeMs: 1000 });
    const query = () => index.search({ text: "idempotencia", kinds: ["lesson"] });
    expect(index.status()).toMatchObject({ state: "degraded" });

    clock = new Date(clock.getTime() + 1001);
    await expect(query()).rejects.toThrow("degraded");
    await rm(file, { recursive: true });
    await expect(query()).rejects.toThrow("degraded");

    clock = new Date(clock.getTime() + 1001);
    const results = await Promise.all([query(), query()]);
    expect(results.map((r) => r.length)).toEqual([1, 1]);
    expect(index.status()).toMatchObject({ state: "ready", error: null });

    index.close();
    clock = new Date(clock.getTime() + 1001);
    await expect(query()).rejects.toThrow("fechado");
  });

  it("índice fechado continua degradado, mesmo com uma sincronização em andamento", async () => {
    let release = () => {};
    const gate = new Promise<void>((done) => (release = done));
    const manifest = () => gate.then(() => vault.source.manifest());
    index = createSqliteIndex({ file: ":memory:", vaultRoot: "vault", source: { ...vault.source, manifest }, now: () => clock, maxAgeMs: 1000 });

    const running = index.sync();
    index.close();
    release();
    await running;
    clock = new Date(clock.getTime() + 1001);
    await index.sync();
    expect(index.status()).toMatchObject({ state: "degraded", error: expect.any(String) });
  });

  it("a reconstrução dá o mesmo conteúdo que a sincronização incremental", async () => {
    dir = await mkdtemp(join(tmpdir(), "tino-index-"));
    const file = join(dir, "index.sqlite");
    create({ file });
    await index.sync();
    vault.putLesson("sistemas", sampleLesson({ id: "04-outbox", title: "Outbox", concepts: ["outbox", "filas"], prerequisites: ["03-filas"] }));
    await index.sync();
    vault.putLesson("sistemas", sampleLesson({ title: "Filas, revisado" }));
    vault.putToday(sampleSession("2026-11-30"));
    vault.putProgress({ version: 1, lessons: { "sistemas/03-filas": { completedAt: "2026-11-30T10:00:00-03:00" } } });
    await index.sync();
    vault.remove("sessoes/2026-11-29.json");
    vault.putRaw("cursos/sistemas/04-outbox.md", "quebrada");
    await index.sync();
    vault.putCourse(sampleCourse({ title: "Sistemas, 2ª edição" }));
    await index.sync();

    const incremental = dump(file);
    await index.rebuild();
    expect(dump(file)).toEqual(incremental);
    expect(incremental["lessons"]).toHaveLength(1);
    expect(incremental["sessions"]).toHaveLength(1);
  });

  it("o primeiro sync hasheia tudo e os seguintes passam os carimbos indexados", async () => {
    create();
    await index.sync();
    await index.sync();
    expect(manifestArgs[0]).toBeUndefined();
    const known = manifestArgs[1]!;
    expect([...known.keys()].sort()).toEqual(["cursos/sistemas/03-filas.md", "cursos/sistemas/COURSE.md", "sessoes/2026-11-29.json"]);
    expect(known.get("sessoes/2026-11-29.json")).toMatchObject({ mtimeMs: 0, hashedAtMs: clock.getTime() });
  });

  it("um arquivo indexado logo após ser gravado ganha carimbo novo na passada seguinte", async () => {
    // Os arquivos falsos têm mtime 0: com o relógio em 1 s, foram indexados dentro da janela de assentamento.
    clock = new Date(1000);
    create();
    await index.sync();
    clock = new Date("2026-12-01T08:00:00.000Z");
    await index.sync();
    await index.sync();
    expect(manifestArgs[1]!.get("sessoes/2026-11-29.json")).toMatchObject({ hashedAtMs: 1000 });
    expect(manifestArgs[2]!.get("sessoes/2026-11-29.json")).toMatchObject({ hashedAtMs: clock.getTime() });
  });

  it("um carimbo já assentado não é regravado", async () => {
    create();
    await index.sync();
    const first = clock.getTime();
    clock = new Date("2026-12-01T08:00:00.000Z");
    await index.sync();
    await index.sync();
    expect(manifestArgs[2]!.get("sessoes/2026-11-29.json")).toMatchObject({ hashedAtMs: first });
  });

  it("depois do primeiro sync, um arquivo de tamanho diferente é reindexado", async () => {
    create();
    await index.sync();
    vault.putLesson("sistemas", sampleLesson({ title: "Filas, revisado e maior" }));
    const report = await index.sync();
    expect(report).toMatchObject({ added: 0, updated: 1 });
    expect(await index.search({ text: "revisado" })).toHaveLength(1);
  });

  it("markDirty faz a próxima consulta enxergar a mudança", async () => {
    create();
    await index.search({ text: "filas" });
    vault.putLesson("sistemas", sampleLesson({ id: "05-sagas", title: "Sagas coreografadas" }));
    expect(await index.search({ text: "coreografadas" })).toHaveLength(0);
    index.markDirty();
    expect(await index.search({ text: "coreografadas" })).toHaveLength(1);
  });

  it("maxAgeMs vencido força a sincronização", async () => {
    create({ maxAgeMs: 60_000 });
    await index.search({ text: "filas" });
    const calls = manifestCalls;
    clock = new Date(clock.getTime() + 30_000);
    await index.search({ text: "filas" });
    expect(manifestCalls).toBe(calls);
    clock = new Date(clock.getTime() + 31_000);
    await index.search({ text: "filas" });
    expect(manifestCalls).toBe(calls + 1);
  });

  it("uma chamada durante a sincronização faz rodar de novo", async () => {
    create();
    const first = index.sync();
    vault.putLesson("sistemas", sampleLesson({ id: "05-sagas", title: "Sagas" }));
    const second = index.sync();
    await Promise.all([first, second]);
    expect(manifestCalls).toBe(2);
    expect(index.status().documents).toBe(4);
  });

  it("recusa consulta inválida", async () => {
    create();
    await expect(index.search({ text: "   " })).rejects.toThrow();
  });

  it("fica degradado com o arquivo impossível, e o histórico ainda responde", async () => {
    vault.putToday(sampleSession("2026-11-30"));
    dir = await mkdtemp(join(tmpdir(), "tino-index-"));
    create({ file: dir });
    expect(index.status()).toMatchObject({ state: "degraded", documents: 0 });
    expect(index.status().error).toEqual(expect.any(String));

    const { sessions } = await index.history({ since: "2026-11-30" });
    expect(sessions.map((s) => s.date)).toEqual(["2026-11-30"]);
    expect((await index.history({ since: null })).sessions.map((s) => s.date)).toEqual(["2026-11-29", "2026-11-30"]);
    await expect(index.search({ text: "filas" })).rejects.toThrow("index degraded");
  });

  it("fica degradado e devolve conceitos e erros vazios", async () => {
    dir = await mkdtemp(join(tmpdir(), "tino-index-"));
    create({ file: dir });
    expect(await index.conceptPrerequisites(["a"])).toEqual([]);
    expect(await index.recurringMistakes({ since: "2026-11-01", limit: 5, minCount: 1 })).toEqual([]);
  });

  it("fica degradado quando a reconciliação lança erro", async () => {
    const logs: string[] = [];
    const broken = { ...vault.source, manifest: () => Promise.reject(new Error("vault fora do ar")) };
    index = createSqliteIndex({ file: ":memory:", vaultRoot: "vault", source: broken, now: () => clock, log: (message) => logs.push(message) });
    await index.sync();
    expect(index.status()).toMatchObject({ state: "degraded", error: "vault fora do ar" });
    expect(logs).toEqual(["índice degradado: vault fora do ar"]);
  });
});
