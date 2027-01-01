import { backupIdSchema } from "@tino/core";
import type { LanguagePreference } from "@tino/core";
import type { createBackups } from "@tino/vault";
import { Router } from "express";
import { HttpError } from "../http/http-error.ts";
import { parseInput } from "../http/parse-input.ts";
import { serverMessagesFor } from "../messages.ts";
import type { createSerialQueue } from "../queue/serial-queue.ts";

interface BackupDeps {
  backups: ReturnType<typeof createBackups>;
  serialize: ReturnType<typeof createSerialQueue>;
  log: (error: unknown) => void;
  language?: LanguagePreference;
}

export function backupRoutes({ backups, serialize, log, language }: BackupDeps): Router {
  const router = Router();
  router.get("/api/backups", async (_req, res) => {
    res.set("Cache-Control", "no-store").json({ backups: await backups.list(), error: backups.error() });
  });
  router.post("/api/backups/:id/restore", async (req, res) => {
    const t = await serverMessagesFor(language);
    const id = parseInput(backupIdSchema, req.params.id, t.invalidInput);
    // Na fila das gravações: nada escreve nos estudos enquanto os arquivos voltam.
    const found = await serialize(() => backups.restore(id)).catch((error: unknown) => {
      log(error);
      throw new HttpError(500, "internal", t.restoreFailed);
    });
    if (!found) throw new HttpError(404, "not_found", t.backupNotFound);
    res.status(204).end();
  });
  return router;
}
