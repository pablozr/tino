import type { DatabaseSync } from "node:sqlite";
import { z } from "zod";
import { summarizeSession } from "@tino/core";
import type { IndexPort, IndexSource, IndexStatus, IndexSyncReport, SessionDaySummary } from "@tino/core";
import { readConceptPrerequisites } from "./concepts/concept-prerequisites.ts";
import { readHistory } from "./history/history.ts";
import { readRecurringMistakes } from "./mistakes/recurring-mistakes.ts";
import { deleteIndexFiles, openIndexDatabase } from "./schema/open-database.ts";
import { searchDocuments } from "./search/search.ts";
import { reconcile } from "./sync/reconcile.ts";

const EMPTY_REPORT: IndexSyncReport = { scanned: 0, added: 0, updated: 0, removed: 0, invalid: 0, durationMs: 0 };
const countSchema = z.object({ n: z.number() });

export function createSqliteIndex(options: {
  file: string;
  vaultRoot: string;
  source: IndexSource;
  now?: () => Date;
  /** Idade máxima da última sincronização antes de uma consulta reconciliar de novo. */
  maxAgeMs?: number;
  log?: (message: string) => void;
}): IndexPort {
  const { file, vaultRoot, source, now = () => new Date(), maxAgeMs = 60_000, log } = options;

  let db: DatabaseSync | null = null;
  let degradedReason: string | null = null;
  let failedAt: Date | null = null;
  let dirty = true;
  let lastSyncAt: Date | null = null;
  let running: Promise<IndexSyncReport> | null = null;
  let runAgain = false;
  let closed = false;
  // O primeiro sync de cada processo hasheia tudo (rede de segurança a cada abertura); os seguintes reaproveitam tamanho e mtime.
  let firstSyncDone = false;

  function degrade(error: unknown): void {
    degradedReason = error instanceof Error ? error.message : String(error);
    failedAt = now();
    log?.(`índice degradado: ${degradedReason}`);
  }

  // Duas tentativas: a primeira já recria o banco se ele não serve; a segunda cobre uma corrida com o antivírus ou o OneDrive.
  function open(): void {
    degradedReason = null;
    try {
      db = openIndexDatabase(file, vaultRoot);
    } catch {
      try {
        db = openIndexDatabase(file, vaultRoot);
      } catch (error) {
        db = null;
        degrade(error);
      }
    }
  }

  async function syncOnce(): Promise<IndexSyncReport> {
    if (db === null) return EMPTY_REPORT;
    try {
      const report = await reconcile(db, source, now(), firstSyncDone);
      firstSyncDone = true;
      dirty = false;
      lastSyncAt = now();
      // A falha era passageira. Com o banco fechado no meio do caminho, a marca de fechado fica.
      if (db !== null) degradedReason = null;
      return report;
    } catch (error) {
      degrade(error);
      return EMPTY_REPORT;
    }
  }

  // Uma sincronização por vez; quem chama durante uma execução faz ela rodar mais uma vez.
  function sync(): Promise<IndexSyncReport> {
    if (running) {
      runAgain = true;
      return running;
    }
    running = (async () => {
      try {
        let report = await syncOnce();
        while (runAgain) {
          runAgain = false;
          report = await syncOnce();
        }
        return report;
      } finally {
        running = null;
      }
    })();
    return running;
  }

  async function ensureFresh(): Promise<void> {
    if (db === null || degradedReason !== null) {
      if (closed) return;
      // Um arquivo travado por instantes não pode desligar a busca: tenta de novo depois de um intervalo.
      if (failedAt !== null && now().getTime() - failedAt.getTime() <= maxAgeMs) return;
      if (db === null) open();
      await sync();
      return;
    }
    const expired = lastSyncAt === null || now().getTime() - lastSyncAt.getTime() > maxAgeMs;
    if (dirty || expired) await sync();
  }

  async function historyFromVault(since: string | null): Promise<SessionDaySummary[]> {
    const days = new Map<string, SessionDaySummary>();
    for (const session of await source.listSessions(since ?? "0000-01-01")) days.set(session.date, summarizeSession(session));
    const today = await source.readToday();
    if (today && (since === null || today.date >= since)) days.set(today.date, summarizeSession(today));
    return [...days.values()].sort((a, b) => (a.date < b.date ? -1 : 1));
  }

  open();

  return {
    sync,

    async rebuild() {
      await running;
      db?.close();
      db = null;
      deleteIndexFiles(file);
      open();
      dirty = true;
      lastSyncAt = null;
      return sync();
    },

    markDirty() {
      dirty = true;
    },

    async history({ since }) {
      await ensureFresh();
      if (db === null || degradedReason !== null) return { sessions: await historyFromVault(since) };
      return readHistory(db, since);
    },

    async search(input) {
      await ensureFresh();
      if (db === null || degradedReason !== null) throw new Error(`index degraded: ${degradedReason}`);
      return searchDocuments(db, input);
    },

    async conceptPrerequisites(conceptIds) {
      await ensureFresh();
      if (db === null || degradedReason !== null) return [];
      return readConceptPrerequisites(db, conceptIds);
    },

    async recurringMistakes(input) {
      await ensureFresh();
      if (db === null || degradedReason !== null) return [];
      return readRecurringMistakes(db, input);
    },

    status(): IndexStatus {
      const documents = db === null ? 0 : countSchema.parse(db.prepare("SELECT count(*) AS n FROM documents").get()).n;
      const state = degradedReason !== null ? "degraded" : running !== null ? "syncing" : lastSyncAt === null ? "empty" : "ready";
      return { state, documents, lastSyncAt: lastSyncAt?.toISOString() ?? null, error: degradedReason };
    },

    close() {
      closed = true;
      db?.close();
      db = null;
      degradedReason = "índice fechado";
    },
  };
}
