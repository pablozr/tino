import { describe, expect, it } from "vitest";
import { sampleSummary } from "../course/course.test-data.ts";
import { toPublicLesson } from "../lesson/lesson.rules.ts";
import { sampleLesson } from "../lesson/lesson.test-data.ts";
import { answerCardRequestSchema } from "./api.schema.ts";
import { chatStreamEventSchema, lessonResponseSchema, overviewResponseSchema, serverEventSchema, todayResponseSchema } from "./response.schema.ts";

const tutor = { apiKeyWasSet: false, authTokenWasSet: false, lastApiKeySource: null };

describe("esquemas de resposta da API", () => {
  it("aceita o resumo de curso com done, completed, next, archived e lastActivityAt, e recusa sem eles", () => {
    const course = { ...sampleSummary("sd", ["01-intro", "02-filas"]), done: 1, completed: ["01-intro"], next: { id: "02-filas", title: "Filas" }, archived: false, lastActivityAt: "2026-11-30T12:00:00.000Z" };
    const body = { profileExists: true, courses: [course], todayRemaining: 2, boardPending: 1, issues: [], tutor };
    expect(overviewResponseSchema.parse(body).courses[0]?.next?.id).toBe("02-filas");
    expect(overviewResponseSchema.safeParse({ ...body, courses: [sampleSummary("sd", ["01-intro"])] }).success).toBe(false);
  });

  it("aceita a sessão do dia nula e recusa andamento incompleto", () => {
    const andamento = { plan: null, course: null, last14: [true, false], sessions14: 1, streakNote: null, trail: null };
    expect(todayResponseSchema.parse({ session: null, needsInterview: true, andamento }).needsInterview).toBe(true);
    expect(todayResponseSchema.safeParse({ session: null, needsInterview: true, andamento: { plan: null } }).success).toBe(false);
  });

  it("a aula pública não carrega a régua", () => {
    const lesson = toPublicLesson(sampleLesson());
    const body = { courseId: "sd", courseTitle: "Sistemas", lesson, fileName: "03-filas.md", filePath: "C:/x/03-filas.md", completedAt: null, exerciseResult: null };
    expect(lessonResponseSchema.parse(body).lesson.exercise).not.toHaveProperty("rubric");
  });

  it("valida os eventos do chat e do SSE", () => {
    expect(chatStreamEventSchema.parse({ type: "status", text: "escrevendo" }).type).toBe("status");
    expect(chatStreamEventSchema.safeParse({ type: "text" }).success).toBe(false);
    expect(serverEventSchema.parse({ type: "change", topics: ["today"] }).type).toBe("change");
    expect(serverEventSchema.safeParse({ type: "change", topics: ["nada"] }).success).toBe(false);
  });

  it("a resposta de um cartão pede a aula, o cartão, o tempo e a certeza, e o texto começa vazio", () => {
    const body = { courseId: "sd", lessonId: "01-intro", cardId: "check", elapsedMs: 1500, confidence: "acho" };
    expect(answerCardRequestSchema.parse(body)).toMatchObject({ text: "", cardId: "check" });
    expect(answerCardRequestSchema.safeParse({ ...body, cardId: "" }).success).toBe(false);
    expect(answerCardRequestSchema.safeParse({ courseId: "sd", lessonId: "01-intro", elapsedMs: 1 }).success).toBe(false);
  });
});
