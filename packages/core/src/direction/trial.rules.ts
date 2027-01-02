import type { Assessment } from "../assessment/assessment.types.ts";
import type { CourseSummary } from "../course/course.types.ts";
import type { StepAnswersFile } from "../lesson/step-answers.types.ts";
import { courseProgress, stepInstants } from "../progress/progress.rules.ts";
import type { Progress } from "../progress/progress.types.ts";
import { addDays, toLocalDate } from "../shared/date.rules.ts";
import type { DirectionOption, DirectionRecord } from "./direction.types.ts";
import type { TrialClosing } from "./trial.types.ts";

/** A direção escolhida num rumo e o último dia do teste dela; `null` sem escolha. */
export function chosenTrial(record: Pick<DirectionRecord, "chosen" | "directions">): { direction: DirectionOption; startedOn: string; endsOn: string } | null {
  const direction = record.directions.find(({ id }) => id === record.chosen?.directionId);
  if (!record.chosen || !direction) return null;
  const startedOn = toLocalDate(new Date(record.chosen.at));
  return { direction, startedOn, endsOn: addDays(startedOn, direction.experiment.days - 1) };
}

/** O fechamento do teste que passou do prazo, até a pessoa responder. `course` é o curso do teste; `null` se não foi criado. */
export function trialClosing({ record, today, course, progress, assessments, stepAnswers }: {
  record: DirectionRecord;
  today: string;
  course: CourseSummary | null;
  progress: Progress;
  assessments: Assessment[];
  stepAnswers: StepAnswersFile;
}): Omit<TrialClosing, "revision"> | null {
  const trial = chosenTrial(record);
  if (!record.chosen || !trial || record.chosen.closed || trial.endsOn >= today) return null;
  const { courseId } = record.chosen;
  const studiedOn = [
    ...assessments.filter(({ item }) => item.courseId === courseId).map(({ answeredAt }) => answeredAt),
    ...Object.entries(progress.lessons).flatMap(([key, { completedAt }]) => (key.startsWith(`${courseId}/`) && completedAt ? [completedAt] : [])),
    ...Object.entries(stepAnswers.lessons).flatMap(([key, steps]) => (key.startsWith(`${courseId}/`) ? stepInstants(steps) : [])),
  ].map((at) => toLocalDate(new Date(at)));
  const { done, total } = course ? courseProgress(course, progress) : { done: 0, total: 0 };
  return {
    name: record.name,
    title: trial.direction.title,
    question: trial.direction.experiment.question,
    goodSign: trial.direction.experiment.goodSign,
    endedOn: trial.endsOn,
    studied: new Set(studiedOn.filter((date) => date >= trial.startedOn && date <= today)).size,
    lessons: done,
    total,
  };
}
