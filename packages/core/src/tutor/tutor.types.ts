import type { AgentAction, ConversationEntry } from "../conversation/conversation.types.ts";
import type { LessonRef } from "../lesson/lesson.types.ts";
import type { TutorErrorKind } from "../session/session.types.ts";

export type { TutorErrorKind };

export type TutorEvent =
  | { type: "text"; text: string }
  | { type: "action"; action: AgentAction }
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
