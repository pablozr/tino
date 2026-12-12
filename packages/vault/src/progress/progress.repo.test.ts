import { readdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { describe, expect } from "vitest";
import { emptyProgress } from "@tino/core";
import { createIssueBook } from "../fs/issue-book.ts";
import { createProgressRepo } from "./progress.repo.ts";
import { vaultTest } from "../testing/vault.test-data.ts";

describe("progress.repo", () => {
  vaultTest("devolve progresso vazio quando não há arquivo e faz ida e volta", async (roots) => {
    const root = await roots.make();
    const repo = createProgressRepo(root, createIssueBook());
    expect(await repo.readProgress()).toEqual(emptyProgress());

    const progress = { version: 1 as const, lessons: { "sistemas-distribuidos/03-filas": { completedAt: "2026-11-30T10:00:00.000Z" } } };
    await repo.writeProgress(progress);
    expect(await repo.readProgress()).toEqual(progress);
    expect(await readdir(root)).toEqual(["progresso.json"]);
  });

  vaultTest("progresso inválido é guardado ao lado e vira issue, sem ser sobrescrito", async (roots) => {
    const root = await roots.make();
    const book = createIssueBook();
    const repo = createProgressRepo(root, book);
    await writeFile(join(root, "progresso.json"), '{"version":1,"lessons":{"chave ruim":{}}}');

    expect(await repo.readProgress()).toEqual(emptyProgress());
    const names = await readdir(root);
    expect(names).toHaveLength(1);
    expect(names[0]).toMatch(/^progresso\.invalid-.*\.json$/);
    expect(book.list()[0]?.path).toBe("progresso.json");
  });
});
