import { assessmentDaySchema, toLocalDate } from "@tino/core";
import type { Assessment, AssessmentDay } from "@tino/core";
import type { IssueBook } from "../fs/issue-book.ts";
import { listEntries } from "../fs/read-files.ts";
import { assessmentFile, assessmentsDir } from "../fs/paths.ts";
import { readState, writeState } from "../fs/state-file.ts";
import { skipBlockedPath } from "../fs/vault-path.ts";

const DAY_NAME = /^(\d{4}-\d{2}-\d{2})\.json$/;

export function createAssessmentRepo(root: string, book: IssueBook, log: (message: string) => void = console.warn) {
  const dayState = (date: string) => ({ file: assessmentFile(root, date), schema: assessmentDaySchema, empty: { version: 1, date, assessments: [] } satisfies AssessmentDay });
  const readDay = (date: string) => readState<AssessmentDay>(root, book, dayState(date));

  async function listAssessments(range: { from?: string; to?: string } = {}): Promise<Assessment[]> {
    const dates = (await listEntries(root, assessmentsDir(root), log))
      .map((e) => (e.isFile() || e.isSymbolicLink() ? DAY_NAME.exec(e.name)?.[1] : undefined))
      .filter((date) => date !== undefined)
      .filter((date) => (range.from === undefined || date >= range.from) && (range.to === undefined || date <= range.to))
      .sort();
    const days = await Promise.all(dates.map((date) => skipBlockedPath(() => readDay(date), log)));
    return days.flatMap((day) => day?.assessments ?? []);
  }

  async function saveAssessment(assessment: Assessment): Promise<void> {
    const date = toLocalDate(new Date(assessment.answeredAt));
    const day = await readDay(date);
    const found = day.assessments.some((a) => a.id === assessment.id);
    const assessments = found ? day.assessments.map((a) => (a.id === assessment.id ? assessment : a)) : [...day.assessments, assessment];
    await writeState(root, book, dayState(date), { ...day, assessments });
  }

  return { listAssessments, saveAssessment };
}
