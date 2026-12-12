import { readdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { describe, expect } from "vitest";
import { createIssueBook } from "../fs/issue-book.ts";
import { createStudiesRepo } from "./studies.repo.ts";
import { vaultTest } from "../testing/vault.test-data.ts";

describe("studies.repo", () => {
  vaultTest("devolve vazio quando não há arquivo e faz ida e volta", async (roots) => {
    const root = await roots.make();
    const repo = createStudiesRepo(root, createIssueBook());
    expect(await repo.readStudies()).toEqual({ version: 1, archived: [] });

    const studies = { version: 1 as const, archived: ["sistemas-distribuidos", "rust-basico"] };
    await repo.writeStudies(studies);
    expect(await repo.readStudies()).toEqual(studies);
    expect(await readdir(root)).toEqual(["estudos.json"]);
  });

  vaultTest("estudos inválidos são guardados ao lado e viram issue, sem ser sobrescritos", async (roots) => {
    const root = await roots.make();
    const book = createIssueBook();
    const repo = createStudiesRepo(root, book);
    await writeFile(join(root, "estudos.json"), '{"version":1,"archived":["Id Ruim"]}');

    expect(await repo.readStudies()).toEqual({ version: 1, archived: [] });
    const names = await readdir(root);
    expect(names).toHaveLength(1);
    expect(names[0]).toMatch(/^estudos\.invalid-.*\.json$/);
    expect(book.list()[0]?.path).toBe("estudos.json");
  });
});
