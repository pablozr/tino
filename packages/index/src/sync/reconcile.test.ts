import type { DatabaseSync } from "node:sqlite";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { openIndexDatabase } from "../schema/open-database.ts";
import { createFakeSource } from "../testing/fake-source.ts";
import { sampleCourse, sampleDiscovery, sampleLesson, sampleSession } from "../testing/sample-data.ts";
import { reconcile } from "./reconcile.ts";

let db: DatabaseSync;
let vault: ReturnType<typeof createFakeSource>;
const now = new Date("2026-11-30T12:00:00.000Z");

beforeEach(() => {
  db = openIndexDatabase(":memory:", "vault");
  vault = createFakeSource();
  vault.putCourse(sampleCourse());
  vault.putLesson("sistemas", sampleLesson());
});

afterEach(() => db.close());

const sync = () => reconcile(db, vault.source, now);
const count = (sql: string) => Object.values(db.prepare(sql).get() ?? {})[0];

describe("reconcile", () => {
  it("indexa tudo na primeira vez e não muda nada na segunda", async () => {
    const first = await sync();
    expect(first).toMatchObject({ scanned: 2, added: 2, updated: 0, removed: 0, invalid: 0 });
    expect(count("SELECT count(*) FROM lessons")).toBe(1);
    expect(count("SELECT count(*) FROM outline_items")).toBe(2);

    const second = await sync();
    expect(second).toMatchObject({ scanned: 2, added: 0, updated: 0, removed: 0 });
  });

  it("editar uma aula reindexa só ela", async () => {
    await sync();
    vault.putLesson("sistemas", sampleLesson({ title: "Filas, de novo" }));
    const report = await sync();
    expect(report).toMatchObject({ added: 0, updated: 1, removed: 0 });
    expect(count("SELECT title FROM lessons")).toBe("Filas, de novo");
    expect(count("SELECT count(*) FROM search WHERE kind = 'lesson'")).toBe(1);
  });

  it("apagar o curso apaga aulas, outline e busca", async () => {
    await sync();
    vault.remove("cursos/sistemas/COURSE.md");
    vault.remove("cursos/sistemas/03-filas.md");
    const report = await sync();
    expect(report.removed).toBe(2);
    for (const table of ["documents", "courses", "outline_items", "lessons", "search"]) {
      expect(count(`SELECT count(*) FROM ${table}`)).toBe(0);
    }
  });

  it("aula inválida fica com valid = 0 e some da busca", async () => {
    await sync();
    vault.putRaw("cursos/sistemas/03-filas.md", "isto não é uma aula");
    const report = await sync();
    expect(report.invalid).toBe(1);
    expect(db.prepare("SELECT valid, issue FROM documents WHERE kind = 'lesson'").get()).toMatchObject({ valid: 0 });
    expect(count("SELECT count(*) FROM lessons")).toBe(0);
    expect(count("SELECT count(*) FROM search WHERE kind = 'lesson'")).toBe(0);
  });

  it("arquivar hoje para sessoes/ mantém a sessão", async () => {
    vault.putToday(sampleSession("2026-11-30"));
    await sync();
    expect(db.prepare("SELECT path, items_done FROM sessions").get()).toMatchObject({ path: "hoje.json", items_done: 1 });

    vault.remove("hoje.json");
    vault.putSession(sampleSession("2026-11-30"));
    await sync();
    expect(db.prepare("SELECT path, items_done FROM sessions").get()).toMatchObject({ path: "sessoes/2026-11-30.json", items_done: 1 });
    expect(count("SELECT count(*) FROM session_items")).toBe(1);
  });

  it("hoje.json prevalece sobre sessoes/ da mesma data", async () => {
    vault.putSession(sampleSession("2026-11-30", { source: "agent" }));
    vault.putToday(sampleSession("2026-11-30", { source: "fallback" }));
    await sync();
    expect(db.prepare("SELECT path, source FROM sessions").get()).toMatchObject({ path: "hoje.json", source: "fallback" });
  });

  it("indexa a descoberta pelo tópico e pelo texto", async () => {
    vault.putDiscovery("descobertas/2026-11-30-avaliacao-de-agentes.md", sampleDiscovery());
    await sync();
    expect(count("SELECT count(*) FROM documents WHERE kind = 'discovery' AND valid = 1")).toBe(1);
    expect(count("SELECT title FROM search WHERE kind = 'discovery'")).toBe("Avaliação de agentes");
  });

  it("a busca não guarda rubrica nem resposta da checagem", async () => {
    await sync();
    expect(count("SELECT count(*) FROM search WHERE search MATCH 'SEGREDO'")).toBe(0);
  });

  it("reescreve as conclusões quando o progresso muda", async () => {
    vault.putProgress({ version: 1, lessons: { "sistemas/03-filas": { completedAt: "2026-11-30T10:00:00-03:00" } } });
    await sync();
    expect(db.prepare("SELECT course_id, lesson_id FROM completions").all()).toEqual([{ course_id: "sistemas", lesson_id: "03-filas" }]);
  });
});
