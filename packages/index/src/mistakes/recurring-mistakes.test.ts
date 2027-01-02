import type { DatabaseSync } from "node:sqlite";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { openIndexDatabase } from "../schema/open-database.ts";
import { readRecurringMistakes } from "./recurring-mistakes.ts";

let db: DatabaseSync;
let n = 0;

const put = (mistakeId: string, label: string, courseId: string, lessonId: string, answeredAt: string) => {
  db.prepare("INSERT INTO mistakes (assessment_id, mistake_id, label, source, course_id, lesson_id, answered_at) VALUES (?, ?, ?, 'corretor', ?, ?, ?)").run(
    `a${n++}`, mistakeId, label, courseId, lessonId, answeredAt,
  );
};

beforeEach(() => {
  db = openIndexDatabase(":memory:", "vault");
  n = 0;
});

afterEach(() => db.close());

const query = { since: "2026-12-01", limit: 10, minCount: 2 };

describe("readRecurringMistakes", () => {
  it("só devolve o que se repete pelo menos minCount vezes", () => {
    put("a", "A", "c", "01", "2026-12-02T12:00:00.000Z");
    put("a", "A", "c", "01", "2026-12-03T12:00:00.000Z");
    put("b", "B", "c", "01", "2026-12-03T12:00:00.000Z");
    expect(readRecurringMistakes(db, query).map((m) => m.id)).toEqual(["a"]);
    expect(readRecurringMistakes(db, { ...query, minCount: 1 }).map((m) => m.id)).toEqual(["a", "b"]);
  });

  it("ignora ocorrências anteriores a since", () => {
    put("a", "A", "c", "01", "2026-11-30T23:00:00.000Z");
    put("a", "A", "c", "01", "2026-12-02T12:00:00.000Z");
    expect(readRecurringMistakes(db, query)).toEqual([]);
    expect(readRecurringMistakes(db, { ...query, since: "2026-11-30" })).toHaveLength(1);
  });

  it("filtra por curso", () => {
    put("a", "A", "c1", "01", "2026-12-02T12:00:00.000Z");
    put("a", "A", "c2", "01", "2026-12-03T12:00:00.000Z");
    expect(readRecurringMistakes(db, { ...query, courseId: "c1" })).toEqual([]);
    expect(readRecurringMistakes(db, query)).toHaveLength(1);
  });

  it("deixa de fora os cursos excluídos, na contagem e nas aulas", () => {
    put("a", "A", "c1", "01", "2026-12-02T12:00:00.000Z");
    put("a", "A", "c1", "01", "2026-12-03T12:00:00.000Z");
    put("a", "Arquivado", "c2", "09", "2026-12-04T12:00:00.000Z");
    expect(readRecurringMistakes(db, { ...query, excludeCourseIds: ["c2"] })).toMatchObject([{ label: "A", count: 2, lessons: [{ courseId: "c1", lessonId: "01" }] }]);
    expect(readRecurringMistakes(db, { ...query, excludeCourseIds: [] })[0]).toMatchObject({ count: 3 });
  });

  it("ordena por contagem e, no empate, pelo mais recente", () => {
    put("antigo", "Antigo", "c", "01", "2026-12-02T12:00:00.000Z");
    put("antigo", "Antigo", "c", "01", "2026-12-02T13:00:00.000Z");
    put("recente", "Recente", "c", "01", "2026-12-03T12:00:00.000Z");
    put("recente", "Recente", "c", "01", "2026-12-03T13:00:00.000Z");
    put("mais", "Mais", "c", "01", "2026-12-01T12:00:00.000Z");
    put("mais", "Mais", "c", "01", "2026-12-01T13:00:00.000Z");
    put("mais", "Mais", "c", "01", "2026-12-01T14:00:00.000Z");
    expect(readRecurringMistakes(db, query).map((m) => m.id)).toEqual(["mais", "recente", "antigo"]);
  });

  it("o rótulo mais recente vence e lastAt é a última ocorrência", () => {
    put("a", "Rótulo velho", "c", "01", "2026-12-02T12:00:00.000Z");
    put("a", "Rótulo novo", "c", "01", "2026-12-04T12:00:00.000Z");
    expect(readRecurringMistakes(db, query)[0]).toMatchObject({ label: "Rótulo novo", lastAt: "2026-12-04T12:00:00.000Z", count: 2 });
  });

  it("lista as aulas por frequência", () => {
    put("a", "A", "c", "02", "2026-12-02T12:00:00.000Z");
    put("a", "A", "c", "03", "2026-12-03T12:00:00.000Z");
    put("a", "A", "c", "03", "2026-12-04T12:00:00.000Z");
    expect(readRecurringMistakes(db, query)[0]?.lessons).toEqual([
      { courseId: "c", lessonId: "03" },
      { courseId: "c", lessonId: "02" },
    ]);
  });

  it("respeita limit", () => {
    for (const id of ["a", "b", "c"]) {
      put(id, id, "c", "01", "2026-12-02T12:00:00.000Z");
      put(id, id, "c", "01", "2026-12-03T12:00:00.000Z");
    }
    expect(readRecurringMistakes(db, { ...query, limit: 2 })).toHaveLength(2);
  });
});
