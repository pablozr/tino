import type { LanguagePreference } from "@tino/core";
import { courseIdSchema, toLocalDate } from "@tino/core";
import type { ConversationResponse, VaultPort } from "@tino/core";
import { Router } from "express";
import { HttpError } from "../http/http-error.ts";
import { parseInput } from "../http/parse-input.ts";
import { serverMessagesFor } from "../messages.ts";

export function conversationRoutes(deps: { vault: VaultPort; now: () => Date; language?: LanguagePreference }): Router {
  const router = Router();
  router.get("/api/conversation", async (_req, res) => {
    const body: ConversationResponse = { entries: await deps.vault.readConversation(toLocalDate(deps.now())) };
    res.json(body);
  });
  router.get("/api/courses/:course/conversation", async (req, res) => {
    const t = await serverMessagesFor(deps.language);
    const courseId = parseInput(courseIdSchema, req.params.course, t.invalidInput);
    const course = await deps.vault.readCourse(courseId);
    if (!course.ok) throw new HttpError(404, "not_found", t.courseNotFound(courseId));
    const body: ConversationResponse = { entries: await deps.vault.readCourseConversation(courseId) };
    res.json(body);
  });
  return router;
}
