import { describe, expect, it } from "vitest";
import type { OverviewCourse } from "@tino/core";
import { arrangeStudies, relativeTime } from "./studies.ts";

function study(id: string, lastActivityAt: string | null, archived = false): OverviewCourse {
  return { id, title: id, goal: "g", lessons: [], planned: [], total: 0, done: 0, completed: [], next: null, archived, lastActivityAt };
}

const ids = (courses: OverviewCourse[]) => courses.map((course) => course.id);

describe("arrangeStudies", () => {
  it("ordena por atividade e deixa os sem atividade no fim, na ordem original", () => {
    const courses = [study("a", null), study("b", "2026-11-01T10:00:00Z"), study("c", "2026-11-03T10:00:00Z"), study("d", null)];
    expect(ids(arrangeStudies(courses, null).visible)).toEqual(["c", "b", "a", "d"]);
  });

  it("limita os visíveis e guarda o resto", () => {
    const courses = ["a", "b", "c", "d", "e"].map((id, i) => study(id, `2026-11-0${5 - i}T10:00:00Z`));
    const { visible, hidden } = arrangeStudies(courses, null, 3);
    expect(ids(visible)).toEqual(["a", "b", "c"]);
    expect(ids(hidden)).toEqual(["d", "e"]);
  });

  it("inclui o estudo aberto mesmo escondido", () => {
    const courses = ["a", "b", "c", "d"].map((id, i) => study(id, `2026-11-0${5 - i}T10:00:00Z`));
    const { visible, hidden } = arrangeStudies(courses, "d", 2);
    expect(ids(visible)).toEqual(["a", "b", "d"]);
    expect(ids(hidden)).toEqual(["c"]);
  });

  it("separa os arquivados, também por atividade", () => {
    const courses = [study("a", null), study("b", "2026-11-01T10:00:00Z", true), study("c", "2026-11-02T10:00:00Z", true)];
    const { visible, archived } = arrangeStudies(courses, null);
    expect(ids(visible)).toEqual(["a"]);
    expect(ids(archived)).toEqual(["c", "b"]);
  });
});

describe("relativeTime", () => {
  const now = new Date("2026-12-01T12:00:00Z");
  const ago = (ms: number) => new Date(now.getTime() - ms).toISOString();
  const min = 60_000;
  const hour = 60 * min;
  const day = 24 * hour;

  it.each([
    [30_000, "agora"],
    [5 * min, "5 min"],
    [3 * hour, "3 h"],
    [30 * hour, "ontem"],
    [3 * day, "3 d"],
    [15 * day, "2 sem"],
    [40 * day, "1 mês"],
    [100 * day, "3 meses"],
  ])("%d ms atrás -> %s", (elapsed, label) => {
    expect(relativeTime(ago(elapsed), now)).toBe(label);
  });
});
