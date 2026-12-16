import { enginePreferenceSchema } from "@tino/core";
import type { EnginePreferenceResponse, EnginesResponse, LanguagePreference, ModelConfig } from "@tino/core";
import { Router } from "express";
import { z } from "zod";
import { createProviderStatusReader } from "../config/provider-login-status.ts";
import { codexPilotLoginCommand, codexPilotProfile } from "../config/codex-pilot.ts";
import { createEngineCatalog } from "../config/engine-catalog.ts";
import { enginePreferenceStore } from "../config/engine-preference.ts";
import { HttpError } from "../http/http-error.ts";
import { parseInput } from "../http/parse-input.ts";
import { serverMessagesFor } from "../messages.ts";

// ?fresh=1: o botão "Conferir login" lê o status de novo em vez de usar o cache de 5 s (card 249).
const enginesQuerySchema = z.object({ fresh: z.literal("1").optional() });

export function engineRoutes(
  models: ModelConfig,
  storage: { file: string; vaultDir: string },
  getPath = () => process.env.PATH,
  resolveCodexPilotHome?: () => Promise<string | null>,
  language?: LanguagePreference,
): Router {
  const { claudeModels, codexModels, catalogPreference } = createEngineCatalog(models);
  const readCodexStatus = createProviderStatusReader("codex", getPath);
  const readCodexPilotStatus = resolveCodexPilotHome && createProviderStatusReader("codex", getPath, resolveCodexPilotHome);
  const readClaudeStatus = createProviderStatusReader("claude", getPath);
  const store = enginePreferenceStore(storage);

  const router = Router();
  router.get("/api/engines/preference", async (_req, res) => {
    const saved = await store.read();
    const body: EnginePreferenceResponse = { preference: saved ? catalogPreference(saved) : null };
    res.set("Cache-Control", "no-store").json(body);
  });
  router.post("/api/engines/preference", async (req, res) => {
    const t = await serverMessagesFor(language);
    const preference = catalogPreference(parseInput(enginePreferenceSchema, req.body, t.invalidInput));
    if (!preference) {
      throw new HttpError(400, "invalid_input", t.modelUnavailable);
    }
    await store.write(preference);
    const body: EnginePreferenceResponse = { preference };
    res.set("Cache-Control", "no-store").json(body);
  });
  router.get("/api/engines", async (req, res) => {
    const t = await serverMessagesFor(language);
    const fresh = parseInput(enginesQuerySchema, { fresh: req.query.fresh }, t.invalidInput).fresh === "1";
    const status = readCodexPilotStatus ?? readCodexStatus;
    const [codex, claude] = await Promise.all([status(fresh), readClaudeStatus(fresh)]);
    const loginCommand = codexPilotLoginCommand(codexPilotProfile(storage.file));
    const body: EnginesResponse = {
      engines: [
        { id: "claude", name: "Claude", status: claude.installed ? "available" : "not_installed", loginStatus: claude.loginStatus, models: claudeModels },
        { id: "codex", name: "Codex", status: codex.installed ? "installed" : "not_installed", loginStatus: codex.loginStatus, pilot: false, loginCommand, models: codexModels },
      ],
    };
    res.set("Cache-Control", "no-store").json(body);
  });
  return router;
}
