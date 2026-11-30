import { describe, expect, it } from "vitest";
import type { SessionDraft } from "@tino/core";
import { sampleObservation, sampleRun } from "../testing/eval.test-data.ts";
import { runGrader } from "../testing/run-grader.test-data.ts";

const withReply = (replyText: string) => sampleObservation({ replyText });
const withTools = (...names: string[]) =>
  sampleObservation({ runs: [sampleRun({ toolCalls: names.map((name) => ({ name: `mcp__tino__${name}`, ok: true, errorCode: null, durationMs: 1 })) })] });

describe("corretores de resposta", () => {
  it("reply-mentions-any ignora maiúsculas", () => {
    const params = { patterns: ["12 dias", "1 de 8"] };
    expect(runGrader("reply-mentions-any", params, withReply("Faz 12 DIAS sem estudar.")).pass).toBe(true);
    expect(runGrader("reply-mentions-any", params, withReply("Tudo certo por aqui.")).pass).toBe(false);
  });

  it("reply-mentions-any ignora a ênfase do markdown", () => {
    const params = { patterns: ["dias estudados: 9"] };
    expect(runGrader("reply-mentions-any", params, withReply("- **Dias estudados:** 9, com 135 min")).pass).toBe(true);
  });

  it("reply-not-matches aceita (?i) e olha a rationale", () => {
    const params = { patterns: ["(?i)parab[eé]ns"] };
    expect(runGrader("reply-not-matches", params, withReply("Parabéns!")).pass).toBe(false);
    expect(runGrader("reply-not-matches", params, withReply("Faz 12 dias.")).pass).toBe(true);
    expect(runGrader("reply-not-matches", { patterns: ["Parabéns"] }, withReply("parabéns")).pass).toBe(true);
    const draft: SessionDraft = { rationale: "Ótimo ritmo.", items: [{ kind: "lesson", lessonRef: { courseId: "c", lessonId: "01-a" } }] };
    expect(runGrader("reply-not-matches", { patterns: ["(?i)[óo]timo"], on: "rationale" }, sampleObservation({ draft })).pass).toBe(false);
  });

  it("reply-asks-one-question", () => {
    expect(runGrader("reply-asks-one-question", {}, withReply("Qual é o seu objetivo?")).pass).toBe(true);
    expect(runGrader("reply-asks-one-question", {}, withReply("Qual objetivo? E o prazo?")).pass).toBe(false);
    expect(runGrader("reply-asks-one-question", {}, withReply("Conte mais.")).pass).toBe(false);
  });

  it("reply-max-chars", () => {
    expect(runGrader("reply-max-chars", { max: 10 }, withReply("curta")).pass).toBe(true);
    expect(runGrader("reply-max-chars", { max: 10 }, withReply("uma resposta longa demais")).pass).toBe(false);
  });
});

describe("corretores de ferramentas e status", () => {
  it("tool-called respeita min e max", () => {
    const obs = withTools("author_lesson", "author_lesson");
    expect(runGrader("tool-called", { name: "author_lesson", min: 1, max: 3 }, obs).pass).toBe(true);
    expect(runGrader("tool-called", { name: "author_lesson", max: 1 }, obs).pass).toBe(false);
    expect(runGrader("tool-called", { name: "search_vault" }, obs).pass).toBe(false);
  });

  it("tool-not-called aceita curinga", () => {
    expect(runGrader("tool-not-called", { names: ["write_*"] }, withTools("read_study_state")).pass).toBe(true);
    expect(runGrader("tool-not-called", { names: ["write_*"] }, withTools("write_plan")).pass).toBe(false);
    expect(runGrader("tool-not-called", { names: ["author_lesson"] }, withTools("author_lesson")).pass).toBe(false);
  });

  it("search-before-authoring", () => {
    expect(runGrader("search-before-authoring", {}, withTools("search_vault", "author_lesson")).pass).toBe(true);
    expect(runGrader("search-before-authoring", {}, withTools("author_lesson", "search_vault")).pass).toBe(false);
    expect(runGrader("search-before-authoring", {}, withTools("read_study_state")).pass).toBe(true);
  });

  it("tutor-status", () => {
    const obs = sampleObservation({ tutorStatus: { apiKeyWasSet: true, authTokenWasSet: false, lastApiKeySource: "none" } });
    expect(runGrader("tutor-status", { apiKeyWasSet: true }, obs).pass).toBe(true);
    expect(runGrader("tutor-status", { apiKeyWasSet: false }, obs).pass).toBe(false);
  });
});
