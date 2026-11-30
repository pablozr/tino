import { toLocalDate } from "@tino/core";
import type { ConversationResponse, VaultPort } from "@tino/core";
import { Router } from "express";

export function conversationRoutes(deps: { vault: VaultPort; now: () => Date }): Router {
  const router = Router();
  router.get("/api/conversation", async (_req, res) => {
    const body: ConversationResponse = { entries: await deps.vault.readConversation(toLocalDate(deps.now())) };
    res.json(body);
  });
  return router;
}
