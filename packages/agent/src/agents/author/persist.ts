import { courseSchema, formatLessonMarkdown, issuesFromZod, lessonSchema, parseLessonMarkdown, toLocalDate } from "@tino/core";
import type { Course, Issue, Lesson, Result } from "@tino/core";
import { normalizeUrl } from "../../structured/structured-query.ts";
import type { ToolContext } from "../../tools/tool-context.ts";
import type { ToolErrorCode } from "../../tools/tool-result.ts";
import type { courseDraftSchema, lessonDraftSchema, sourcedLessonDraftSchema } from "./author-schemas.ts";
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

/** Aula completa -> aula que passa no schema e que o cofre consegue reler depois de gravada. */
export function checkLesson(lesson: unknown): Result<Lesson, Issue[]> {
  const parsed = lessonSchema.safeParse(lesson);
  if (!parsed.success) return { ok: false, error: issuesFromZod(parsed.error) };
  const reread = parseLessonMarkdown(parsed.data.id, formatLessonMarkdown(parsed.data));
  if (!reread.ok) return { ok: false, error: [{ ...reread.error, message: `${reread.error.message} Dentro dos textos, use títulos a partir de "###".` }] };
  return { ok: true, value: parsed.data };
}

/** Rascunho do modelo -> aula do core, com pré-requisitos apontando só para aulas já escritas e um arquivo que o cofre consegue reler. */
export function buildLesson(lessonId: string, writtenIds: string[], draft: z.infer<typeof lessonDraftSchema> | z.infer<typeof sourcedLessonDraftSchema>): Result<Lesson, Issue[]> {
  const cards = draft.cards.map((card) => ({ ...card, kind: card.options ? "selecao" : "texto" }));
  const checked = checkLesson({ id: lessonId, ...draft, cards });
  if (!checked.ok) return checked;
  const missing = (checked.value.prerequisites ?? []).filter((id) => !writtenIds.includes(id));
  if (missing.length > 0) return { ok: false, error: [{ path: "prerequisites", message: `pré-requisitos sem aula escrita no curso: ${missing.join(", ")}` }] };
  return checked;
}

/** Link ou imagem em Markdown: o rótulo e a URL. Aceita um par de colchetes no rótulo e um de parênteses na URL. */
const MARKDOWN_LINK = /!?\[((?:[^[\]]|\[[^[\]]*\])*)\]\((https?:\/\/(?:[^\s()]|\([^\s()]*\))+)(?:\s[^)]*)?\)/g;

function mapStrings(value: unknown, change: (text: string) => string): unknown {
  if (typeof value === "string") return change(value);
  if (Array.isArray(value)) return value.map((item) => mapStrings(item, change));
  if (typeof value !== "object" || value === null) return value;
  return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, mapStrings(item, change)]));
}

/**
 * Só fica na aula fonte ou link lido com WebFetch nesta escrita. O resto sai sem devolver a aula ao modelo: reescrevê-la
 * custa minutos. Do link não lido sobra o rótulo. Sem nenhuma fonte lida, a aula fica sem `sources` e a tela diz isso.
 */
export function keepReadSources({ sources = [], ...lesson }: Lesson, fetchedUrls: ReadonlySet<string>): Result<Lesson, Issue[]> {
  const cited = new Set<string>();
  const read = sources.filter(({ url }) => {
    const key = normalizeUrl(url);
    if (cited.has(key) || !fetchedUrls.has(key)) return false;
    cited.add(key);
    return true;
  });
  const text = mapStrings(lesson, (value) => value.replace(MARKDOWN_LINK, (link, label: string, url: string) => (fetchedUrls.has(normalizeUrl(url)) ? link : label)));
  return checkLesson({ ...(text as typeof lesson), ...(read.length > 0 ? { sources: read } : {}) });
}

export function buildCourse(courseId: string, now: Date, draft: z.infer<typeof courseDraftSchema>): Result<Course, Issue[]> {
  const parsed = courseSchema.safeParse({ id: courseId, createdAt: toLocalDate(now), ...draft });
  return parsed.success ? { ok: true, value: parsed.data } : { ok: false, error: issuesFromZod(parsed.error) };
}
