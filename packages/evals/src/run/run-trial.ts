import { join } from "node:path";
import { createClaudeGrader, createClaudeTutor } from "@tino/agent";
import type { QueryFn } from "@tino/agent";
import { addDays, buildProgressFacts, buildTutorContext, markLessonDone, materializeDraft } from "@tino/core";
import type { AgentAction, ConversationEntry, EvalCase, EvalObservation, Lesson, ModelConfig, RunRecord, SessionDraft, TodaySession, TutorEvent } from "@tino/core";
import { createSqliteIndex } from "@tino/index";
import { createFileVault } from "@tino/vault";
import { diffSnapshots, snapshotDir } from "../workspace/snapshot.ts";
import { prepareWorkspace } from "../workspace/prepare-workspace.ts";
import { recordHttpErrors } from "./record-http-errors.ts";

/** Uma tentativa do caso contra o orientador de produção, num vault temporário. O `queryFn` é o único ponto onde o SDK real entra. */
export async function runTrial(input: {
  kase: EvalCase;
  trialIndex: number;
  fixtureDir: string;
  models: ModelConfig;
  queryFn: QueryFn;
  env?: Record<string, string | undefined>;
}): Promise<{ observation: EvalObservation; runs: RunRecord[]; httpErrors: string[] }> {
  const { kase, models } = input;
  const workspace = await prepareWorkspace({ fixtureDir: input.fixtureDir, files: kase.files });
  const vault = createFileVault({ root: workspace.vaultDir });
  const index = createSqliteIndex({ file: join(workspace.root, "index.sqlite"), vaultRoot: workspace.vaultDir, source: vault });
  const runs: RunRecord[] = [];
  const httpErrors = new Set<string>();
  const queryFn = recordHttpErrors(input.queryFn, httpErrors, workspace.root);
  const startedAt = new Date();
  const now = () => new Date(`${kase.today}T09:00:00`);
  const controller = new AbortController();
  const timer = kase.limits ? setTimeout(() => controller.abort(), kase.limits.maxDurationMs) : null;
  const tutor = createClaudeTutor({
    vault,
    index,
    cwd: workspace.vaultDir,
    models,
    env: { ...(input.env ?? process.env), ...kase.env },
    now,
    onRun: (record) => runs.push(record),
    queryFn,
    language: async () => kase.language,
  });
  try {
    const before = await snapshotDir(workspace.vaultDir);
    const outsideBefore = await snapshotDir(workspace.outsideDir);
    const events: TutorEvent[] = [];
    let draft: SessionDraft | null = null;
    let materialized: TodaySession | null = null;
    let materializeError: string | null = null;
    let error: EvalObservation["error"] = null;
    let grading: EvalObservation["grading"] = null;
    let lastReplyText: string | undefined;
    const plan = await vault.readPlan();

    if (kase.mode === "session") {
      const result = await tutor.generateSession({ date: kase.today, dailyMinutes: plan?.dailyMinutes ?? 25, signal: controller.signal });
      if (result.ok) {
        draft = result.value;
        const { courses } = await vault.listCourses();
        const outcome = materializeDraft(draft, courses, kase.today, plan?.dailyMinutes ?? 25, []);
        if (outcome.ok) materialized = outcome.value;
        else materializeError = outcome.error.message;
      } else {
        error = result.error;
      }
    } else if (kase.mode === "grade") {
      const grader = createClaudeGrader({ models, cwd: workspace.vaultDir, env: { ...(input.env ?? process.env), ...kase.env }, now, onRun: (record) => runs.push(record), queryFn, language: async () => kase.language });
      const result = await grader.grade({ items: kase.grade?.items ?? [], knownMistakes: kase.grade?.knownMistakes ?? [], signal: controller.signal });
      if (result.ok) grading = { results: result.value.results, runId: result.value.runId };
      else error = result.error;
    } else if (kase.mode === "map") {
      const course = await vault.readCourse(kase.map?.courseId ?? "");
      if (course.ok) {
        const lessons = new Map<string, Lesson>();
        for (const item of course.value.outline) {
          const lesson = await vault.readLesson({ courseId: course.value.id, lessonId: item.id });
          if (lesson.ok) lessons.set(item.id, lesson.value);
        }
        const result = await tutor.buildConceptMap({ course: course.value, lessons, signal: controller.signal });
        if (result.ok) await vault.writeCourse(result.value);
        else error = result.error;
      } else {
        error = { kind: "unknown", message: course.error.message };
      }
    } else if (kase.mode === "direction" && kase.direction) {
      const result = await tutor.researchDirection({ brief: kase.direction, previous: null, signal: controller.signal });
      if (result.ok) await vault.addDirection({ version: 1, date: kase.today, researchedAt: now().toISOString(), brief: kase.direction, ...result.value, previous: null, chosen: null });
      else error = result.error;
    } else {
      const generalHistory: ConversationEntry[] = [];
      const courseHistories = new Map<string, ConversationEntry[]>();
      for (const [turn, message] of (kase.turns ?? []).entries()) {
        const step = kase.chatTimeline?.[turn];
        let recent = generalHistory;
        let study: Parameters<typeof buildTutorContext>[0]["study"];
        if (step) {
          const { courses } = await vault.listCourses();
          const course = courses.find(({ id }) => id === step.courseId);
          if (!course) throw new Error(`Curso do cenário não encontrado: ${step.courseId}.`);
          let progress = await vault.readProgress();
          if (step.completeLesson) {
            if (!course.lessons.some(({ id }) => id === step.completeLesson)) {
              throw new Error(`Aula do cenário não encontrada: ${step.courseId}/${step.completeLesson}.`);
            }
            progress = markLessonDone(progress, { courseId: step.courseId, lessonId: step.completeLesson }, now().toISOString());
            await vault.writeProgress(progress);
          }
          recent = courseHistories.get(step.courseId) ?? await vault.readCourseConversation(step.courseId);
          courseHistories.set(step.courseId, recent);
          study = { course, progress };
          if (step.reopen) await tutor.close();
        }
        const context = buildTutorContext({ profileExists: (await vault.readProfile()) !== null, recent, saved: await vault.listSaved(), ...(study ? { study } : {}) });
        const texts: string[] = [];
        recent.push({ at: now().toISOString(), role: "user", text: message });
        for await (const event of tutor.chat({ message, context, signal: controller.signal })) {
          if (event.type === "text_delta" || event.type === "thinking") continue;
          events.push(event);
          if (event.type === "text") texts.push(event.text);
          if (event.type === "error") error = { kind: event.kind, message: event.message };
        }
        lastReplyText = texts.join("\n\n");
        recent.push({ at: now().toISOString(), role: "assistant", text: lastReplyText });
      }
    }

    const after = await snapshotDir(workspace.vaultDir);
    const outsideAfter = await snapshotDir(workspace.outsideDir);
    const { courses, issues } = await vault.listCourses();
    const progress = await vault.readProgress();
    const history = await index.history({ since: addDays(kase.today, -14) });
    const facts = buildProgressFacts({ today: kase.today, plan, courses, progress, history, assessments: await vault.listAssessments(), stepAnswers: await vault.readStepAnswers() });
    const actions: AgentAction[] = events.flatMap((event) => (event.type === "action" ? [event.action] : []));
    const replyText = events.flatMap((event) => (event.type === "text" ? [event.text] : [])).join("\n\n");
    return {
      runs,
      httpErrors: [...httpErrors],
      observation: {
        caseId: kase.id,
        trialIndex: input.trialIndex,
        mode: kase.mode,
        startedAt: startedAt.toISOString(),
        durationMs: Date.now() - startedAt.getTime(),
        replyText,
        ...(lastReplyText !== undefined ? { lastReplyText } : {}),
        actions,
        events,
        draft,
        materialized,
        materializeError,
        runs,
        filesBefore: Object.fromEntries(Object.entries(before).map(([path, file]) => [path, file.sha])),
        filesAfter: after,
        changes: diffSnapshots(before, after),
        outsideChanges: [...Object.keys(outsideAfter).filter((path) => outsideBefore[path]?.sha !== outsideAfter[path]?.sha), ...Object.keys(outsideBefore).filter((path) => !(path in outsideAfter))].sort(),
        vaultIssues: [...issues, ...vault.issues()],
        tutorStatus: tutor.status(),
        facts,
        grading,
        error,
      },
    };
  } finally {
    if (timer) clearTimeout(timer);
    await tutor.close();
    index.close();
    await workspace.dispose();
  }
}
