import type { LanguagePreference } from "@tino/core";
import { chatRequestSchema, modelNameSchema, stopChatRequestSchema } from "@tino/core";
import type { ChatStreamEvent, RunningTurn, TutorPort, VaultPort } from "@tino/core";
import { Router } from "express";
import type { createEngineCatalog } from "../config/engine-catalog.ts";
import type { enginePreferenceStore } from "../config/engine-preference.ts";
import { HttpError } from "../http/http-error.ts";
import { openNdjson } from "../http/ndjson.ts";
import { parseInput } from "../http/parse-input.ts";
import { serverMessagesFor } from "../messages.ts";
import type { createRunningWork } from "../queue/running-work.ts";
import { runChatTurn } from "../usecases/chat-turn.ts";

export function chatRoutes(deps: {
  vault: VaultPort;
  tutor: TutorPort;
  /** Um turno por conversa: a chave é o id do curso, ou vazia na conversa geral. */
  turns: ReturnType<typeof createRunningWork<RunningTurn>>;
  now: () => Date;
  log: (message: string) => void;
  chatPreference?: { store: ReturnType<typeof enginePreferenceStore>; catalog: ReturnType<typeof createEngineCatalog> };
  language?: LanguagePreference;
}): Router {
  const { vault, tutor, turns, now, log, chatPreference } = deps;
  const router = Router();
  router.post("/api/chat", async (req, res) => {
    const t = await serverMessagesFor(deps.language);
    const request = parseInput(chatRequestSchema, req.body, t.invalidInput);
    const courseId = request.context?.courseId;
    if (courseId) {
      // Depois de openNdjson não dá mais para responder 404.
      const course = await vault.readCourse(courseId);
      if (!course.ok) throw new HttpError(404, "not_found", t.courseNotFound(courseId));
    }
    const turn: RunningTurn = { message: request.message, startedAt: now().toISOString(), status: null };
    const ran = await turns.run(courseId ?? "", turn, async (signal) => {
      // Aberta só no primeiro evento: se nem a pergunta pôde ser gravada, a resposta ainda é um erro comum, e a tela devolve o texto.
      let stream: ReturnType<typeof openNdjson> | undefined;
      const send = (event: ChatStreamEvent) => {
        if (event.type === "status") turn.status = event.text;
        else if (event.type === "text" || event.type === "text_delta") turn.status = null;
        stream ??= openNdjson(res);
        stream.send(event);
      };
      try {
        const saved = await chatPreference?.store.read().catch((error: unknown) => {
          log(error instanceof Error ? error.message : String(error));
          return null;
        });
        const choice = saved?.engineId === "claude" ? await chatPreference?.catalog.catalogPreference(saved) : null;
        const model = modelNameSchema.safeParse(choice?.modelId);
        const modelChoice = choice && model.success ? { model: model.data, effort: choice.effort } : undefined;
        await runChatTurn({
          vault, tutor, req: request, signal, send, now,
          modelChoice, reportModel: chatPreference !== undefined, language: deps.language, log,
        });
        stream ??= openNdjson(res);
      } catch (err) {
        if (!stream) throw err;
        // Depois dos cabeçalhos não dá mais para mudar o status: o erro vira uma linha do stream.
        log(err instanceof Error ? (err.stack ?? err.message) : String(err));
        stream.send({ type: "error", kind: "unknown", message: t.internalError });
      } finally {
        stream?.end();
      }
    });
    if (!ran) throw new HttpError(409, "conflict", t.chatRunning);
  });

  // Parar é um pedido, e não a conexão fechada. Responde depois de o parcial estar gravado; sem turno, não faz nada.
  router.post("/api/chat/stop", async (req, res) => {
    const t = await serverMessagesFor(deps.language);
    const { courseId } = parseInput(stopChatRequestSchema, req.body, t.invalidInput);
    await turns.stop(courseId ?? "");
    res.status(204).end();
  });
  return router;
}
