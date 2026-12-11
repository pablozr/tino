import type { HealthResponse, IndexPort, ModelConfig, TutorPort } from "@tino/core";
import { Router } from "express";

/** Só booleanos e o rótulo da origem da chave: nenhum valor do ambiente sai daqui. */
export function healthRoutes(deps: { tutor: TutorPort; index: IndexPort; models: ModelConfig; startedAt: string; vaultHash: string }): Router {
  const router = Router();
  router.get("/health", (_req, res) => {
    const status = deps.tutor.status();
    const body: HealthResponse = {
      app: "tino",
      ok: true,
      pid: process.pid,
      vaultHash: deps.vaultHash,
      startedAt: deps.startedAt,
      env: { apiKeyWasSet: status.apiKeyWasSet, authTokenWasSet: status.authTokenWasSet },
      tutor: { lastApiKeySource: status.lastApiKeySource },
      index: deps.index.status(),
      models: deps.models,
    };
    res.json(body);
  });
  return router;
}
