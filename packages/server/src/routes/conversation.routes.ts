import type { LanguagePreference } from "@tino/core";
import { courseIdSchema, toLocalDate } from "@tino/core";
import type { ConversationEntry, ConversationResponse, RunningTurn, VaultPort } from "@tino/core";
import { Router } from "express";
import { HttpError } from "../http/http-error.ts";
import { parseInput } from "../http/parse-input.ts";
import { localizeConversationEntry } from "../conversation-messages.ts";
import { currentLanguage, serverMessagesFor } from "../messages.ts";
import type { createRunningWork } from "../queue/running-work.ts";

export function conversationRoutes(deps: { vault: VaultPort; turns: ReturnType<typeof createRunningWork<RunningTurn>>; now: () => Date; language?: LanguagePreference }): Router {
  const router = Router();
  const respond = async (key: string, read: () => Promise<ConversationEntry[]>): Promise<ConversationResponse> => {
    const language = await currentLanguage(deps.language);
    // Antes e depois de ler: o turno que termina no meio da leitura não pode parecer interrompido, nem o que começa.
    const before = deps.turns.get(key);
    const entries = await read();
    return { entries: entries.map((entry) => localizeConversationEntry(entry, language)), running: before ?? deps.turns.get(key) };
  };

  router.get("/api/conversation", async (_req, res) => {
    res.json(await respond("", () => deps.vault.readConversation(toLocalDate(deps.now()))));
  });
  router.get("/api/courses/:course/conversation", async (req, res) => {
    const t = await serverMessagesFor(deps.language);
    const courseId = parseInput(courseIdSchema, req.params.course, t.invalidInput);
    const course = await deps.vault.readCourse(courseId);
    if (!course.ok) throw new HttpError(404, "not_found", t.courseNotFound(courseId));
    res.json(await respond(courseId, () => deps.vault.readCourseConversation(courseId)));
  });
  return router;
}
