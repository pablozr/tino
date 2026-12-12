import type { DatabaseSync } from "node:sqlite";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { openIndexDatabase } from "../schema/open-database.ts";
import { reconcile } from "../sync/reconcile.ts";
import { createFakeSource } from "../testing/fake-source.ts";
import { sampleCourse, sampleDiscovery, sampleLesson } from "../testing/sample-data.ts";
import { searchDocuments } from "./search.ts";

let db: DatabaseSync;

beforeEach(async () => {
  db = openIndexDatabase(":memory:", "vault");
  const vault = createFakeSource();
  vault.putCourse(sampleCourse());
  vault.putLesson("sistemas", sampleLesson());
  vault.putLesson("sistemas", sampleLesson({ id: "04-outbox", title: "Padrão outbox", summary: "gravar evento e dado juntos", explanation: "Texto sobre mensagens.\n", example: "Exemplo." }));
  vault.putLesson("sistemas", sampleLesson({ id: "05-sagas", title: "Sagas", summary: "coordenar passos", explanation: "Uma saga pode usar outbox para publicar eventos.\n", example: "Exemplo." }));
  vault.putDiscovery("descobertas/2026-11-30-avaliacao-de-agentes.md", sampleDiscovery());
  vault.putCourse(sampleCourse({ id: "banco", title: "Bancos de dados", goal: "Modelar dados.", outline: [], description: "Sobre índices." }));
  vault.putLesson("banco", sampleLesson({ id: "01-indices", title: "Índices", summary: "acelerar leituras", explanation: "Idempotência também vale aqui.\n" }));
  await reconcile(db, vault.source, new Date());
});

afterEach(() => db.close());

describe("searchDocuments", () => {
  it("acha sem acento", () => {
    const hits = searchDocuments(db, { text: "idempotencia", courseId: "sistemas" });
    expect(hits[0]).toMatchObject({ kind: "lesson", courseId: "sistemas", lessonId: "03-filas", title: "Filas e idempotência" });
  });

  it("marca o trecho achado no corpo", () => {
    expect(searchDocuments(db, { text: "reprocessar" })[0]?.snippet).toContain("«reprocessar»");
  });

  it("o título pesa mais que o corpo", () => {
    const hits = searchDocuments(db, { text: "outbox", kinds: ["lesson"] });
    expect(hits.map((hit) => hit.lessonId)).toEqual(["04-outbox", "05-sagas"]);
    expect(hits[0]!.score).toBeGreaterThan(hits[1]!.score);
  });

  it("texto com aspas e parênteses não lança erro", () => {
    expect(searchDocuments(db, { text: '"filas (' }).length).toBeGreaterThan(0);
    expect(searchDocuments(db, { text: "()" })).toEqual([]);
  });

  it("filtra por curso e por tipo", () => {
    const hits = searchDocuments(db, { text: "idempotencia" });
    expect(new Set(hits.map((hit) => hit.courseId))).toEqual(new Set(["sistemas", "banco"]));
    expect(searchDocuments(db, { text: "idempotencia", courseId: "banco" }).map((hit) => hit.lessonId)).toEqual(["01-indices"]);
    expect(searchDocuments(db, { text: "distribuidos", kinds: ["course"] })[0]).toMatchObject({ kind: "course", lessonId: null });
  });

  it("acha a descoberta pelo texto do brief", () => {
    const hits = searchDocuments(db, { text: "medir", kinds: ["discovery"] });
    expect(hits).toHaveLength(1);
    expect(hits[0]).toMatchObject({ kind: "discovery", path: "descobertas/2026-11-30-avaliacao-de-agentes.md", courseId: null, lessonId: null, title: "Avaliação de agentes" });
  });

  it("continua uma busca com os mesmos filtros sem repetir resultados", () => {
    const query = { text: "outbox", courseId: "sistemas", kinds: ["lesson" as const] };
    const first = searchDocuments(db, { ...query, limit: 1 });
    const next = searchDocuments(db, { ...query, limit: 1, offset: 1 });
    expect(first.map((hit) => hit.lessonId)).toEqual(["04-outbox"]);
    expect(next.map((hit) => hit.lessonId)).toEqual(["05-sagas"]);
    expect(searchDocuments(db, { ...query, offset: 2 })).toEqual([]);
  });

  it("recusa consulta inválida", () => {
    expect(() => searchDocuments(db, { text: "  " })).toThrow();
  });
});
