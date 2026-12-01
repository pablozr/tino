import { courseIdSchema, toLocalDate } from "@tino/core";
import type { ConversationResponse, VaultPort } from "@tino/core";
import { Router } from "express";
import { HttpError } from "../http/http-error.ts";
import { parseInput } from "../http/parse-input.ts";

export function conversationRoutes(deps: { vault: VaultPort; now: () => Date }): Router {
  const router = Router();
  router.get("/api/conversation", async (_req, res) => {
    const body: ConversationResponse = { entries: await deps.vault.readConversation(toLocalDate(deps.now())) };
    res.json(body);
  });
  router.get("/api/courses/:course/conversation", async (req, res) => {
    const courseId = parseInput(courseIdSchema, req.params.course);
    const course = await deps.vault.readCourse(courseId);
    if (!course.ok) throw new HttpError(404, "not_found", course.error.message);
    const body: ConversationResponse = { entries: await deps.vault.readCourseConversation(courseId) };
    res.json(body);
  });
  return router;
}
