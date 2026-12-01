import type { Assessment } from "@tino/core";
import { describe, expect, it } from "vitest";
import { cardTone } from "./tone.ts";

function assessment(status: Assessment["status"], score: number | null): Assessment {
  return {
    id: "a",
    item: { target: "card", courseId: "c", lessonId: "l", cardId: "x" },
    answer: { text: "" },
    answeredAt: "2026-01-01T10:00:00.000Z",
    elapsedMs: 0,
    status,
    score,
    option: null,
    criteria: [],
    gradedBy: null,
    gradedAt: null,
  };
}

describe("cardTone", () => {
  it("separa sem avaliação, pendente e as faixas de nota", () => {
    expect(cardTone(undefined)).toBe("todo");
    expect(cardTone(assessment("pendente", null))).toBe("wait");
    expect(cardTone(assessment("corrigida", 100))).toBe("ok");
    expect(cardTone(assessment("corrigida", 80))).toBe("ok");
    expect(cardTone(assessment("corrigida", 79))).toBe("partial");
    expect(cardTone(assessment("corrigida", 50))).toBe("partial");
    expect(cardTone(assessment("corrigida", 49))).toBe("miss");
    expect(cardTone(assessment("corrigida", 0))).toBe("miss");
  });
});
