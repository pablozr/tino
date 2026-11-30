import type { AgentAction, ConversationEntry } from "../conversation/conversation.types.ts";
import type { LessonRef } from "../lesson/lesson.types.ts";
import type { TutorErrorKind } from "../session/session.types.ts";

export type { TutorErrorKind };

export type TutorEvent =
  | { type: "text"; text: string }
  | { type: "action"; action: AgentAction }
  | { type: "status"; text: string }
  | { type: "error"; kind: TutorErrorKind; message: string };

export type TutorContext = {
  mode: "interview" | "normal";
  lesson?: { ref: LessonRef; title: string; objective: string };
  recent: ConversationEntry[];
};

export type TutorStatus = {
  apiKeyWasSet: boolean;
  authTokenWasSet: boolean;
  lastApiKeySource: string | null;
};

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
  lessonsCompletedLast14: number;
  currentCourse: { id: string; title: string; done: number; total: number; idleDays: number | null } | null;
  planWeek: { week: number; total: number } | null;
  dailyMinutes: number;
  lastCompleted: { ref: LessonRef; title: string; completedAt: string } | null;
};
