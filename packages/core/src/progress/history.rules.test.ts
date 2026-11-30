import { describe, expect, it } from "vitest";
import { sampleSummary } from "../course/course.test-data.ts";
import { buildFallbackSession } from "../session/session.rules.ts";
import type { TodaySession } from "../session/session.types.ts";
import { summarizeSession } from "./history.rules.ts";

const session = (): TodaySession =>
  buildFallbackSession({
    date: "2026-11-30",
    nextLesson: {
      ref: { courseId: "alfa", lessonId: "01-a" },
      meta: sampleSummary("alfa", ["01-a"]).lessons[0]!,
      courseTitle: "Alfa",
    },
    recall: null,
    reason: null,
  });

describe("summarizeSession", () => {
  it("conta itens e minutos, e só os itens done entram nos minutos feitos", () => {
    const base = session();
    const first = base.items[0]!;
    const s: TodaySession = {
      ...base,
      items: [
        { ...first, minutes: 10, status: "done" },
        { ...first, id: "b", minutes: 15, status: "pending" },
        { ...first, id: "c", minutes: 5, status: "skipped" },
      ],
    };
    expect(summarizeSession(s)).toEqual({
      date: "2026-11-30",
      source: "fallback",
      itemsTotal: 3,
      itemsDone: 1,
      minutesPlanned: 30,
      minutesDone: 10,
    });
  });

  it("zera tudo numa sessão sem itens", () => {
    expect(summarizeSession({ ...session(), items: [] })).toMatchObject({ itemsTotal: 0, itemsDone: 0, minutesPlanned: 0, minutesDone: 0 });
  });
});
