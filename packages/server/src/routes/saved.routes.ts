import { applySavedUpdate, newSavedItem, saveRequestSchema, savedIdSchema, savedLinkUrl } from "@tino/core";
import type { SavedResponse, VaultPort } from "@tino/core";
import { Router } from "express";
import { HttpError } from "../http/http-error.ts";
import { parseInput } from "../http/parse-input.ts";

export function savedRoutes(deps: {
  vault: VaultPort;
  now: () => Date;
  serialize: <T>(task: () => Promise<T>) => Promise<T>;
  fetchTitle: (url: string) => Promise<string | null>;
}): Router {
  const { vault, now, serialize, fetchTitle } = deps;
  const router = Router();
  router.post("/api/saved", async (req, res) => {
    const { text } = parseInput(saveRequestSchema, req.body);
    const url = savedLinkUrl(text);
    const pageTitle = url === null ? null : await fetchTitle(url);
    const item = await serialize(() => vault.addSaved(newSavedItem({ text, pageTitle, now: now() })));
    const body: SavedResponse = { item };
    res.status(201).json(body);
  });
  router.post("/api/saved/:id/discard", async (req, res) => {
    const id = parseInput(savedIdSchema, req.params.id);
    await serialize(async () => {
      const item = (await vault.listSaved()).find((candidate) => candidate.id === id);
      if (item === undefined) throw new HttpError(404, "not_found", "Guardado não encontrado.");
      const next = applySavedUpdate(item, { status: "discarded" }, now());
      if (!next.ok) throw new HttpError(409, "conflict", next.error[0]?.message ?? "O guardado já foi resolvido.");
      await vault.writeSaved(next.value);
    });
    res.status(204).end();
  });
  return router;
}
