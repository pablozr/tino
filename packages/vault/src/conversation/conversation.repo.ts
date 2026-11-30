import { appendFile, mkdir } from "node:fs/promises";
import { dirname } from "node:path";
import { conversationEntrySchema } from "@tino/core";
import type { ConversationEntry } from "@tino/core";
import type { createIssueBook } from "../fs/issue-book.ts";
import { parseJsonText, serializeJson } from "../fs/json-files.ts";
import { readText } from "../fs/markdown-files.ts";
import { conversationFile, relativeToRoot } from "../fs/paths.ts";

export function createConversationRepo(root: string, book: ReturnType<typeof createIssueBook>) {
  // Gravações serializadas: a ordem das chamadas é a ordem das linhas no arquivo.
  let queue: Promise<unknown> = Promise.resolve();

  async function readConversation(date: string): Promise<ConversationEntry[]> {
    const file = conversationFile(root, date);
    const rel = relativeToRoot(root, file);
    const text = await readText(file);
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

  async function appendConversation(date: string, entry: ConversationEntry): Promise<void> {
    const file = conversationFile(root, date);
    const line = `${serializeJson(conversationEntrySchema, entry, "entrada da conversa")}\n`;
    const run = queue.then(async () => {
      await mkdir(dirname(file), { recursive: true });
      await appendFile(file, line, "utf8");
    });
    queue = run.catch(() => undefined);
    await run;
  }

  return { readConversation, appendConversation };
}
