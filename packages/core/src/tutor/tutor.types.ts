import type { z } from "zod";
import type { ConversationEntry } from "../conversation/conversation.types.ts";
import type { DirectionBrief, DirectionOption } from "../direction/direction.types.ts";
import type { TrialOutcome } from "../direction/trial.types.ts";
import type { LessonRef } from "../lesson/lesson.types.ts";
import type { SavedItem } from "../saved/saved.types.ts";
import type { TutorErrorKind } from "../session/session.types.ts";
import type { tutorEventSchema, tutorStatusSchema } from "./tutor.schema.ts";

export type { TutorErrorKind };

export type TutorEvent = z.infer<typeof tutorEventSchema>;

export type TutorContext = {
  mode: "interview" | "normal";
  lesson?: { ref: LessonRef; title: string; objective: string };
  recent: ConversationEntry[];
  historySummary?: Pick<ConversationEntry, "role" | "text">[];
  /** Fim da última conversa geral antes de hoje, quando a de hoje ainda é curta. */
  previousDay?: { date: string; entries: Pick<ConversationEntry, "role" | "text">[] };
  savedFocus?: SavedItem;
  savedOpen?: SavedItem[];
  study?: {
    courseId: string;
    title: string;
    goal: string;
    lessons: { id: string; title: string; done: boolean }[];
    planned: { id: string; title: string }[];
  };
  /** Na conversa geral: a direção escolhida no Rumo, com o que a pessoa já respondeu lá e o teste. */
  direction?: Pick<DirectionBrief, "work" | "goal" | "weighs" | "weeklyMinutes"> & {
    title: string;
    trial: Pick<DirectionOption["experiment"], "question" | "task" | "goodSign"> & { endsOn: string; state: "running" | "ended" | TrialOutcome };
  };
  /** Na conversa geral: o curso em foco, sem a lista de aulas. */
  current?: { courseId: string; title: string; done: number; total: number };
};

export type TutorStatus = z.infer<typeof tutorStatusSchema>;

/** Fatos de progresso calculados pelo app; o orientador só os repete. */
export type ProgressFacts = {
  today: string;
  hasData: boolean;
  daysSinceLastSession: number | null;
  sessionsLast14: number;
  longestGapLast14: number;
  activeDaysTotal: number;
  minutesDoneLast14: number;
  lessonsCompletedTotal: number;
  lessonsCompletedArchived: number;
  lessonsCompletedLast14: number;
  currentCourse: { id: string; title: string; done: number; total: number; idleDays: number | null } | null;
  planWeek: { week: number; total: number } | null;
  dailyMinutes: number;
  lastCompleted: { ref: LessonRef; title: string; completedAt: string } | null;
};
