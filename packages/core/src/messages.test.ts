import { describe, expect, it } from "vitest";
import { CONFIDENCE_LABEL } from "./calibration/calibration.schema.ts";
import { confidenceLabel } from "./messages.ts";
import { interruptedReply, interruptedReplyFor } from "./conversation/conversation.schema.ts";
import { sampleSummary } from "./course/course.test-data.ts";
import { buildBoard } from "./board/board.rules.ts";
import { emptyProgress, markLessonDone, streakNote } from "./progress/progress.rules.ts";
import { renderAssessmentsSection } from "./profile/profile-assessments.rules.ts";
import { buildFallbackSession, materializeDraft, pickNextLesson } from "./session/session.rules.ts";

const week = (pattern: string): boolean[] => [...pattern].map((c) => c === "x");

describe("rótulos visíveis do núcleo em inglês", () => {
  it("traduz confiança, mantendo os rótulos em português como padrão", () => {
    expect(["chute", "acho", "certeza"].map((c) => confidenceLabel(c as "chute"))).toEqual(["Chutando", "Acho que sei", "Tenho certeza"]);
    expect(["chute", "acho", "certeza"].map((c) => confidenceLabel(c as "chute", "en"))).toEqual(["Guessing", "I think I know", "I'm sure"]);
    expect(CONFIDENCE_LABEL).toEqual({ chute: "Chutando", acho: "Acho que sei", certeza: "Tenho certeza" });
  });

  it("traduz os avisos de dias sem sessão", () => {
    expect(streakNote(week("xxxxxxxxx....."), "en")).toBe("You haven't had a session for 4 days.");
    expect(streakNote(week("xx....xxxxxxxxx"), "en")).toBe("You missed 4 days in a row in the last 14 days.");
    expect(streakNote(week("xxxxxxxxx....."), "pt")).toBe("Você está há 4 dias sem sessão.");
  });

  it("monta a sessão de reserva, o subtítulo da aula e o rascunho em inglês", () => {
    const courses = [sampleSummary("alfa", ["01-a", "02-b"])];
    const progress = { version: 1 as const, lessons: { "alfa/01-a": { completedAt: "2026-11-29T10:00:00.000Z" } } };
    const nextLesson = pickNextLesson(courses, progress)!;
    const review = {
      id: "review-alfa-01-a", kind: "review" as const, title: "Revisão: Aula 01-a", minutes: 2, status: "pending" as const,
      lessonRef: { courseId: "alfa", lessonId: "01-a" }, cards: [{ id: "check", kind: "texto" as const, prompt: "q", status: "pending" as const }],
    };
    const fallback = buildFallbackSession({ date: "2026-11-30", nextLesson, reviews: [review], reason: "Aviso", language: "en" });
    expect(fallback.rationale).toBe("Session put together by the app: today's review and the next lesson from Curso alfa.");
    expect(fallback.items[0]?.title).toBe("Revisão: Aula 01-a");
    expect(fallback.items[1]?.subtitle).toBe("Lesson 02 · resumo 02-b");
    expect(fallback.notice).toBe("Aviso");
    const draft = materializeDraft({ rationale: "Because.", items: [{ kind: "lesson", lessonRef: { courseId: "alfa", lessonId: "02-b" } }] }, courses, "2026-11-30", 25, [], "en");
    expect(draft.ok && draft.value.items[0]?.subtitle).toBe("Lesson 02 · resumo 02-b");
    const empty = buildFallbackSession({ date: "2026-11-30", nextLesson: null, reviews: [], reason: null, language: "en" });
    expect(empty.rationale).toBe("Session put together by the app: no lessons written yet.");
  });

  it("traduz o título da revisão no quadro e a seção de avaliações do perfil", () => {
    const course = sampleSummary("alfa", ["01-a", "02-b"]);
    const nextLesson = pickNextLesson([course], emptyProgress())!;
    const review = {
      id: "review-alfa-01-a", kind: "review" as const, title: "Revisão: Aula 01-a", minutes: 2, status: "pending" as const,
      lessonRef: { courseId: "alfa", lessonId: "01-a" }, cards: [{ id: "check", kind: "texto" as const, prompt: "q", status: "pending" as const }],
    };
    const today = buildFallbackSession({
      date: "2026-11-30",
      nextLesson,
      reviews: [review, { ...review, id: "review-2", lessonRef: { courseId: "alfa", lessonId: "02-b" }, cards: [review.cards[0]!, { ...review.cards[0]!, id: "check-2" }] }],
      reason: null,
      language: "en",
    });
    const board = buildBoard({ courses: [course], progress: markLessonDone(emptyProgress(), { courseId: "alfa", lessonId: "01-a" }, "2026-11-28T12:00:00.000Z"), today, assessments: [], saved: [], todayDate: "2026-11-30", language: "en" });
    const titles = board.lanes[0]!.columns.week.filter((card) => card.kind === "recall").map((card) => card.title);
    expect(titles).toEqual(["Review · 1 card", "Review · 2 cards"]);
    const section = renderAssessmentsSection([
      { concept: "fila", average: 85, count: 2, retention: null, mastery: 85 },
      { concept: "locks", average: 40, count: 1, retention: null, mastery: 40 },
    ], "en");
    expect(section).toContain("## Assessments");
    expect(section).toContain("### Solid\n- fila — mastery 85 (average 85, 2 assessments)");
    expect(section).toContain("### Shaky\n- locks — mastery 40 (average 40, 1 assessment)");
    expect(section.startsWith("<!-- tino:avaliacoes:inicio -->")).toBe(true);
  });

  it("marca a resposta interrompida no idioma pedido sem mudar o tipo do erro", () => {
    expect(interruptedReplyFor()).toEqual(interruptedReply);
    expect(interruptedReplyFor("en")).toEqual({ kind: "unknown", message: "Reply interrupted." });
  });
});
