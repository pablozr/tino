import { assessmentDaySchema, toLocalDate } from "@tino/core";
import type { Assessment, AssessmentDay } from "@tino/core";
import { writeFileAtomic } from "../fs/atomic-write.ts";
import type { IssueBook } from "../fs/issue-book.ts";
import { parseJsonText, quarantine, serializeJson } from "../fs/json-files.ts";
import { listEntries, readText } from "../fs/read-files.ts";
import { assessmentFile, assessmentsDir, relativeToRoot } from "../fs/paths.ts";
import { skipBlockedPath } from "../fs/vault-path.ts";

const DAY_NAME = /^(\d{4}-\d{2}-\d{2})\.json$/;

export function createAssessmentRepo(root: string, book: IssueBook, log: (message: string) => void = console.warn) {
  async function readDay(date: string): Promise<AssessmentDay> {
    const file = assessmentFile(root, date);
    const empty: AssessmentDay = { version: 1, date, assessments: [] };
    const text = await readText(root, file);
    if (text === null) return empty;
    const parsed = parseJsonText(text, assessmentDaySchema);
    if (!parsed.ok) {
      await quarantine(root, book, file, text, `Avaliações de ${date} inválidas: ${parsed.error.message}`);
      return empty;
    }
    book.clear(relativeToRoot(root, file));
    return parsed.value;
  }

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
    const file = assessmentFile(root, date);
    await writeFileAtomic(root, file, `${serializeJson(assessmentDaySchema, { ...day, assessments }, `avaliacoes/${date}.json`, 2)}\n`);
    book.clear(relativeToRoot(root, file));
  }

  return { listAssessments, saveAssessment };
}
