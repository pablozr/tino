import { readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import type { ConversationEntry } from "@tino/core";
import { createIssueBook } from "../fs/issue-book.ts";
import { createConversationRepo } from "./conversation.repo.ts";
import { createTempRoots } from "../testing/vault.test-data.ts";

const roots = createTempRoots();
afterEach(() => roots.cleanup());

function entry(text: string, role: ConversationEntry["role"] = "user"): ConversationEntry {
  return { at: "2026-11-30T10:00:00.000Z", role, text };
}

describe("conversation.repo", () => {
  it("devolve lista vazia sem arquivo", async () => {
    const repo = createConversationRepo(await roots.make(), createIssueBook());
    expect(await repo.readConversation("2026-11-30")).toEqual([]);
  });

  it("appends em sequência e em paralelo preservam a ordem das chamadas, uma linha por entrada", async () => {
    const root = await roots.make();
    const repo = createConversationRepo(root, createIssueBook());
    await repo.appendConversation("2026-11-30", entry("um"));
    await repo.appendConversation("2026-11-30", entry("dois", "assistant"));
    await Promise.all([1, 2, 3, 4, 5].map((n) => repo.appendConversation("2026-11-30", entry(`par-${n}`))));

    const read = await repo.readConversation("2026-11-30");
    expect(read.map((e) => e.text)).toEqual(["um", "dois", "par-1", "par-2", "par-3", "par-4", "par-5"]);
    const raw = await readFile(join(root, "conversas", "2026-11-30.jsonl"), "utf8");
    expect(raw.trimEnd().split("\n")).toHaveLength(7);
  });

  it("linhas inválidas viram issue e as válidas continuam sendo lidas", async () => {
    const root = await roots.make();
    const book = createIssueBook();
    const repo = createConversationRepo(root, book);
    await repo.appendConversation("2026-11-30", entry("ok"));
    const file = join(root, "conversas", "2026-11-30.jsonl");
    await writeFile(file, `${await readFile(file, "utf8")}{ quebrada\n${JSON.stringify(entry("depois"))}\n`);

    expect((await repo.readConversation("2026-11-30")).map((e) => e.text)).toEqual(["ok", "depois"]);
    expect(book.list()).toHaveLength(1);
    expect(book.list()[0]?.path).toBe("conversas/2026-11-30.jsonl");
    expect(book.list()[0]?.message).toContain("Linha 2");
  });

  it("grava o chat do estudo em conversas/cursos, separado do dia", async () => {
    const root = await roots.make();
    const repo = createConversationRepo(root, createIssueBook());
    expect(await repo.readCourseConversation("alfa")).toEqual([]);
    await repo.appendCourseConversation("alfa", entry("um"));
    await repo.appendCourseConversation("alfa", entry("dois", "assistant"));

    expect((await repo.readCourseConversation("alfa")).map((e) => e.text)).toEqual(["um", "dois"]);
    expect((await readFile(join(root, "conversas", "cursos", "alfa.jsonl"), "utf8")).trimEnd().split("\n")).toHaveLength(2);
    expect(await repo.readConversation("2026-11-30")).toEqual([]);
  });

  it("recusa id de curso inválido ao ler e ao gravar", async () => {
    const repo = createConversationRepo(await roots.make(), createIssueBook());
    await expect(repo.readCourseConversation("../x")).rejects.toThrow();
    await expect(repo.appendCourseConversation("../x", entry("a"))).rejects.toThrow();
  });

  it("recusa data inválida e entrada inválida", async () => {
    const repo = createConversationRepo(await roots.make(), createIssueBook());
    await expect(repo.appendConversation("../x", entry("a"))).rejects.toThrow();
    await expect(repo.readConversation("../x")).rejects.toThrow();
    await expect(repo.appendConversation("2026-11-30", { ...entry("a"), at: "ontem" })).rejects.toThrow();
  });
});
