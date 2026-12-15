import type { LanguagePreference } from "@tino/core";
import { applySavedUpdate, newSavedItem, saveRequestSchema, savedIdSchema, savedLinkUrl } from "@tino/core";
import type { SavedItem, SavedResponse, VaultPort } from "@tino/core";
import { Router } from "express";
import { HttpError } from "../http/http-error.ts";
import { parseInput } from "../http/parse-input.ts";
import { serverMessagesFor } from "../messages.ts";

export function savedRoutes(deps: {
  vault: VaultPort;
  now: () => Date;
  serialize: <T>(task: () => Promise<T>) => Promise<T>;
  fetchTitle: (url: string) => Promise<string | null>;
  log: (message: string) => void;
  language?: LanguagePreference;
}): Router {
  const { vault, now, serialize, fetchTitle, log } = deps;
  const router = Router();

  // O guardado já está gravado; se a busca falhar, fica o host e o caminho. Só preenche se ninguém renomeou nem resolveu nesse meio-tempo.
  async function fillTitle(item: SavedItem, url: string): Promise<void> {
    const title = await fetchTitle(url);
    if (title === null) return;
    await serialize(async () => {
      const current = await vault.readSaved(item.id);
      if (current?.status !== "open" || current.title !== item.title) return;
      const next = applySavedUpdate(current, { title }, now());
      if (next.ok) await vault.writeSaved(next.value);
    });
  }

  router.post("/api/saved", async (req, res) => {
    const t = await serverMessagesFor(deps.language);
    const { text } = parseInput(saveRequestSchema, req.body, t.invalidInput);
    const url = savedLinkUrl(text);
    const item = await serialize(() => vault.addSaved(newSavedItem({ text, pageTitle: null, now: now() })));
    if (url !== null) fillTitle(item, url).catch((err: unknown) => log(`título do guardado falhou: ${err instanceof Error ? err.message : String(err)}`));
    const body: SavedResponse = { item };
    res.status(201).json(body);
  });
  router.post("/api/saved/:id/discard", async (req, res) => {
    const t = await serverMessagesFor(deps.language);
    const id = parseInput(savedIdSchema, req.params.id, t.invalidInput);
    await serialize(async () => {
      const item = await vault.readSaved(id);
      if (item === null) throw new HttpError(404, "not_found", t.savedNotFound);
      if (item.status !== "open") throw new HttpError(409, "conflict", t.savedAlreadyResolved);
      const next = applySavedUpdate(item, { status: "discarded" }, now());
      if (!next.ok) throw new Error(`Descarte de guardado aberto falhou: ${next.error[0]?.message ?? "sem detalhe"}`);
      await vault.writeSaved(next.value);
    });
    res.status(204).end();
  });
  return router;
}
