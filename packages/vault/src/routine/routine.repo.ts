import { createHash } from "node:crypto";
import { emptyRoutine, routineSchema } from "@tino/core";
import type { Routine, RoutineFile, RoutineWrite } from "@tino/core";
import { writeFileAtomic } from "../fs/atomic-write.ts";
import type { IssueBook } from "../fs/issue-book.ts";
import { NewerFileError, noteNewer, parseJsonText, serializeJson } from "../fs/json-files.ts";
import { relativeToRoot, routineFile } from "../fs/paths.ts";
import { readText } from "../fs/read-files.ts";

class RefusedWrite extends Error {
  readonly reason: "invalid" | "changed";

  constructor(reason: "invalid" | "changed") {
    super(`rotina.json não foi gravado: ${reason}`);
    this.reason = reason;
  }
}

function revisionOf(text: string): string {
  return createHash("sha256").update(text).digest("hex");
}

export function createRoutineRepo(root: string, book: IssueBook) {
  const file = routineFile(root);
  const rel = relativeToRoot(root, file);

  // Sem quarentena: o arquivo inválido fica no lugar, para ser corrigido à mão.
  async function readRoutine(): Promise<RoutineFile> {
    const text = await readText(root, file);
    if (text === null) {
      book.clear(rel);
      return { routine: emptyRoutine(), revision: null, issue: null };
    }
    const parsed = parseJsonText(text, routineSchema);
    if (!parsed.ok) {
      if (noteNewer(root, book, file, text, routineSchema)) {
        return { routine: emptyRoutine(), revision: null, issue: { path: rel, message: new NewerFileError(rel).message, newer: true } };
      }
      const message = `rotina.json inválido: ${parsed.error.message}`;
      book.set(rel, message);
      return { routine: emptyRoutine(), revision: null, issue: { path: rel, message } };
    }
    book.clear(rel);
    return { routine: parsed.value, revision: revisionOf(text), issue: null };
  }

  async function writeRoutine(routine: Routine, revision: string | null): Promise<RoutineWrite> {
    const text = `${serializeJson(routineSchema, routine, "rotina.json", 2)}\n`;
    try {
      await writeFileAtomic(root, file, text, async () => {
        const current = await readRoutine();
        if (current.issue?.newer) throw new NewerFileError(rel);
        if (current.issue) throw new RefusedWrite("invalid");
        if (current.revision !== revision) throw new RefusedWrite("changed");
      });
    } catch (error) {
      if (error instanceof RefusedWrite) return { ok: false, reason: error.reason };
      throw error;
    }
    return { ok: true, revision: revisionOf(text) };
  }

  return { readRoutine, writeRoutine };
}
