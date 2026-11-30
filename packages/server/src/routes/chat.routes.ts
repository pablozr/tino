import { chatRequestSchema } from "@tino/core";
import type { TutorPort, VaultPort } from "@tino/core";
import { Router } from "express";
import { openNdjson } from "../http/ndjson.ts";
import { parseInput } from "../http/parse-input.ts";
import { runChatTurn } from "../usecases/chat-turn.ts";

export function chatRoutes(deps: { vault: VaultPort; tutor: TutorPort; now: () => Date; log: (message: string) => void }): Router {
  const { vault, tutor, now, log } = deps;
  const router = Router();
  router.post("/api/chat", async (req, res) => {
    const request = parseInput(chatRequestSchema, req.body);
    const stream = openNdjson(res);
    try {
      await runChatTurn({ vault, tutor, req: request, signal: stream.signal, send: stream.send, now });
    } catch (err) {
      // Depois dos cabeçalhos não dá mais para mudar o status: o erro vira uma linha do stream.
      log(err instanceof Error ? (err.stack ?? err.message) : String(err));
      stream.send({ type: "error", kind: "unknown", message: "erro interno" });
    } finally {
      stream.end();
    }
  });
  return router;
}
