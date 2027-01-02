import { constants } from "node:fs";
import { mkdir } from "node:fs/promises";
import { dirname } from "node:path";
import { conversationEntrySchema, isoDateSchema } from "@tino/core";
import type { ConversationEntry } from "@tino/core";
import { retryBusy } from "../fs/atomic-write.ts";
import { exclusive } from "../fs/exclusive.ts";
import type { IssueBook } from "../fs/issue-book.ts";
import { parseJsonText, serializeJson } from "../fs/json-files.ts";
import { listEntries, readText } from "../fs/read-files.ts";
import { conversationFile, conversationsDir, courseConversationFile, relativeToRoot } from "../fs/paths.ts";
import { openVaultFile, vaultPathInfo } from "../fs/vault-path.ts";

export function createConversationRepo(root: string, book: IssueBook, log: (message: string) => void = () => {}) {
  async function readEntries(file: string): Promise<ConversationEntry[]> {
    const rel = relativeToRoot(root, file);
    const text = await readText(root, file);
    if (text === null) return [];
    const entries: ConversationEntry[] = [];
    let firstProblem: string | null = null;
    text.split(/\r?\n/).forEach((line, index) => {
      if (line.trim() === "") return;
      const parsed = parseJsonText(line, conversationEntrySchema);
      if (parsed.ok) entries.push(parsed.value);
      else firstProblem ??= `Linha ${index + 1} inválida: ${parsed.error.message}`;
    });
    if (firstProblem === null) book.clear(rel);
    else book.set(rel, firstProblem);
    return entries;
  }

  async function appendEntry(file: string, entry: ConversationEntry): Promise<void> {
    const line = `${serializeJson(conversationEntrySchema, entry, "entrada da conversa")}\n`;
    // A ordem das chamadas é a ordem das linhas, e nenhuma entra no meio de uma cópia ou restauração.
    await exclusive(async () => {
      vaultPathInfo(root, file, "file");
      await mkdir(dirname(file), { recursive: true });
      const handle = await retryBusy(() => openVaultFile(root, file, constants.O_APPEND | constants.O_RDWR | constants.O_CREAT));
      try {
        // Uma gravação cortada deixa a última linha sem fim; sem a quebra, a entrada nova se perde junto com ela.
        const { size } = await handle.stat();
        const last = Buffer.alloc(1);
        if (size > 0) await handle.read(last, 0, 1, size - 1);
        await handle.appendFile(size > 0 && last[0] !== 0x0a ? `\n${line}` : line, "utf8");
      } finally {
        await handle.close();
      }
    });
  }

  async function readLastConversationBefore(date: string): Promise<{ date: string; entries: ConversationEntry[] } | null> {
    const days = (await listEntries(root, conversationsDir(root), log))
      .flatMap(({ name }) => (name.endsWith(".jsonl") ? [name.slice(0, -".jsonl".length)] : []))
      .filter((day) => isoDateSchema.safeParse(day).success && day < date)
      .sort()
      .reverse();
    for (const day of days) {
      const entries = await readEntries(conversationFile(root, day));
      if (entries.length > 0) return { date: day, entries };
    }
    return null;
  }

  return {
    readLastConversationBefore,
    readConversation: async (date: string) => readEntries(conversationFile(root, date)),
    appendConversation: async (date: string, entry: ConversationEntry) => appendEntry(conversationFile(root, date), entry),
    readCourseConversation: async (courseId: string) => readEntries(courseConversationFile(root, courseId)),
    appendCourseConversation: async (courseId: string, entry: ConversationEntry) => appendEntry(courseConversationFile(root, courseId), entry),
  };
}
