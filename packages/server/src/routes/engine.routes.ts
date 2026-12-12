import { enginePreferenceSchema } from "@tino/core";
import type { EnginePreferenceResponse, EnginesResponse, ModelConfig } from "@tino/core";
import { Router } from "express";
import { z } from "zod";
import { createProviderStatusReader } from "../config/provider-login-status.ts";
import { enginePreferenceStore } from "../config/engine-preference.ts";
import { HttpError } from "../http/http-error.ts";
import { parseInput } from "../http/parse-input.ts";

const efforts: EnginesResponse["engines"][number]["models"][number]["efforts"] = ["default", "low", "medium", "high"];
export const codexModels = [
  { id: "gpt-6.2-sol", efforts },
  { id: "gpt-6.2-astra", efforts },
];

// ?fresh=1: o botão "Conferir login" lê o status de novo em vez de usar o cache de 5 s (card 249).
const enginesQuerySchema = z.object({ fresh: z.literal("1").optional() });

// IDs fixos para o seletor da assinatura Claude. A configuração dos papéis conserva seus aliases.
const claudeModelAliases = new Map([
  ["haiku", "claude-haiku-5-5"],
  ["sonnet", "claude-sonnet-5-5"],
  ["opus", "claude-opus-5-5"],
  ["fable", "claude-fable-5-2"],
]);

function claudeCatalogId(id: string): string {
  return claudeModelAliases.get(id) ?? id;
}

export function engineRoutes(
  models: ModelConfig,
  storage: { file: string; vaultDir: string },
  getPath = () => process.env.PATH,
  resolveCodexPilotHome?: () => Promise<string | null>,
): Router {
  // A rota oferece um subconjunto estável de níveis para o seletor.
  const defaultEffort: typeof efforts = ["default"];
  const claudeIds = new Set([models.chat, ...Object.values(models)].map(claudeCatalogId));
  const claudeModels = [...claudeIds].map((id) => ({
    id,
    // Só ofereça esforço adicional para o modelo já suportado pelo seletor.
    efforts: id === "claude-sonnet-5-5" ? efforts : defaultEffort,
  }));
  const readCodexStatus = createProviderStatusReader("codex", getPath);
  const readCodexPilotStatus = resolveCodexPilotHome && createProviderStatusReader("codex", getPath, resolveCodexPilotHome);
  const readClaudeStatus = createProviderStatusReader("claude", getPath);
  const store = enginePreferenceStore(storage);
  function catalogPreference(choice: NonNullable<EnginePreferenceResponse["preference"]>): EnginePreferenceResponse["preference"] {
    const catalog = choice.engineId === "claude" ? claudeModels : codexModels;
    const modelId = choice.engineId === "claude" ? claudeCatalogId(choice.modelId) : choice.modelId;
    if (!catalog.some(({ id, efforts }) => id === modelId && efforts.includes(choice.effort))) return null;
    return { ...choice, modelId };
  }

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
  router.get("/api/engines", async (req, res) => {
    const fresh = parseInput(enginesQuerySchema, { fresh: req.query.fresh }).fresh === "1";
    const saved = readCodexPilotStatus ? await store.read() : null;
    const status = saved?.engineId === "codex" && catalogPreference(saved) ? readCodexPilotStatus ?? readCodexStatus : readCodexStatus;
    const [codex, claude] = await Promise.all([status(fresh), readClaudeStatus(fresh)]);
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
