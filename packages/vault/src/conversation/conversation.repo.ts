import { constants } from "node:fs";
import { mkdir } from "node:fs/promises";
import { dirname } from "node:path";
import { conversationEntrySchema } from "@tino/core";
import type { ConversationEntry } from "@tino/core";
import type { IssueBook } from "../fs/issue-book.ts";
import { parseJsonText, serializeJson } from "../fs/json-files.ts";
import { readText } from "../fs/read-files.ts";
import { conversationFile, courseConversationFile, relativeToRoot } from "../fs/paths.ts";
import { openVaultFile, vaultPathInfo } from "../fs/vault-path.ts";

export function createConversationRepo(root: string, book: IssueBook) {
  // Gravações serializadas: a ordem das chamadas é a ordem das linhas no arquivo.
  let queue: Promise<unknown> = Promise.resolve();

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
    const run = queue.then(async () => {
      vaultPathInfo(root, file, "file");
      await mkdir(dirname(file), { recursive: true });
      const handle = await openVaultFile(root, file, constants.O_APPEND | constants.O_RDWR | constants.O_CREAT);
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
    queue = run.catch(() => undefined);
    await run;
  }

  return {
    readConversation: async (date: string) => readEntries(conversationFile(root, date)),
    appendConversation: async (date: string, entry: ConversationEntry) => appendEntry(conversationFile(root, date), entry),
    readCourseConversation: async (courseId: string) => readEntries(courseConversationFile(root, courseId)),
    appendCourseConversation: async (courseId: string, entry: ConversationEntry) => appendEntry(courseConversationFile(root, courseId), entry),
  };
}
