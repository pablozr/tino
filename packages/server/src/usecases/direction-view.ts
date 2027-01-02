import { createHash } from "node:crypto";
import { addDays, currentDirection, directionStrength, suggestedRoutineDays, toLocalDate } from "@tino/core";
import type { DirectionRecord, DirectionRun, DirectionsResponse, ResearchDirectionRequest, DirectionView, VaultPort } from "@tino/core";

const PROFILE_CHARS = 1500;

/** O que o Rumo está fazendo, do jeito que foi pedido. */
export type DirectionTask = ({ kind: "research" } & ResearchDirectionRequest) | { kind: "choose"; name: string; directionId: string };

function toRun({ task, error }: { task: DirectionTask; error: string | null }, records: DirectionRecord[]): DirectionRun {
  const state = { state: error === null ? "running" as const : "failed" as const, error };
  if (task.kind === "research") return { ...task, ...state };
  const title = records.find(({ name }) => name === task.name)?.directions.find(({ id }) => id === task.directionId)?.title;
  return { ...task, title: title ?? task.directionId, ...state };
}

export function directionRevision(record: DirectionRecord): string {
  return createHash("sha256").update(JSON.stringify(record)).digest("hex");
}

async function toView(vault: VaultPort, record: DirectionRecord): Promise<DirectionView> {
  const revision = directionRevision(record);
  const strengths = Object.fromEntries(record.directions.map((direction) => [direction.id, directionStrength(direction, record.date)]));
  const direction = record.directions.find(({ id }) => id === record.chosen?.directionId);
  if (!record.chosen || !direction) return { ...record, revision, strengths, trialEnd: null, steps: null };
  const [{ courses }, plan] = await Promise.all([vault.listCourses(record.chosen.courseId), vault.readPlan()]);
  const course = courses[0];
  const first = course?.lessons.length === 0 ? course.planned[0] : undefined;
  return {
    ...record,
    revision,
    strengths,
    trialEnd: addDays(toLocalDate(new Date(record.chosen.at)), direction.experiment.days - 1),
    steps: { course: course !== undefined, focus: plan?.currentCourse === record.chosen.courseId, firstLesson: first ? { lessonId: first.id, title: first.title } : null },
  };
}

export async function buildDirectionsView(vault: VaultPort, run: { task: DirectionTask; error: string | null } | null): Promise<DirectionsResponse> {
  const records = await vault.listDirections();
  const issues = vault.issues().filter(({ path }) => path.startsWith("rumos/"));
  const latest = records.at(-1) ?? null;
  const current = currentDirection(records);
  const basis = current ?? latest;
  const [profile, { routine }, latestView, currentView] = await Promise.all([
    vault.readProfile(),
    vault.readRoutine(),
    latest && toView(vault, latest),
    current && toView(vault, current),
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
