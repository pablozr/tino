import { courseSchema, issuesFromZod, lessonSchema, toLocalDate } from "@tino/core";
import type { Course, Issue, Lesson, Result } from "@tino/core";
import type { ToolContext } from "../../tools/tool-context.ts";
import type { ToolErrorCode } from "../../tools/tool-result.ts";
import type { courseDraftSchema, lessonDraftSchema } from "./author-schemas.ts";
import type { z } from "zod";

/** Checagens baratas antes de gastar uma chamada do modelo mais caro: o curso existe e a aula ainda não. */
export async function loadLessonTarget(ctx: ToolContext, courseId: string, lessonId: string): Promise<Result<{ writtenIds: string[] }, { code: ToolErrorCode; issues: Issue[] }>> {
  const course = await ctx.vault.readCourse(courseId);
  if (!course.ok) return { ok: false, error: { code: "not_found", issues: [{ path: "courseId", message: course.error.message }] } };
  // Arquivo recusado pelo cofre também não aceita escrita: lança aqui, antes de pagar o rascunho.
  ctx.vault.lessonFilePath({ courseId, lessonId });
  const existing = await ctx.vault.readLesson({ courseId, lessonId });
  if (existing.ok) return { ok: false, error: { code: "conflict", issues: [{ path: "lessonId", message: `A aula ${lessonId} já existe em cursos/${courseId}. Escolha outro id.` }] } };
  const listed = await ctx.vault.listCourses();
  return { ok: true, value: { writtenIds: listed.courses.find((c) => c.id === courseId)?.lessons.map((l) => l.id) ?? [] } };
}

export async function ensureCourseIsNew(ctx: ToolContext, courseId: string): Promise<Result<null, { code: ToolErrorCode; issues: Issue[] }>> {
  const existing = await ctx.vault.readCourse(courseId);
  if (existing.ok) return { ok: false, error: { code: "conflict", issues: [{ path: "courseId", message: `O curso ${courseId} já existe. Escolha outro id.` }] } };
  // Um COURSE.md que existe e não dá para ler também ocupa o id: avisa aqui, antes de pagar o rascunho.
  const unreadable = (await ctx.vault.listCourses(courseId)).issues.some((issue) => issue.path === `cursos/${courseId}/COURSE.md`);
  if (unreadable) return { ok: false, error: { code: "conflict", issues: [{ path: "courseId", message: `O curso ${courseId} existe, mas o arquivo dele não pôde ser lido. Escolha outro id.` }] } };
  return { ok: true, value: null };
}

/** Rascunho do modelo -> aula do core, com pré-requisitos apontando só para aulas já escritas. */
export function buildLesson(lessonId: string, writtenIds: string[], draft: z.infer<typeof lessonDraftSchema>): Result<Lesson, Issue[]> {
  const cards = draft.cards.map((card) => ({ ...card, kind: card.options ? "selecao" : "texto" }));
  const parsed = lessonSchema.safeParse({ id: lessonId, ...draft, cards });
  if (!parsed.success) return { ok: false, error: issuesFromZod(parsed.error) };
  const missing = (parsed.data.prerequisites ?? []).filter((id) => !writtenIds.includes(id));
  if (missing.length > 0) return { ok: false, error: [{ path: "prerequisites", message: `pré-requisitos sem aula escrita no curso: ${missing.join(", ")}` }] };
  return { ok: true, value: parsed.data };
}

export function buildCourse(courseId: string, now: Date, draft: z.infer<typeof courseDraftSchema>): Result<Course, Issue[]> {
  const parsed = courseSchema.safeParse({ id: courseId, createdAt: toLocalDate(now), ...draft });
  return parsed.success ? { ok: true, value: parsed.data } : { ok: false, error: issuesFromZod(parsed.error) };
}
