import { enginePreferenceSchema } from "@tino/core";
import type { EnginePreferenceResponse, EnginesResponse, ModelConfig } from "@tino/core";
import { Router } from "express";
import { createProviderStatusReader } from "../config/provider-login-status.ts";
import { createEngineCatalog } from "../config/engine-catalog.ts";
import { enginePreferenceStore } from "../config/engine-preference.ts";
import { HttpError } from "../http/http-error.ts";
import { parseInput } from "../http/parse-input.ts";

export function engineRoutes(
  models: ModelConfig,
  storage: { file: string; vaultDir: string },
  getPath = () => process.env.PATH,
): Router {
  const { claudeModels, codexModels, catalogPreference } = createEngineCatalog(models);
  const readCodexStatus = createProviderStatusReader("codex", getPath);
  const readClaudeStatus = createProviderStatusReader("claude", getPath);
  const store = enginePreferenceStore(storage);

  const router = Router();
  router.get("/api/engines/preference", async (_req, res) => {
    const saved = await store.read();
    const body: EnginePreferenceResponse = { preference: saved ? catalogPreference(saved) : null };
    res.set("Cache-Control", "no-store").json(body);
  });
  router.post("/api/engines/preference", async (req, res) => {
    const preference = catalogPreference(parseInput(enginePreferenceSchema, req.body));
    if (!preference) {
      throw new HttpError(400, "invalid_input", "Modelo ou esforço indisponível no catálogo do motor.");
    }
    await store.write(preference);
    const body: EnginePreferenceResponse = { preference };
    res.set("Cache-Control", "no-store").json(body);
  });
  router.get("/api/engines", async (_req, res) => {
    const [codex, claude] = await Promise.all([readCodexStatus(), readClaudeStatus()]);
    const body: EnginesResponse = {
      engines: [
        { id: "claude", name: "Claude", status: claude.installed ? "available" : "not_installed", loginStatus: claude.loginStatus, models: claudeModels },
        { id: "codex", name: "Codex", status: codex.installed ? "installed" : "not_installed", loginStatus: codex.loginStatus, models: codexModels },
      ],
    };
    res.set("Cache-Control", "no-store").json(body);
  });
  return router;
}
