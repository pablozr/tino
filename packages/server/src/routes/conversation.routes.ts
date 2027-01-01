import type { LanguagePreference } from "@tino/core";
import { courseIdSchema, toLocalDate } from "@tino/core";
import type { ConversationResponse, VaultPort } from "@tino/core";
import { Router } from "express";
import { HttpError } from "../http/http-error.ts";
import { parseInput } from "../http/parse-input.ts";
import { localizeConversationEntry } from "../conversation-messages.ts";
import { currentLanguage, serverMessagesFor } from "../messages.ts";
import { isAnswering } from "../usecases/chat-turn.ts";

export function conversationRoutes(deps: { vault: VaultPort; now: () => Date; language?: LanguagePreference }): Router {
  const router = Router();
  router.get("/api/conversation", async (_req, res) => {
    const language = await currentLanguage(deps.language);
    // Lido antes e depois: um turno que acaba ou começa durante a leitura não pode parecer pergunta abandonada.
    const before = isAnswering(deps.vault);
    const entries = await deps.vault.readConversation(toLocalDate(deps.now()));
    const answering = before || isAnswering(deps.vault);
    const body: ConversationResponse = { entries: entries.map((entry) => localizeConversationEntry(entry, language)), ...(answering ? { answering } : {}) };
    res.json(body);
  });
  router.get("/api/courses/:course/conversation", async (req, res) => {
    const t = await serverMessagesFor(deps.language);
    const courseId = parseInput(courseIdSchema, req.params.course, t.invalidInput);
    const course = await deps.vault.readCourse(courseId);
    if (!course.ok) throw new HttpError(404, "not_found", t.courseNotFound(courseId));
    const language = await currentLanguage(deps.language);
    const before = isAnswering(deps.vault, courseId);
    const entries = await deps.vault.readCourseConversation(courseId);
    const answering = before || isAnswering(deps.vault, courseId);
    const body: ConversationResponse = { entries: entries.map((entry) => localizeConversationEntry(entry, language)), ...(answering ? { answering } : {}) };
    res.json(body);
  });
  return router;
}
