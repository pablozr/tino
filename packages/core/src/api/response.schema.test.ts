import { describe, expect, it } from "vitest";
import { sampleSummary } from "../course/course.test-data.ts";
import { toPublicLesson } from "../lesson/lesson.rules.ts";
import { sampleLesson } from "../lesson/lesson.test-data.ts";
import { chatStreamEventSchema, lessonResponseSchema, overviewResponseSchema, serverEventSchema, todayResponseSchema } from "./response.schema.ts";

const tutor = { apiKeyWasSet: false, authTokenWasSet: false, lastApiKeySource: null };

describe("esquemas de resposta da API", () => {
  it("aceita o resumo de curso com done e next, e recusa sem eles", () => {
    const course = { ...sampleSummary("sd", ["01-intro", "02-filas"]), done: 1, next: { id: "02-filas", title: "Filas" } };
    const body = { profileExists: true, courses: [course], todayRemaining: 2, boardPending: 1, issues: [], tutor };
    expect(overviewResponseSchema.parse(body).courses[0]?.next?.id).toBe("02-filas");
    expect(overviewResponseSchema.safeParse({ ...body, courses: [sampleSummary("sd", ["01-intro"])] }).success).toBe(false);
  });

  it("aceita a sessão do dia nula e recusa andamento incompleto", () => {
    const andamento = { plan: null, course: null, last14: [true, false], sessions14: 1, streakNote: null };
    expect(todayResponseSchema.parse({ session: null, needsInterview: true, andamento }).needsInterview).toBe(true);
    expect(todayResponseSchema.safeParse({ session: null, needsInterview: true, andamento: { plan: null } }).success).toBe(false);
  });

  it("a aula pública não carrega a régua", () => {
    const lesson = toPublicLesson(sampleLesson());
    const body = { courseId: "sd", courseTitle: "Sistemas", lesson, fileName: "03-filas.md", filePath: "C:/x/03-filas.md", completedAt: null };
    expect(lessonResponseSchema.parse(body).lesson.exercise).not.toHaveProperty("rubric");
  });

  it("valida os eventos do chat e do SSE", () => {
    expect(chatStreamEventSchema.parse({ type: "status", text: "escrevendo" }).type).toBe("status");
    expect(chatStreamEventSchema.safeParse({ type: "text" }).success).toBe(false);
    expect(serverEventSchema.parse({ type: "change", topics: ["today"] }).type).toBe("change");
    expect(serverEventSchema.safeParse({ type: "change", topics: ["nada"] }).success).toBe(false);
  });
});
