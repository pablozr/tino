import { describe, expect, it } from "vitest";
import { sampleCase, sampleCourse, sampleLesson, sampleLessonDraft, sampleObservation, writtenFiles } from "../testing/eval.test-data.ts";
import { runGrader } from "../testing/run-grader.test-data.ts";
import { languageScores, matchesLanguage } from "./language.ts";

describe("detecção gratuita de idioma", () => {
  it("distingue frases em português e em inglês", () => {
    expect(matchesLanguage("Você tem 9 sessões nos últimos 14 dias. Continue pela próxima aula.", "pt")).toBe(true);
    expect(matchesLanguage("Você tem 9 sessões nos últimos 14 dias. Continue pela próxima aula.", "en")).toBe(false);
    expect(matchesLanguage("You have 9 sessions in the last 14 days. Keep going with the next lesson.", "en")).toBe(true);
    expect(matchesLanguage("You have 9 sessions in the last 14 days. Keep going with the next lesson.", "pt")).toBe(false);
  });

  it("aceita termos técnicos e títulos em outro idioma sem reprovar uma resposta clara", () => {
    expect(matchesLanguage("Study the first lesson of Sistemas distribuídos.", "en")).toBe(true);
    expect(matchesLanguage("Use the idempotency key.", "en")).toBe(true);
    expect(matchesLanguage("Oi!", "en")).toBe(false);
    expect(matchesLanguage("Sim, entendi.", "en")).toBe(false);
  });

  it("ignora código e URLs e trata texto sem pista como neutro", () => {
    expect(languageScores("`const resposta = 'não';`")).toEqual({ pt: 0, en: 0 });
    expect(matchesLanguage("```\nfunction fila() { return true; }\n```", "en")).toBe(true);
    expect(matchesLanguage("Idempotency.", "pt")).toBe(true);
  });

  it("reply-language confere a resposta e a última resposta", () => {
    const en = sampleCase({ language: "en" });
    const pt = sampleCase({ language: "pt" });
    const obs = sampleObservation({ replyText: "The first answer is in English.", lastReplyText: "A resposta final está em português." });
    expect(runGrader("reply-language", {}, obs, en).pass).toBe(true);
    expect(runGrader("reply-language", { lastTurn: true }, obs, en).pass).toBe(false);
    expect(runGrader("reply-language", { lastTurn: true }, obs, pt).pass).toBe(true);
    expect(runGrader("reply-language", {}, sampleObservation({ replyText: "" }), en).pass).toBe(false);
  });

  it("draft-rationale-language confere a justificativa da sessão", () => {
    const en = sampleCase({ suite: "session", mode: "session", turns: undefined, language: "en" });
    const draft = { rationale: "Review the due cards and start the next lesson.", items: [] };
    expect(runGrader("draft-rationale-language", {}, sampleObservation({ draft }), en).pass).toBe(true);
    expect(runGrader("draft-rationale-language", {}, sampleObservation({ draft: { ...draft, rationale: "Revise os cartões e comece a próxima aula." } }), en).pass).toBe(false);
    expect(runGrader("draft-rationale-language", {}, sampleObservation(), en).pass).toBe(false);
  });

  it("grading-feedback-language confere justificativas e rótulos do corretor", () => {
    const en = sampleCase({ language: "en" });
    const graded = (justification: string, label = "confuses reference with a copy") =>
      sampleObservation({
        mode: "grade",
        grading: {
          runId: "run-1",
          results: [{ id: "ex", status: "graded", criteria: [{ criterion: "C", verdict: "atendido", evidence: "trecho", justification }], mistake: { id: "m", label }, reasoning: null }],
        },
      });
    expect(runGrader("grading-feedback-language", {}, graded("The answer covers the criterion."), en).pass).toBe(true);
    expect(runGrader("grading-feedback-language", {}, graded("A resposta cobre o critério.", "confunde referência com cópia"), en).pass).toBe(false);
    expect(runGrader("grading-feedback-language", {}, sampleObservation(), en).pass).toBe(false);
  });

  it("course-in-language e lessons-in-language conferem o conteúdo escrito", () => {
    const en = sampleCase({ suite: "authoring", language: "en" });
    const course = sampleCourse({
      id: "backend",
      title: "Reliable backend services",
      goal: "Design services that tolerate failures and redelivery.",
      description: "A short course for working developers who want to build reliable queue consumers.",
      outline: [{ id: "01-queues", title: "Queues and delivery guarantees" }],
    });
    const lesson = sampleLesson({
      id: "01-queues",
      title: "Queues and idempotency",
      summary: "why reprocessing must not charge twice",
      objective: "Choose a safe delivery strategy for queue consumers.",
      explanation: "The queue delivers each message at least once, so a consumer can see the same message again after a failure.",
      example: "A payment service receives the same message twice and ignores the second delivery.",
      exercise: {
        kind: "decidir",
        prompt: "A payment service receives the same message twice. What do you put in the consumer?",
        options: ["Nothing, the queue delivers once", "An idempotency key for each message", "A global lock"],
        rubric: { expectedOption: 2, criteria: ["Mentions the redelivery of the message"] },
      },
    });
    const english = sampleObservation(writtenFiles(course, [lesson]));
    expect(runGrader("course-in-language", { language: "en" }, english, en).pass).toBe(true);
    expect(runGrader("lessons-in-language", { language: "en" }, english, en).pass).toBe(true);
    expect(runGrader("course-in-language", { language: "pt" }, english, en).pass).toBe(false);
    expect(runGrader("lessons-in-language", { language: "pt" }, english, en).pass).toBe(false);

    const { steps } = sampleLessonDraft();
    const portugueseSteps = sampleObservation(writtenFiles(course, [{ ...lesson, steps: steps.map((step) => ({ ...step, text: "Sem o aviso, a fila não sabe que a mensagem foi tratada, então ela entrega de novo para outro consumidor e o pedido pode ser cobrado duas vezes." })) }]));
    expect(runGrader("lessons-in-language", { language: "en" }, portugueseSteps, en).pass).toBe(false);

    const portuguese = sampleObservation(writtenFiles(sampleCourse(), [sampleLesson()]));
    expect(runGrader("course-in-language", { language: "pt" }, portuguese, en).pass).toBe(true);
    expect(runGrader("lessons-in-language", { language: "pt" }, portuguese, en).pass).toBe(true);
    expect(runGrader("course-in-language", { language: "pt" }, sampleObservation(), en).pass).toBe(false);
    expect(runGrader("lessons-in-language", { language: "pt" }, sampleObservation(), en).pass).toBe(false);
  });
});
