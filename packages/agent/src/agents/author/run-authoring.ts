import { applyConceptMap, conceptLabel, conceptLevel, conceptMapDraftSchema, conceptMapTargets, conceptStats, declaredMistakes, toLocalDate, writtenLessonConcepts } from "@tino/core";
import type { AbortSignalLike, Assessment, Course, Issue, Language, Lesson, OutlineConcept, Result, TutorErrorKind } from "@tino/core";
import type { z } from "zod";
import type { Limits } from "../../config/limits.ts";
import { CONCEPT_MAP_EFFORT } from "../../config/models.config.ts";
import { buildingCourseStatus, researchingLessonStatus, writingLessonStatus } from "../../messages.ts";
import { loadPrompt, localizedPrompt, renderTemplate } from "../prompt-files.ts";
import type { PROMPT_FILES } from "../prompt-files.ts";
import type { RuntimeEffort, WebLimits } from "../../runtime/model-runtime.ts";
import { runStructuredQuery } from "../../structured/structured-query.ts";
import type { ToolContext } from "../../tools/tool-context.ts";
import { toolError, toolOk } from "../../tools/tool-result.ts";
import type { ToolOutcome } from "../../tools/tool-result.ts";
import type { AgentDeps } from "../../tools/tool-context.ts";
import { courseDraftSchema, lengthGiveaways, lessonDraftSchema, sourcedLessonDraftSchema } from "./author-schemas.ts";
import { lessonSummaries } from "./lesson-summaries.ts";
import { openMistakeLines } from "./open-mistake-lines.ts";
import { spreadAnswerPositions } from "./option-position.ts";
import { dependsOnChange } from "./source-signal.ts";
import { buildCourse, buildLesson, ensureCourseIsNew, keepReadSources, loadLessonTarget } from "./persist.ts";

/**
 * Pede o rascunho ao modelo de autoria, valida no domínio e, se falhar, devolve os problemas na mesma sessão
 * (até `repairAttempts` vezes). Falha de infraestrutura não é repetida. Com `sources`, o pedido ganha esse trecho no fim
 * e o autor pode ler a web até o limite dado; `validate` recebe as URLs lidas.
 */
async function draftWithRepair<D, R>(
  ctx: Pick<ToolContext, "runtime" | "models" | "env" | "cwd" | "limits" | "signal" | "now" | "parentRunId" | "onRun">,
  opts: { schema: z.ZodType<D>; system: keyof typeof PROMPT_FILES; user: keyof typeof PROMPT_FILES; vars: Record<string, string>; profile?: string; limits?: Limits["author"]; sources?: { text: string; version: string; web: WebLimits }; validate: (draft: D, seen: { fetchedUrls: ReadonlySet<string> }) => Result<R, Issue[]>; advise?: (draft: D) => Issue[]; patch?: boolean; effort?: RuntimeEffort; language: Language },
): Promise<Result<R, { kind: TutorErrorKind; message: string }>> {
  const system = localizedPrompt(opts.system, opts.language);
  const user = loadPrompt(opts.user);
  const { sources } = opts;
  const request = renderTemplate(user.text, opts.vars) + (sources ? `\n\n${sources.text}` : "");
  const drafted = await runStructuredQuery({
    runtime: ctx.runtime,
    schema: opts.schema,
    model: ctx.models.author,
    env: ctx.env,
    cwd: ctx.cwd,
    system: { ...system, version: `${system.version}+${user.version}${sources ? `+${sources.version}` : ""}` },
    // O Claude Code escolhe a duração do cache, inclusive depois do bloco do perfil.
    prompt: opts.profile === undefined ? request : [
      { type: "text", text: `Perfil do aluno:\n${opts.profile}\n\n` },
      { type: "text", text: request },
    ],
    limits: opts.limits ?? ctx.limits.author,
    web: sources?.web ?? false,
    effort: opts.effort,
    validate: opts.validate,
    advise: opts.advise,
    patch: opts.patch ?? false,
    kind: "author",
    signal: ctx.signal,
    now: ctx.now,
    parentRunId: ctx.parentRunId,
    onRun: ctx.onRun,
  });
  if (drafted.ok) return drafted;
  if (drafted.error.kind !== "invalid") return { ok: false, error: { kind: drafted.error.kind, message: `a geração falhou (${drafted.error.kind})` } };
  return { ok: false, error: { kind: "invalid", message: `o rascunho continuou inválido depois do reparo:\n${drafted.error.message}` } };
}

const planConcepts = (concepts: OutlineConcept[] | undefined) =>
  concepts?.map((c) => `- ${c.id}: ${c.label}${c.requires?.length ? ` (depende de: ${c.requires.join(", ")})` : ""}`).join("\n") ?? "(o plano não define conceitos para esta aula)";

const LEVEL_LABEL = { firme: "firme", andamento: "em andamento", fragil: "frágil" } as const;

/** O que as notas dizem de cada conceito já avaliado no curso. */
async function studentLevel(ctx: ToolContext, course: Course, lessons: Lesson[], assessments: Assessment[]): Promise<string> {
  const reviewState = await ctx.vault.readReviewState();
  const written = writtenLessonConcepts(course, new Map(lessons.map((l) => [l.id, l])));
  const labels = new Map(course.outline.flatMap((o) => (o.concepts ?? []).map((c) => [c.id, c.label] as const)));
  const lines = conceptStats(assessments, written, reviewState, ctx.now()).map((s) => `- ${labels.get(s.concept) ?? conceptLabel(s.concept)}: ${LEVEL_LABEL[conceptLevel(s)]} (domínio ${s.mastery})`);
  return lines.join("\n") || "(nenhum conceito avaliado ainda)";
}

const NO_PROFILE = "(o aluno ainda não tem perfil)";
const UPSTREAM_ACTION = "Avise o aluno que a escrita falhou e ofereça tentar de novo; não repita a chamada agora.";

export async function authorLesson(ctx: ToolContext, input: { courseId: string; lessonId: string; brief: string }): Promise<ToolOutcome> {
  const { courseId, lessonId, brief } = input;
  const language = ctx.language ? await ctx.language() : "pt";
  const target = await loadLessonTarget(ctx, courseId, lessonId);
  if (!target.ok) return toolError(target.error.code, "Confira os ids com read_study_state.", target.error.issues);
  const course = await ctx.vault.readCourse(courseId);
  if (!course.ok) return toolError("not_found", "Confira os ids com read_study_state.", [course.error]);
  const { courses, issues } = await ctx.vault.listCourses();
  const written = courses.find((c) => c.id === courseId)?.lessons ?? [];
  const writtenLessons = await Promise.all(written.map((l) => ctx.vault.readLesson({ courseId, lessonId: l.id })));
  const readable = writtenLessons.flatMap((r) => (r.ok ? [r.value] : []));
  const known = declaredMistakes(readable);
  const listingIncomplete = issues.some((issue) => issue.path.startsWith(`cursos/${courseId}/`));
  const profile = await ctx.vault.readProfile();
  const assessments = await ctx.vault.listAssessments();

  const planned = course.value.outline.find((o) => o.id === lessonId);
  const withSources = ctx.authorSources === true && await dependsOnChange(ctx, {
    courseTitle: course.value.title,
    courseGoal: course.value.goal,
    lessonTitle: planned?.title ?? lessonId,
    concepts: planConcepts(planned?.concepts),
    brief,
  });
  if (ctx.signal.aborted) return toolError("upstream_failed", UPSTREAM_ACTION, [{ message: "Cancelado." }]);

  ctx.emit({ type: "status", text: withSources ? researchingLessonStatus(lessonId) : writingLessonStatus(lessonId) });
  const request = {
    system: "author-lesson.system",
    user: "author-lesson.user",
    vars: {
      courseTitle: course.value.title,
      courseGoal: course.value.goal,
      lessonId,
      outline: course.value.outline.map((o) => `- ${o.id}: ${o.title}`).join("\n") || "(vazio)",
      written: lessonSummaries({ course: course.value, lessonId, brief, written, readable: listingIncomplete ? [] : readable }),
      planConcepts: planConcepts(planned?.concepts),
      plannedMinutes: planned?.minutes?.toString() ?? "(o plano não define)",
      studentLevel: await studentLevel(ctx, course.value, readable, assessments),
      knownMistakes: known.map((m) => `- ${m.id}: ${m.label}`).join("\n") || "(nenhum ainda)",
      openMistakes: openMistakeLines(course.value, readable, assessments, await ctx.vault.readStepAnswers(), ctx.now()),
      brief,
    },
    profile: profile?.body ?? NO_PROFILE,
    language,
    patch: true,
    advise: lengthGiveaways,
  } as const;
  const writeWithoutSources = (limits: Limits["author"]) =>
    draftWithRepair(ctx, { ...request, limits, schema: lessonDraftSchema, validate: (draft) => buildLesson(lessonId, target.value.writtenIds, draft) });
  const writeWithSources = () => {
    const { text, version } = loadPrompt("author-lesson-sources.user");
    const { web, ...limits } = ctx.limits.sourcedAuthor;
    return draftWithRepair(ctx, {
      ...request,
      limits,
      schema: sourcedLessonDraftSchema,
      sources: { text: renderTemplate(text, { today: toLocalDate(ctx.now()), searches: String(web.searches), pages: String(web.pages) }), version, web },
      validate: (draft, { fetchedUrls }) => {
        const built = buildLesson(lessonId, target.value.writtenIds, draft);
        return built.ok ? keepReadSources(built.value, fetchedUrls) : built;
      },
    });
  };
  let drafted = withSources ? await writeWithSources() : await writeWithoutSources(ctx.limits.author);
  // A busca pode falhar, demorar ou gastar o teto: a aula sai sem fontes em vez de se perder. Sem login, a segunda chamada falharia igual.
  if (withSources && !drafted.ok && drafted.error.kind !== "auth" && !ctx.signal.aborted) {
    console.warn(`author: aula com fontes falhou (${drafted.error.kind}); escrevendo sem fontes`);
    ctx.emit({ type: "status", text: writingLessonStatus(lessonId) });
    drafted = await writeWithoutSources(ctx.limits.authorFallback);
  }
  if (!drafted.ok) return toolError("upstream_failed", UPSTREAM_ACTION, [{ message: drafted.error.message }]);
  const lesson = spreadAnswerPositions(drafted.value, `${courseId}/${lessonId}`);

  // Relê o curso dentro da fila: a escrita da aula leva minutos e outra escrita pode ter mudado o outline.
  const blocked = await ctx.serialize(async () => {
    const latest = await ctx.vault.readCourse(courseId);
    if (!latest.ok) return toolError("not_found", "Confira os ids com read_study_state.", [latest.error]);
    if ((await ctx.vault.readLesson({ courseId, lessonId })).ok) {
      return toolError("conflict", "A aula já existe. Confira os ids com read_study_state.");
    }
    await ctx.vault.writeLesson(courseId, lesson);
    if (!latest.value.outline.some((o) => o.id === lessonId)) {
      const item = { id: lessonId, title: lesson.title, minutes: lesson.minutes };
      await ctx.vault.writeCourse({ ...latest.value, outline: [...latest.value.outline, item] });
    }
  });
  if (blocked) return blocked;
  ctx.index.markDirty();
  ctx.emit({ type: "action", action: { verb: "created", target: "lesson", label: lesson.title, link: { screen: "lesson", courseId, lessonId } } });
  const leftOut = (planned?.concepts ?? []).filter((c) => !lesson.concepts?.includes(c.id)).map((c) => c.label);
  const leftOutNote = leftOut.length > 0 ? `\nConceitos do plano que ficaram para outra aula: ${leftOut.join(", ")}. Diga isso ao aluno e ofereça uma aula nova para eles.` : "";
  return toolOk(`OK aula criada em cursos/${courseId}/${lessonId}.md: "${lesson.title}" (${lesson.minutes} min). Objetivo: ${lesson.objective}${leftOutNote}`);
}

export async function authorCourse(ctx: ToolContext, input: { courseId: string; brief: string }): Promise<ToolOutcome> {
  const { courseId, brief } = input;
  const language = ctx.language ? await ctx.language() : "pt";
  const fresh = await ensureCourseIsNew(ctx, courseId);
  if (!fresh.ok) return toolError(fresh.error.code, "Escolha outro id de curso.", fresh.error.issues);
  const profile = await ctx.vault.readProfile();

  ctx.emit({ type: "status", text: buildingCourseStatus() });
  const drafted = await draftWithRepair(ctx, {
    schema: courseDraftSchema,
    system: "author-course.system",
    user: "author-course.user",
    vars: { courseId, brief },
    profile: profile?.body ?? NO_PROFILE,
    language,
    validate: (draft) => buildCourse(courseId, ctx.now(), draft),
  });
  if (!drafted.ok) return toolError("upstream_failed", UPSTREAM_ACTION, [{ message: drafted.error.message }]);

  const blocked = await ctx.serialize(async () => {
    const stillFresh = await ensureCourseIsNew(ctx, courseId);
    if (!stillFresh.ok) return toolError(stillFresh.error.code, "Escolha outro id de curso.", stillFresh.error.issues);
    await ctx.vault.writeCourse(drafted.value);
  });
  if (blocked) return blocked;
  ctx.index.markDirty();
  ctx.emit({ type: "action", action: { verb: "created", target: "course", label: drafted.value.title, link: { screen: "study", courseId } } });
  const outline = drafted.value.outline.map((o) => `- ${o.id}: ${o.title}`).join("\n");
  return toolOk(`OK curso criado em cursos/${courseId}/COURSE.md: "${drafted.value.title}". Aulas planejadas (ainda não escritas):\n${outline}`);
}

const conceptLines = (concepts: OutlineConcept[]) => concepts.map((c) => `${c.id} (${c.label}${c.requires?.length ? `; depende de: ${c.requires.join(", ")}` : ""})`).join(", ");

/** Pede ao modelo os conceitos dos itens do plano que não têm; não grava, quem chama decide. */
export async function authorConceptMap(deps: AgentDeps, input: { course: Course; lessons: ReadonlyMap<string, Lesson>; signal: AbortSignalLike }): Promise<Result<Course, { kind: TutorErrorKind; message: string }>> {
  const { course, lessons } = input;
  const language = deps.language ? await deps.language() : "pt";
  const fixed = course.outline.flatMap((o) => (o.concepts ? [`- ${o.id}: ${o.title} -> ${conceptLines(o.concepts)}`] : []));
  const targets = conceptMapTargets(course, lessons).map((t) => `- ${t.id}: ${t.title}${t.mustInclude.length ? ` (use obrigatoriamente: ${t.mustInclude.join(", ")})` : ""}`);
  return draftWithRepair({ ...deps, signal: input.signal, parentRunId: null }, {
    schema: conceptMapDraftSchema,
    effort: CONCEPT_MAP_EFFORT,
    system: "author-map.system",
    user: "author-map.user",
    vars: { courseTitle: course.title, courseGoal: course.goal, fixed: fixed.join("\n") || "(nenhum)", targets: targets.join("\n") },
    language,
    validate: (draft) => applyConceptMap(course, lessons, draft),
  });
}
