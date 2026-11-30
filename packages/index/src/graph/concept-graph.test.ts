import type { DatabaseSync } from "node:sqlite";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { openIndexDatabase } from "../schema/open-database.ts";
import { reconcile } from "../sync/reconcile.ts";
import { createFakeSource } from "../testing/fake-source.ts";
import { sampleCourse, sampleLesson } from "../testing/sample-data.ts";
import { readConceptGraph } from "./concept-graph.ts";

let db: DatabaseSync;
let vault: ReturnType<typeof createFakeSource>;

beforeEach(async () => {
  db = openIndexDatabase(":memory:", "vault");
  vault = createFakeSource();
  vault.putCourse(sampleCourse());
  vault.putLesson("sistemas", sampleLesson({ id: "01-base", concepts: ["c01"] }));
  vault.putLesson("sistemas", sampleLesson({ id: "02-uso", concepts: ["c02"], prerequisites: ["01-base"] }));
  vault.putCourse(sampleCourse({ id: "outro", outline: [] }));
  vault.putLesson("outro", sampleLesson({ id: "01-solta", concepts: ["x01"] }));
  await reconcile(db, vault.source, new Date());
});

afterEach(() => db.close());

describe("readConceptGraph", () => {
  it("a aula 02 com pré-requisito 01 gera a aresta c02 -> c01", () => {
    const graph = readConceptGraph(db);
    expect(graph.edges).toEqual([{ from: "c02", to: "c01", source: "lesson-prerequisite" }]);
    expect(graph.concepts.map((c) => c.id)).toEqual(["c01", "c02", "x01"]);
    expect(graph.concepts[1]).toEqual({ id: "c02", lessons: [{ courseId: "sistemas", lessonId: "02-uso" }] });
  });

  it("restringe a um curso", () => {
    expect(readConceptGraph(db, "outro")).toEqual({ concepts: [{ id: "x01", lessons: [{ courseId: "outro", lessonId: "01-solta" }] }], edges: [] });
  });

  it("some a aresta e o conceito órfão quando a aula é removida", async () => {
    vault.remove("cursos/sistemas/01-base.md");
    await reconcile(db, vault.source, new Date());
    const graph = readConceptGraph(db);
    expect(graph.edges).toEqual([]);
    expect(graph.concepts.map((c) => c.id)).toEqual(["c02", "x01"]);
  });
});
