import { enginePreferenceSchema, selectorEngineIdSchema } from "@tino/core";
import type { EnginePreferenceResponse, EnginesResponse, EngineUpdatesResponse, LanguagePreference } from "@tino/core";
import { Router } from "express";
import { z } from "zod";
import type { createCliUpdates } from "../config/cli-updates.ts";
import { createProviderStatusReader } from "../config/provider-login-status.ts";
import { codexPilotLoginCommand, codexPilotProfile } from "../config/codex-pilot.ts";
import type { createEngineCatalog } from "../config/engine-catalog.ts";
import { enginePreferenceStore } from "../config/engine-preference.ts";
import { HttpError } from "../http/http-error.ts";
import { parseInput } from "../http/parse-input.ts";
import { serverMessagesFor } from "../messages.ts";

// ?fresh=1: o botão "Conferir login" lê o status de novo em vez de usar o cache de 5 s (card 249).
const enginesQuerySchema = z.object({ fresh: z.literal("1").optional() });
const engineUpdateSchema = z.strictObject({ engineId: selectorEngineIdSchema });

export function engineRoutes(
  catalog: ReturnType<typeof createEngineCatalog>,
  storage: { file: string; vaultDir: string },
  getPath = () => process.env.PATH,
  resolveCodexPilotHome?: () => Promise<string | null>,
  language?: LanguagePreference,
  cliUpdates?: ReturnType<typeof createCliUpdates>,
): Router {
  const readCodexStatus = createProviderStatusReader("codex", getPath);
  const readCodexPilotStatus = resolveCodexPilotHome && createProviderStatusReader("codex", getPath, resolveCodexPilotHome);
  const readClaudeStatus = createProviderStatusReader("claude", getPath);
  const store = enginePreferenceStore(storage);
  const loginCommand = codexPilotLoginCommand(codexPilotProfile(storage.file));

  const router = Router();
  router.get("/api/engines/preference", async (_req, res) => {
    const saved = await store.read();
    const body: EnginePreferenceResponse = { preference: saved ? await catalog.catalogPreference(saved) : null };
    res.set("Cache-Control", "no-store").json(body);
  });
  router.post("/api/engines/preference", async (req, res) => {
    const t = await serverMessagesFor(language);
    const preference = await catalog.catalogPreference(parseInput(enginePreferenceSchema, req.body, t.invalidInput));
    if (!preference) {
      throw new HttpError(400, "invalid_input", t.modelUnavailable);
    }
    await store.write(preference);
    const body: EnginePreferenceResponse = { preference };
    res.set("Cache-Control", "no-store").json(body);
  });
  router.get("/api/engines/updates", async (_req, res) => {
    const body: EngineUpdatesResponse = { updates: (await cliUpdates?.list()) ?? [] };
    res.set("Cache-Control", "no-store").json(body);
  });
  router.post("/api/engines/updates", async (req, res) => {
    const t = await serverMessagesFor(language);
    const { engineId } = parseInput(engineUpdateSchema, req.body, t.invalidInput);
    if (!cliUpdates || !(await cliUpdates.update(engineId))) throw new HttpError(502, "upstream_failed", t.engineUpdateFailed);
    // A CLI nova pode trazer modelos novos: o seletor relê a lista já atualizada.
    await (engineId === "claude" ? catalog.claudeModels(true) : catalog.codexModels(true));
    const body: EngineUpdatesResponse = { updates: await cliUpdates.list() };
    res.set("Cache-Control", "no-store").json(body);
  });
  router.get("/api/engines", async (req, res) => {
    const t = await serverMessagesFor(language);
    const fresh = parseInput(enginesQuerySchema, { fresh: req.query.fresh }, t.invalidInput).fresh === "1";
    const status = readCodexPilotStatus ?? readCodexStatus;
    const [codex, claude, claudeModels, codexModels] = await Promise.all([
      status(fresh), readClaudeStatus(fresh), catalog.claudeModels(fresh), catalog.codexModels(fresh),
    ]);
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
