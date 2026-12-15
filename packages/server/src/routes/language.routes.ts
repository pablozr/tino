import { languagePreferenceSchema } from "@tino/core";
import { Router } from "express";
import type { createLanguagePreference } from "../config/language-preference.ts";
import { HttpError } from "../http/http-error.ts";
import { parseInput } from "../http/parse-input.ts";
import { serverMessagesFor } from "../messages.ts";

export function languageRoutes(preference: ReturnType<typeof createLanguagePreference>): Router {
  const router = Router();
  router.get("/api/language", async (_req, res) => {
    res.set("Cache-Control", "no-store").json({ language: await preference.current() });
  });
  router.post("/api/language", async (req, res) => {
    const t = await serverMessagesFor(preference);
    if (!preference.enabled) throw new HttpError(404, "not_found", t.languageChoiceUnavailable);
    const { language } = parseInput(languagePreferenceSchema, req.body, t.invalidInput);
    await preference.save(language);
    res.set("Cache-Control", "no-store").json({ language });
  });
  return router;
}
