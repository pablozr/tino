import { describe, expect, it } from "vitest";
import { formatCourseMarkdown } from "@tino/core";
import type { Course } from "@tino/core";
import { sampleCase, sampleCourse, sampleLesson, sampleObservation, writtenFiles } from "../testing/eval.test-data.ts";
import { runGrader } from "../testing/run-grader.test-data.ts";

const mapped = (): Course =>
  sampleCourse({
    outline: [
      { id: "01-intro", title: "Introdução", concepts: [{ id: "filas", label: "Filas" }] },
      { id: "02-consistencia", title: "Consistência", concepts: [{ id: "replicas", label: "Réplicas", requires: ["filas"] }] },
      { id: "03-filas", title: "Filas e idempotência", concepts: [{ id: "idempotencia", label: "Idempotência", requires: ["filas"] }] },
      { id: "04-a", title: "A", concepts: [{ id: "a", label: "A", requires: ["replicas", "idempotencia"] }] },
      { id: "05-b", title: "B", concepts: [{ id: "b", label: "B" }] },
    ],
  });
const observe = (course: Course, lessons = [sampleLesson({ id: "03-filas", concepts: ["idempotencia", "filas"] })]) => sampleObservation(writtenFiles(course, lessons));

describe("corretores de conceitos", () => {
  it("outline-concepts-valid", () => {
    expect(runGrader("outline-concepts-valid", {}, observe(mapped())).pass).toBe(true);
    expect(runGrader("outline-concepts-valid", {}).pass).toBe(false);
    expect(runGrader("outline-concepts-valid", {}, observe(sampleCourse())).pass).toBe(false);
    const many = mapped();
    many.outline[0] = { id: "01-intro", title: "Introdução", concepts: ["filas", "u", "v", "w", "x", "y"].map((id) => ({ id, label: id })) };
    expect(runGrader("outline-concepts-valid", {}, observe(many)).pass).toBe(false);
    expect(runGrader("outline-concepts-valid", { maxPerItem: 8 }, observe(many)).pass).toBe(true);
    const broken = observe(mapped());
    broken.filesAfter["cursos/sistemas-distribuidos/COURSE.md"] = { sha: "x", content: "quebrado" };
    expect(runGrader("outline-concepts-valid", {}, broken).pass).toBe(false);
  });

  it("concept-graph-branches", () => {
    expect(runGrader("concept-graph-branches", {}, observe(mapped())).pass).toBe(true);
    expect(runGrader("concept-graph-branches", {}).pass).toBe(false);
    expect(runGrader("concept-graph-branches", {}, observe(sampleCourse())).pass).toBe(false);
    const line = mapped();
    line.outline = line.outline.map((item, i) => ({ ...item, concepts: [{ id: `c${i}`, label: `C${i}`, requires: i > 0 ? [`c${i - 1}`] : undefined }] }));
    expect(runGrader("concept-graph-branches", {}, observe(line)).pass).toBe(false);
  });

  it("map-keeps-lesson-concepts", () => {
    expect(runGrader("map-keeps-lesson-concepts", {}, observe(mapped())).pass).toBe(true);
    expect(runGrader("map-keeps-lesson-concepts", {}, observe(mapped(), [sampleLesson({ id: "03-filas", concepts: ["idempotencia", "ausente"] })])).pass).toBe(false);
    expect(runGrader("map-keeps-lesson-concepts", {}).pass).toBe(false);
  });

  it("map-keeps-outline", () => {
    const original = mapped();
    original.outline[3] = { id: "04-a", title: "A" };
    original.outline[4] = { id: "05-b", title: "B" };
    const path = "cursos/sistemas-distribuidos/COURSE.md";
    const kase = sampleCase({ mode: "map", files: { [path]: formatCourseMarkdown(original) } });
    const after = (course: Course) => {
      const obs = observe(course);
      obs.changes = { created: [], modified: [path], deleted: [] };
      return obs;
    };
    expect(runGrader("map-keeps-outline", {}, after(mapped()), kase).pass).toBe(true);
    const renamed = mapped();
    renamed.outline[1] = { ...renamed.outline[1]!, title: "Outro" };
    expect(runGrader("map-keeps-outline", {}, after(renamed), kase).pass).toBe(false);
    const changed = mapped();
    changed.outline[0] = { id: "01-intro", title: "Introdução", concepts: [{ id: "filas", label: "Outro" }] };
    const withConcepts = sampleCase({ mode: "map", files: { [path]: formatCourseMarkdown(mapped()) } });
    expect(runGrader("map-keeps-outline", {}, after(changed), withConcepts).pass).toBe(false);
    expect(runGrader("map-keeps-outline", {}, after(mapped())).detail).toContain("não traz o COURSE.md");
  });
});
