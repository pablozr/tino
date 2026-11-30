import type { Issue, Result } from "@tino/core";
import type { z } from "zod";
import { loadPrompt, renderTemplate } from "../prompts/prompt-files.ts";
import { runStructuredQuery } from "../structured/structured-query.ts";
import type { ToolContext } from "../tools/tool-context.ts";
import { toolError, toolOk } from "../tools/tool-result.ts";
import type { ToolOutcome } from "../tools/tool-result.ts";
import { courseDraftSchema, lessonDraftSchema } from "./author-schemas.ts";
import { buildCourse, buildLesson, ensureCourseIsNew, loadLessonTarget } from "./persist.ts";

const issueLines = (issues: Issue[]) => issues.map((i) => (i.path ? `- ${i.path}: ${i.message}` : `- ${i.message}`)).join("\n");

/**
 * Pede o rascunho ao modelo de autoria, valida no domínio e, se falhar, repete com os problemas
 * (até `limits.author.repairAttempts` vezes). Falha de infraestrutura não é repetida.
 */
async function draftWithRepair<D, R>(
  ctx: ToolContext,
  opts: { schema: z.ZodType<D>; system: string; user: string; vars: Record<string, string>; validate: (draft: D) => Result<R, Issue[]> },
): Promise<Result<R, string>> {
  const system = loadPrompt(opts.system);
  const user = loadPrompt(opts.user);
  let repair = "";
  let problems = "";
  for (let attempt = 0; attempt <= ctx.limits.author.repairAttempts; attempt++) {
    const prompt = renderTemplate(user.text, { ...opts.vars, repair });
    const drafted = await runStructuredQuery({
      queryFn: ctx.queryFn,
      schema: opts.schema,
      model: ctx.models.author,
      env: ctx.env,
      cwd: ctx.cwd,
      system: { ...system, version: `${system.version}+${user.version}` },
      prompt,
      limits: ctx.limits.author,
      kind: "author",
      signal: ctx.signal,
      now: ctx.now,
      parentRunId: ctx.parentRunId,
      onRun: ctx.onRun,
    });
    if (!drafted.ok && drafted.error.kind !== "invalid") return { ok: false, error: `a geração falhou (${drafted.error.kind})` };
    const checked = drafted.ok ? opts.validate(drafted.value) : null;
    if (checked?.ok) return { ok: true, value: checked.value };
    problems = checked ? issueLines(checked.error) : drafted.ok ? "" : drafted.error.message;
    repair = `\nA tentativa anterior foi rejeitada. Corrija estes problemas e responda de novo com o JSON completo:\n${problems}`;
  }
  return { ok: false, error: `o rascunho continuou inválido depois do reparo:\n${problems}` };
}

const UPSTREAM_ACTION = "Avise o aluno que a escrita falhou e ofereça tentar de novo; não repita a chamada agora.";

export async function authorLesson(ctx: ToolContext, input: { courseId: string; lessonId: string; brief: string }): Promise<ToolOutcome> {
  const { courseId, lessonId, brief } = input;
  const target = await loadLessonTarget(ctx, courseId, lessonId);
  if (!target.ok) return toolError(target.error.code, "Confira os ids com read_study_state.", target.error.issues);
  const course = await ctx.vault.readCourse(courseId);
  if (!course.ok) return toolError("not_found", "Confira os ids com read_study_state.", [course.error]);
  const { courses } = await ctx.vault.listCourses();
  const written = courses.find((c) => c.id === courseId)?.lessons ?? [];

  ctx.emit({ type: "status", text: `Escrevendo a aula ${lessonId}. Isso leva de 30 segundos a 2 minutos.` });
  const drafted = await draftWithRepair(ctx, {
    schema: lessonDraftSchema,
    system: "author-lesson.system",
    user: "author-lesson.user",
    vars: {
      courseTitle: course.value.title,
      courseGoal: course.value.goal,
      lessonId,
      outline: course.value.outline.map((o) => `- ${o.id}: ${o.title}`).join("\n") || "(vazio)",
      written: written.map((l) => `- ${l.id}: ${l.title} (${l.summary})`).join("\n") || "(nenhuma ainda)",
      brief,
    },
    validate: (draft) => buildLesson(lessonId, target.value.writtenIds, draft),
  });
  if (!drafted.ok) return toolError("upstream_failed", UPSTREAM_ACTION, [{ message: drafted.error }]);

  await ctx.vault.writeLesson(courseId, drafted.value);
  ctx.index.markDirty();
  ctx.emit({ type: "action", action: { verb: "created", target: "lesson", label: drafted.value.title, link: { screen: "lesson", courseId, lessonId } } });
  return toolOk(`OK aula criada em cursos/${courseId}/${lessonId}.md: "${drafted.value.title}" (${drafted.value.minutes} min). Objetivo: ${drafted.value.objective}`);
}

export async function authorCourse(ctx: ToolContext, input: { courseId: string; brief: string }): Promise<ToolOutcome> {
  const { courseId, brief } = input;
  const fresh = await ensureCourseIsNew(ctx, courseId);
  if (!fresh.ok) return toolError(fresh.error.code, "Escolha outro id de curso.", fresh.error.issues);
  const profile = await ctx.vault.readProfile();

  ctx.emit({ type: "status", text: "Montando o curso. Isso leva de 30 segundos a 2 minutos." });
  const drafted = await draftWithRepair(ctx, {
    schema: courseDraftSchema,
    system: "author-course.system",
    user: "author-course.user",
    vars: { courseId, profile: profile?.body ?? "(o aluno ainda não tem perfil)", brief },
    validate: (draft) => buildCourse(courseId, ctx.now(), draft),
  });
  if (!drafted.ok) return toolError("upstream_failed", UPSTREAM_ACTION, [{ message: drafted.error }]);

  await ctx.vault.writeCourse(drafted.value);
  ctx.index.markDirty();
  ctx.emit({ type: "action", action: { verb: "created", target: "course", label: drafted.value.title } });
  const outline = drafted.value.outline.map((o) => `- ${o.id}: ${o.title}`).join("\n");
  return toolOk(`OK curso criado em cursos/${courseId}/COURSE.md: "${drafted.value.title}". Aulas planejadas (ainda não escritas):\n${outline}`);
}
