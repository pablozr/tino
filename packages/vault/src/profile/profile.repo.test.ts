import { readFile, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { describe, expect } from "vitest";
import { createIssueBook } from "../fs/issue-book.ts";
import { createProfileRepo } from "./profile.repo.ts";
import { vaultTest } from "../testing/vault.test-data.ts";

describe("profile.repo", () => {
  vaultTest("perfil e plano fazem ida e volta e são null quando faltam", async (roots) => {
    const root = await roots.make();
    const repo = createProfileRepo(root, createIssueBook());
    expect(await repo.readProfile()).toBeNull();
    expect(await repo.readPlan()).toBeNull();

    const profile = { updatedAt: "2026-11-30", repos: ["C:/Projetos/api"], body: "Quer virar backend sênior." };
    const plan = { currentCourse: "sistemas-distribuidos", dailyMinutes: 40, startedOn: "2026-11-30", weeks: 12, body: "Foco em filas." };
    await repo.writeProfile(profile);
    await repo.writePlan(plan);
    expect(await repo.readProfile()).toEqual(profile);
    expect(await repo.readPlan()).toEqual(plan);
  });

  vaultTest("arquivo inválido vira issue, não é alterado e a issue some quando volta a ser válido", async (roots) => {
    const root = await roots.make();
    const book = createIssueBook();
    const repo = createProfileRepo(root, book);
    await writeFile(join(root, "plano.md"), "---\ndailyMinutes: 5\n---\n");

    expect(await repo.readPlan()).toBeNull();
    expect(book.list().map((i) => i.path)).toEqual(["plano.md"]);
    expect(await readFile(join(root, "plano.md"), "utf8")).toBe("---\ndailyMinutes: 5\n---\n");

    await repo.writePlan({ dailyMinutes: 25, body: "" });
    expect(book.list()).toEqual([]);
  });

  vaultTest("a issue some quando o arquivo inválido é apagado", async (roots) => {
    const root = await roots.make();
    const book = createIssueBook();
    const repo = createProfileRepo(root, book);
    await writeFile(join(root, "plano.md"), "---\ndailyMinutes: 5\n---\n");
    await repo.readPlan();
    expect(book.list()).toHaveLength(1);
    await rm(join(root, "plano.md"));
    expect(await repo.readPlan()).toBeNull();
    expect(book.list()).toEqual([]);
  });
});
