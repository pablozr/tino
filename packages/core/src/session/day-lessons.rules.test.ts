import { describe, expect, it } from "vitest";
import { sampleSummary } from "../course/course.test-data.ts";
import type { Progress } from "../progress/progress.types.ts";
import { lessonsForDay } from "./day-lessons.rules.ts";

const minutes: Record<string, number> = { "01-a": 10, "02-b": 10, "03-c": 20, "04-d": 5 };
const summary = sampleSummary("alfa", Object.keys(minutes));
const course = { ...summary, lessons: summary.lessons.map((lesson) => ({ ...lesson, minutes: minutes[lesson.id]! })) };
const done = (...keys: string[]): Progress => ({ version: 1, lessons: Object.fromEntries(keys.map((key) => [key, { completedAt: "2026-11-20T10:00:00.000Z" }])) });
const ids = (limit: number, progress = done()) => lessonsForDay(course, progress, limit).map((lesson) => lesson.id);

describe("lessonsForDay", () => {
  it("traz as aulas pendentes, em ordem, enquanto couberem no dia", () => {
    expect(ids(25)).toEqual(["01-a", "02-b"]);
    expect(ids(40)).toEqual(["01-a", "02-b", "03-c"]);
    expect(ids(90, done("alfa/02-b"))).toEqual(["01-a", "03-c", "04-d"]);
  });

  it("a primeira entra mesmo sem caber", () => {
    expect(ids(0)).toEqual(["01-a"]);
  });

  it("não pula a aula que não cabe para encaixar uma menor", () => {
    expect(ids(30, done("alfa/01-a"))).toEqual(["02-b", "03-c"]);
    expect(ids(25, done("alfa/01-a"))).toEqual(["02-b"]);
  });

  it("curso sem aula pendente não traz nada", () => {
    expect(ids(90, done(...Object.keys(minutes).map((id) => `alfa/${id}`)))).toEqual([]);
  });
});
