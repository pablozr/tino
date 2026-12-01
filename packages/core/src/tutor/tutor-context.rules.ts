import type { ConversationEntry } from "../conversation/conversation.types.ts";
import type { SavedItem } from "../saved/saved.types.ts";
import type { TutorContext } from "./tutor.types.ts";

const MAX_SAVED_OPEN = 8;

export function buildTutorContext(input: {
  profileExists: boolean;
  lesson?: TutorContext["lesson"];
  recent: ConversationEntry[];
  limit?: number;
  saved?: SavedItem[];
  savedId?: string;
}): TutorContext {
  const { profileExists, lesson, recent, limit = 12, saved = [], savedId } = input;
  const open = saved.filter((item) => item.status === "open");
  const savedFocus = savedId ? open.find((item) => item.id === savedId) : undefined;
  const savedOpen = open
    .filter((item) => item !== savedFocus)
    .sort((a, b) => b.savedAt.localeCompare(a.savedAt))
    .slice(0, MAX_SAVED_OPEN);
  return {
    mode: profileExists ? "normal" : "interview",
    ...(lesson ? { lesson } : {}),
    recent: limit > 0 ? recent.slice(-limit) : [],
    ...(savedFocus ? { savedFocus } : {}),
    ...(savedOpen.length > 0 ? { savedOpen } : {}),
  };
}
