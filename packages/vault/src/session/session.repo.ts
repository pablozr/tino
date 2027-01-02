import { mkdir } from "node:fs/promises";
import { dirname, join } from "node:path";
import { todaySessionSchema } from "@tino/core";
import type { TodaySession } from "@tino/core";
import { renameWithRetry } from "../fs/atomic-write.ts";
import type { IssueBook } from "../fs/issue-book.ts";
import { noteNewer, parseJsonText, quarantine } from "../fs/json-files.ts";
import { listEntries, readText } from "../fs/read-files.ts";
import { relativeToRoot, sessionFile, sessionsDir, todayFile } from "../fs/paths.ts";
import { writeState } from "../fs/state-file.ts";
import { skipBlockedPath, vaultPathInfo } from "../fs/vault-path.ts";

const SESSION_NAME = /^(\d{4}-\d{2}-\d{2})\.json$/;

export function createSessionRepo(root: string, book: IssueBook, log: (message: string) => void = console.warn) {
  const today = todayFile(root);
  const todayRel = relativeToRoot(root, today);

  async function readToday(): Promise<TodaySession | null> {
    const text = await readText(root, today);
    if (text === null) return null;
    const parsed = parseJsonText(text, todaySessionSchema);
    if (!parsed.ok) {
      if (noteNewer(root, book, today, text, todaySessionSchema)) return null;
      await quarantine(root, book, today, text, `hoje.json inválido: ${parsed.error.message}`);
      return null;
    }
    book.clear(todayRel);
    return parsed.value;
  }

  async function writeToday(session: TodaySession): Promise<void> {
    await writeState(root, book, { file: today, schema: todaySessionSchema }, session);
  }

  async function archiveToday(): Promise<void> {
    const session = await readToday();
    if (session === null) return;
    // O relógio pode voltar e repetir uma data já arquivada. O arquivo antigo fica; os nomes com sufixo guardam os demais,
    // e os leitores só olham <data>.json.
    let target = sessionFile(root, session.date);
    for (let n = 2; vaultPathInfo(root, target, "file"); n++) target = join(sessionsDir(root), `${session.date}-${n}.json`);
    await mkdir(dirname(target), { recursive: true });
    await renameWithRetry(root, today, target);
  }

  async function listSessions(sinceDate: string): Promise<TodaySession[]> {
    const found: TodaySession[] = [];
    for (const entry of await listEntries(root, sessionsDir(root), log)) {
      const date = SESSION_NAME.exec(entry.name)?.[1];
      if ((!entry.isFile() && !entry.isSymbolicLink()) || date === undefined || date < sinceDate) continue;
      const file = sessionFile(root, date);
      const rel = relativeToRoot(root, file);
      const text = await skipBlockedPath(() => readText(root, file), log);
      if (text === null) continue;
      const parsed = parseJsonText(text, todaySessionSchema);
      if (!parsed.ok) {
        if (!noteNewer(root, book, file, text, todaySessionSchema)) book.set(rel, `Sessão inválida: ${parsed.error.message}`);
        continue;
      }
      book.clear(rel);
      found.push(parsed.value);
    }
    return found.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
  }

  return { readToday, writeToday, archiveToday, listSessions };
}
