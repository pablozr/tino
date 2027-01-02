import { backupIdSchema } from "@tino/core";
import type { LanguagePreference } from "@tino/core";
import { RestoreError } from "@tino/vault";
import type { createBackups } from "@tino/vault";
import { Router } from "express";
import { HttpError } from "../http/http-error.ts";
import { parseInput } from "../http/parse-input.ts";
import { serverMessagesFor } from "../messages.ts";
import type { createSerialQueue } from "../queue/serial-queue.ts";

interface BackupDeps {
  backups: ReturnType<typeof createBackups>;
  serialize: ReturnType<typeof createSerialQueue>;
  ensureToday: { ensure(): Promise<void> };
  log: (error: unknown) => void;
  language?: LanguagePreference;
}

export function backupRoutes({ backups, serialize, ensureToday, log, language }: BackupDeps): Router {
  const router = Router();
  router.get("/api/backups", async (_req, res) => {
    res.set("Cache-Control", "no-store").json({ backups: await backups.list(), error: backups.error(), pendingBefore: backups.pendingBefore() });
  });
  router.post("/api/backups/:id/restore", async (req, res) => {
    const t = await serverMessagesFor(language);
    const id = parseInput(backupIdSchema, req.params.id, t.invalidInput);
    // Na fila das gravações. A conversa não passa por ela: quem a segura é o `exclusive` do vault, que a restauração também usa.
    const found = await serialize(() => backups.restore(id)).catch((error: unknown) => {
      log(error);
      if (!(error instanceof RestoreError)) throw new HttpError(500, "internal", t.restoreNotStarted);
      if (error.partial) throw new HttpError(500, "internal", t.restoreStopped(error.file, backups.pendingBefore() !== null));
      if (error.reason === "disk_full" || error.reason === "unknown") throw new HttpError(500, "internal", t.restoreNotStarted);
      throw new HttpError(409, "conflict", error.reason === "link" ? t.restoreLink(error.file) : t.restoreBlocked(error.file));
    });
    if (!found) throw new HttpError(404, "not_found", t.backupNotFound);
    // A cópia do dia é feita antes de montar a sessão: sem isto, Agora oferece uma revisão que não abre.
    // Fora da fila, que `ensure` também usa. Os estudos já voltaram: uma falha aqui não desfaz isso.
    await ensureToday.ensure().catch(log);
    res.status(204).end();
  });
  return router;
}
