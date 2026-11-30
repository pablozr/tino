import type { ConversationEntry } from "../conversation/conversation.types.ts";
import type { TutorContext } from "./tutor.types.ts";

export function buildTutorContext(input: {
  profileExists: boolean;
  lesson?: TutorContext["lesson"];
  recent: ConversationEntry[];
  limit?: number;
}): TutorContext {
  const { profileExists, lesson, recent, limit = 12 } = input;
  return {
    mode: profileExists ? "normal" : "interview",
    ...(lesson ? { lesson } : {}),
    recent: limit > 0 ? recent.slice(-limit) : [],
  };
}
