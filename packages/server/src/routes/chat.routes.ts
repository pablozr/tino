import type { LanguagePreference } from "@tino/core";
import { chatRequestSchema, modelNameSchema } from "@tino/core";
import type { TutorPort, VaultPort } from "@tino/core";
import { Router } from "express";
import type { createEngineCatalog } from "../config/engine-catalog.ts";
import type { enginePreferenceStore } from "../config/engine-preference.ts";
import { HttpError } from "../http/http-error.ts";
import { openNdjson } from "../http/ndjson.ts";
import { parseInput } from "../http/parse-input.ts";
import { localizeChatStatus } from "../chat-status.ts";
import { currentLanguage, serverMessagesFor } from "../messages.ts";
import { runChatTurn } from "../usecases/chat-turn.ts";

export function chatRoutes(deps: {
  vault: VaultPort;
  tutor: TutorPort;
  now: () => Date;
  log: (message: string) => void;
  chatPreference?: { store: ReturnType<typeof enginePreferenceStore>; catalog: ReturnType<typeof createEngineCatalog> };
  language?: LanguagePreference;
}): Router {
  const { vault, tutor, now, log, chatPreference } = deps;
  const router = Router();
  router.post("/api/chat", async (req, res) => {
    const t = await serverMessagesFor(deps.language);
    const language = await currentLanguage(deps.language);
    const request = parseInput(chatRequestSchema, req.body, t.invalidInput);
    const courseId = request.context?.courseId;
    if (courseId) {
      // Depois de openNdjson não dá mais para responder 404.
      const course = await vault.readCourse(courseId);
      if (!course.ok) throw new HttpError(404, "not_found", t.courseNotFound(courseId));
    }
    const stream = openNdjson(res);
    try {
      const saved = await chatPreference?.store.read().catch((error: unknown) => {
        log(error instanceof Error ? error.message : String(error));
        return null;
      });
      const choice = saved?.engineId === "claude" ? chatPreference?.catalog.catalogPreference(saved) : null;
      const model = modelNameSchema.safeParse(choice?.modelId);
      const modelChoice = choice && model.success ? { model: model.data, effort: choice.effort } : undefined;
      await runChatTurn({
        vault, tutor, req: request, signal: stream.signal, now,
        send: (ev) => stream.send(ev.type === "status" ? { ...ev, text: localizeChatStatus(ev.text, language) } : ev),
        modelChoice, reportModel: chatPreference !== undefined, language: deps.language,
      });
    } catch (err) {
      // Depois dos cabeçalhos não dá mais para mudar o status: o erro vira uma linha do stream.
      log(err instanceof Error ? (err.stack ?? err.message) : String(err));
      stream.send({ type: "error", kind: "unknown", message: t.internalError });
    } finally {
      stream.end();
    }
  });
  return router;
}
