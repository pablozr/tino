import { createHash } from "node:crypto";
import { chosenTrial, currentDirection, directionStrength, suggestedRoutineDays, toLocalDate, trialClosing } from "@tino/core";
import type { DirectionRecord, DirectionRun, DirectionsResponse, DirectionTask, DirectionView, TrialClosing, VaultPort } from "@tino/core";

const PROFILE_CHARS = 1500;

function toRun({ task, error }: { task: DirectionTask; error: string | null }, records: DirectionRecord[]): DirectionRun {
  const state = { state: error === null ? "running" as const : "failed" as const, error };
  if (task.kind === "research") return { ...task, ...state };
  const title = records.find(({ name }) => name === task.name)?.directions.find(({ id }) => id === task.directionId)?.title;
  return { ...task, title: title ?? task.directionId, ...state };
}

export function directionRevision(record: DirectionRecord): string {
  return createHash("sha256").update(JSON.stringify(record)).digest("hex");
}

/** O fechamento que o rumo vigente espera, se o teste dele já passou do prazo. */
export async function readTrialClosing(vault: VaultPort, record: DirectionRecord | null, today: string): Promise<TrialClosing | null> {
  if (!record?.chosen || record.chosen.closed) return null;
  const [{ courses }, progress, assessments, stepAnswers] = await Promise.all([vault.listCourses(record.chosen.courseId), vault.readProgress(), vault.listAssessments(), vault.readStepAnswers()]);
  const closing = trialClosing({ record, today, course: courses[0] ?? null, progress, assessments, stepAnswers });
  return closing && { ...closing, revision: directionRevision(record) };
}

async function toView(vault: VaultPort, record: DirectionRecord, today: string): Promise<DirectionView> {
  const revision = directionRevision(record);
  const strengths = Object.fromEntries(record.directions.map((direction) => [direction.id, directionStrength(direction, record.date)]));
  const trial = chosenTrial(record);
  if (!record.chosen || !trial) return { ...record, revision, strengths, trialEnd: null, steps: null };
  const [{ courses }, plan, closing] = await Promise.all([vault.listCourses(record.chosen.courseId), vault.readPlan(), readTrialClosing(vault, record, today)]);
  const course = courses[0];
  const first = course?.lessons.length === 0 ? course.planned[0] : undefined;
  return {
    ...record,
    revision,
    strengths,
    trialEnd: trial.endsOn,
    trialClosing: closing,
    steps: { course: course !== undefined, focus: plan?.currentCourse === record.chosen.courseId, firstLesson: first ? { lessonId: first.id, title: first.title } : null },
  };
}

export async function buildDirectionsView(vault: VaultPort, now: () => Date, run: { task: DirectionTask; error: string | null } | null): Promise<DirectionsResponse> {
  const today = toLocalDate(now());
  const records = await vault.listDirections();
  const issues = vault.issues().filter(({ path }) => path.startsWith("rumos/"));
  const latest = records.at(-1) ?? null;
  const current = currentDirection(records);
  const basis = current ?? latest;
  const [profile, { routine }, latestView, currentView] = await Promise.all([
    vault.readProfile(),
    vault.readRoutine(),
    latest && toView(vault, latest, today),
    current && toView(vault, current, today),
  ]);
  const minutes = routine.days.reduce((sum, day) => sum + day.minutes, 0);
  return {
    latest: latestView,
    current: currentView,
    issues,
    profile: profile?.body.trim().slice(0, PROFILE_CHARS) || null,
    // Dentro do que o resumo da pesquisa aceita.
    weeklyMinutes: minutes === 0 ? null : Math.min(600, Math.max(20, minutes)),
    suggestedDays: basis ? suggestedRoutineDays(basis.brief.weeklyMinutes) : [],
    ...(run && { run: toRun(run, records) }),
  };
}
