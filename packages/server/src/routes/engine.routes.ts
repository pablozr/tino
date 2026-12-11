import { enginePreferenceSchema } from "@tino/core";
import type { EnginePreferenceResponse, EnginesResponse, ModelConfig } from "@tino/core";
import { Router } from "express";
import { createProviderStatusReader } from "../config/provider-login-status.ts";
import { enginePreferenceStore } from "../config/engine-preference.ts";
import { HttpError } from "../http/http-error.ts";
import { parseInput } from "../http/parse-input.ts";

export function engineRoutes(
  models: ModelConfig,
  storage: { file: string; vaultDir: string },
  getPath = () => process.env.PATH,
): Router {
  // A rota oferece um subconjunto estável de níveis para o seletor.
  const efforts: EnginesResponse["engines"][number]["models"][number]["efforts"] = ["default", "low", "medium", "high"];
  const defaultEffort: typeof efforts = ["default"];
  const claudeModels = [...new Set([models.chat, ...Object.values(models)])].map((id) => ({
    id,
    // Aliases sem versão fixa e IDs fora do catálogo podem resolver para modelos com outros níveis.
    efforts: id === "claude-sonnet-5-5" ? efforts : defaultEffort,
  }));
  const codexModels = [
    { id: "gpt-6.2-sol", efforts },
    { id: "gpt-6.2-astra", efforts },
  ];
  const readCodexStatus = createProviderStatusReader("codex", getPath);
  const readClaudeStatus = createProviderStatusReader("claude", getPath);
  const store = enginePreferenceStore(storage);
  function isInCatalog(choice: NonNullable<EnginePreferenceResponse["preference"]>) {
    const catalog = choice.engineId === "claude" ? claudeModels : codexModels;
    return catalog.some(({ id, efforts }) => id === choice.modelId && efforts.includes(choice.effort));
  }

  const router = Router();
  router.get("/api/engines/preference", async (_req, res) => {
    const saved = await store.read();
    const body: EnginePreferenceResponse = { preference: saved && isInCatalog(saved) ? saved : null };
    res.set("Cache-Control", "no-store").json(body);
  });
  router.post("/api/engines/preference", async (req, res) => {
    const preference = parseInput(enginePreferenceSchema, req.body);
    if (!isInCatalog(preference)) {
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
        { id: "claude", name: "Claude", status: "available", loginStatus: claude.loginStatus, models: claudeModels },
        { id: "codex", name: "Codex", status: codex.installed ? "installed" : "not_installed", loginStatus: codex.loginStatus, models: codexModels },
      ],
    };
    res.set("Cache-Control", "no-store").json(body);
  });
  return router;
}
