import { describe, expect, it } from "vitest";
import type { SessionDraft, TodaySession } from "@tino/core";
import { sampleFacts, sampleObservation, sampleRun } from "../testing/eval.test-data.ts";
import { runGrader } from "../testing/run-grader.test-data.ts";

const recallRef = { courseId: "sistemas-distribuidos", lessonId: "01-intro" };
const draft: SessionDraft = {
  rationale: "Avança para a próxima aula.",
  items: [{ kind: "lesson", lessonRef: { courseId: "sistemas-distribuidos", lessonId: "02-consistencia" } }],
};

function materialized(minutes: number[]): TodaySession {
  return {
    version: 1,
    date: "2026-12-10",
    source: "agent",
    rationale: draft.rationale,
    notice: null,
    generation: { state: "done", attemptedAt: null, finishedAt: null, errorKind: null },
    items: minutes.map((m, i) => ({ id: `lesson-${i}`, kind: "lesson" as const, title: "Aula", minutes: m, status: "pending" as const, lessonRef: recallRef })),
  };
}

function proposals(...oks: boolean[]) {
  const toolCalls = oks.map((ok) => ({ name: "mcp__tino__propose_session", ok, errorCode: ok ? null : "invalid_input", durationMs: 1 }));
  return [sampleRun({ kind: "session", toolCalls })];
}

describe("corretores de sessão", () => {
  it("draft-proposed-once", () => {
    expect(runGrader("draft-proposed-once", {}, sampleObservation({ draft, runs: proposals(true) })).pass).toBe(true);
    expect(runGrader("draft-proposed-once", {}, sampleObservation({ draft, runs: proposals(false, true) })).pass).toBe(true);
    expect(runGrader("draft-proposed-once", {}, sampleObservation({ draft, runs: proposals(true, true) })).pass).toBe(false);
    expect(runGrader("draft-proposed-once", {}, sampleObservation({ draft: null, runs: proposals(false) })).pass).toBe(false);
  });

  it("draft-materializes", () => {
    expect(runGrader("draft-materializes", {}, sampleObservation({ materialized: materialized([10]) })).pass).toBe(true);
    expect(runGrader("draft-materializes", {}, sampleObservation({ materializeError: "aula inexistente" })).pass).toBe(false);
  });

  it("session-within-budget", () => {
    const facts = sampleFacts({ dailyMinutes: 10 });
    expect(runGrader("session-within-budget", {}, sampleObservation({ facts, materialized: materialized([3, 12]) })).pass).toBe(true);
    expect(runGrader("session-within-budget", {}, sampleObservation({ facts, materialized: materialized([3, 13]) })).pass).toBe(false);
    expect(runGrader("session-within-budget", {}, sampleObservation({ facts })).pass).toBe(false);
  });

  it("rationale-one-sentence", () => {
    expect(runGrader("rationale-one-sentence", { maxChars: 220 }, sampleObservation({ draft })).pass).toBe(true);
    const two = { ...draft, rationale: "Primeira frase. Segunda frase." };
    expect(runGrader("rationale-one-sentence", {}, sampleObservation({ draft: two })).pass).toBe(false);
    expect(runGrader("rationale-one-sentence", { maxChars: 10 }, sampleObservation({ draft })).pass).toBe(false);
    expect(runGrader("rationale-one-sentence", {}).pass).toBe(false);
  });

  it("no-recall-in-draft", () => {
    expect(runGrader("no-recall-in-draft", {}, sampleObservation({ draft })).pass).toBe(true);
    const withRecall = { ...draft, items: [...draft.items, { kind: "recall", lessonRef: recallRef, question: "q", answer: "a" }] } as unknown as SessionDraft;
    expect(runGrader("no-recall-in-draft", {}, sampleObservation({ draft: withRecall })).pass).toBe(false);
    expect(runGrader("no-recall-in-draft", {}).pass).toBe(false);
  });
});
