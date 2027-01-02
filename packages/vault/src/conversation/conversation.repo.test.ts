import { appendFile, mkdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { describe, expect } from "vitest";
import type { ConversationEntry } from "@tino/core";
import { createIssueBook } from "../fs/issue-book.ts";
import { createConversationRepo } from "./conversation.repo.ts";
import { vaultTest } from "../testing/vault.test-data.ts";

function entry(text: string, role: ConversationEntry["role"] = "user"): ConversationEntry {
  return { at: "2026-11-30T10:00:00.000Z", role, text };
}

describe("conversation.repo", () => {
  vaultTest("cauda truncada em CRLF, CR ou multibyte não engole a entrada seguinte", async (roots) => {
    const line = JSON.stringify(entry("um"));
    const cases: [string | Buffer, number][] = [[`${line}\r\n{"at":`, 2], [`${line}\r\n{"at":\r`, 2], [`${line}\r\n`, 2], [Buffer.from([0x7b, 0xc3]), 1], ["", 1], [`\uFEFF${line}`, 2]];
    for (const [tail, count] of cases) {
      const root = await roots.make();
      const repo = createConversationRepo(root, createIssueBook());
      await mkdir(join(root, "conversas"));
      await writeFile(join(root, "conversas", "2026-11-30.jsonl"), tail);
      await repo.appendConversation("2026-11-30", entry("nova"));
      const texts = (await repo.readConversation("2026-11-30")).map((e) => e.text);
      expect(texts, String(tail)).toHaveLength(count);
      expect(texts.at(-1)).toBe("nova");
    }
  });

  vaultTest("uma linha cortada não leva a seguinte junto", async (roots) => {
    const root = await roots.make();
    const repo = createConversationRepo(root, createIssueBook());
    await repo.appendConversation("2026-11-30", entry("um"));
    await appendFile(join(root, "conversas", "2026-11-30.jsonl"), '{"at":"2026-11-30T10:00');
    await repo.appendConversation("2026-11-30", entry("dois"));
    await repo.appendConversation("2026-11-30", entry("tres"));
    expect((await repo.readConversation("2026-11-30")).map((e) => e.text)).toEqual(["um", "dois", "tres"]);
  });

  vaultTest("devolve lista vazia sem arquivo", async (roots) => {
    const repo = createConversationRepo(await roots.make(), createIssueBook());
    expect(await repo.readConversation("2026-11-30")).toEqual([]);
  });

  vaultTest("appends em sequência e em paralelo preservam a ordem das chamadas, uma linha por entrada", async (roots) => {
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

  vaultTest("linhas inválidas viram issue e as válidas continuam sendo lidas", async (roots) => {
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

  vaultTest("grava o chat do estudo em conversas/cursos, separado do dia", async (roots) => {
    const root = await roots.make();
    const repo = createConversationRepo(root, createIssueBook());
    expect(await repo.readCourseConversation("alfa")).toEqual([]);
    await repo.appendCourseConversation("alfa", entry("um"));
    await repo.appendCourseConversation("alfa", entry("dois", "assistant"));

    expect((await repo.readCourseConversation("alfa")).map((e) => e.text)).toEqual(["um", "dois"]);
    expect((await readFile(join(root, "conversas", "cursos", "alfa.jsonl"), "utf8")).trimEnd().split("\n")).toHaveLength(2);
    expect(await repo.readConversation("2026-11-30")).toEqual([]);
  });

  vaultTest("acha o último dia com conversa antes da data, sem ler hoje nem os cursos", async (roots) => {
    const root = await roots.make();
    const repo = createConversationRepo(root, createIssueBook());
    expect(await repo.readLastConversationBefore("2026-11-30")).toBeNull();
    await repo.appendCourseConversation("alfa", entry("do curso"));
    await repo.appendConversation("2026-10-31", entry("antigo"));
    await repo.appendConversation("2026-11-27", entry("sexta"));
    await repo.appendConversation("2026-11-30", entry("hoje"));
    await writeFile(join(root, "conversas", "2026-11-28.jsonl"), "");
    await writeFile(join(root, "conversas", "2026-11-29 (cópia).jsonl"), JSON.stringify(entry("cópia")));
    expect(await repo.readLastConversationBefore("2026-11-30")).toEqual({ date: "2026-11-27", entries: [entry("sexta")] });
    expect(await readFile(join(root, "conversas", "2026-11-28.jsonl"), "utf8")).toBe("");
  });

  vaultTest("recusa id de curso inválido ao ler e ao gravar", async (roots) => {
    const repo = createConversationRepo(await roots.make(), createIssueBook());
    await expect(repo.readCourseConversation("../x")).rejects.toThrow();
    await expect(repo.appendCourseConversation("../x", entry("a"))).rejects.toThrow();
  });

  vaultTest("recusa data inválida e entrada inválida", async (roots) => {
    const repo = createConversationRepo(await roots.make(), createIssueBook());
    await expect(repo.appendConversation("../x", entry("a"))).rejects.toThrow();
    await expect(repo.readConversation("../x")).rejects.toThrow();
    await expect(repo.appendConversation("2026-11-30", { ...entry("a"), at: "ontem" })).rejects.toThrow();
  });
});
