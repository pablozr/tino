import { describe, expect, it } from "vitest";
import type { OverviewCourse } from "@tino/core";
import { arrangeStudies, plural, relativeTime, spokenRelativeTime } from "./studies.ts";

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
  const now = new Date(2026, 11, 1, 12);
  const ago = (ms: number) => new Date(now.getTime() - ms).toISOString();
  const min = 60_000;
  const hour = 60 * min;
  const day = 24 * hour;

  it.each([
    [30_000, "agora"],
    [5 * min, "há 5 min"],
    [3 * hour, "há 3 h"],
    [30 * hour, "ontem"],
    [3 * day, "há 3 d"],
    [15 * day, "há 2 sem"],
    [40 * day, "há 1 mês"],
    [100 * day, "há 3 meses"],
  ])("%d ms atrás -> %s", (elapsed, label) => {
    expect(relativeTime(ago(elapsed), now, "pt")).toBe(label);
  });

  it.each([
    [30_000, "agora"],
    [1 * min, "há 1 minuto"],
    [5 * min, "há 5 minutos"],
    [1 * hour, "há 1 hora"],
    [3 * hour, "há 3 horas"],
    [30 * hour, "ontem"],
    [3 * day, "há 3 dias"],
    [7 * day, "há 1 semana"],
    [15 * day, "há 2 semanas"],
    [40 * day, "há 1 mês"],
    [100 * day, "há 3 meses"],
  ])("por extenso: %d ms atrás -> %s", (elapsed, label) => {
    expect(spokenRelativeTime(ago(elapsed), now, "pt")).toBe(label);
  });

  it.each([
    ["ontem às 23h, visto às 8h", new Date(2026, 10, 30, 23), new Date(2026, 11, 1, 8), "ontem"],
    ["hoje cedo, visto à noite", new Date(2026, 11, 1, 0, 5), new Date(2026, 11, 1, 23), "há 22 h"],
    ["anteontem à noite, visto de manhã", new Date(2026, 10, 29, 23), new Date(2026, 11, 1, 8), "há 2 d"],
    ["minutos antes da meia-noite", new Date(2026, 10, 30, 23, 50), new Date(2026, 11, 1, 0, 10), "há 20 min"],
  ])("conta dias de calendário: %s", (_case, at, seen, label) => {
    expect(relativeTime(at.toISOString(), seen, "pt")).toBe(label);
  });

  it.each([
    [30_000, "just now", "just now"],
    [1 * min, "1 min ago", "1 minute ago"],
    [3 * hour, "3 h ago", "3 hours ago"],
    [30 * hour, "yesterday", "yesterday"],
    [3 * day, "3 d ago", "3 days ago"],
    [7 * day, "1 wk ago", "1 week ago"],
    [40 * day, "1 mo ago", "1 month ago"],
    [100 * day, "3 mo ago", "3 months ago"],
  ])("em inglês: %d ms atrás -> %s, %s", (elapsed, short, spoken) => {
    expect(relativeTime(ago(elapsed), now, "en")).toBe(short);
    expect(spokenRelativeTime(ago(elapsed), now, "en")).toBe(spoken);
  });
});

describe("plural", () => {
  it("concorda com a quantidade", () => {
    expect(plural(1, "pendente", "pendentes")).toBe("1 pendente");
    expect(plural(2, "pendente", "pendentes")).toBe("2 pendentes");
  });
});
