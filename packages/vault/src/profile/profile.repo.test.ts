import { readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { createIssueBook } from "../fs/issue-book.ts";
import { createProfileRepo } from "./profile.repo.ts";
import { createTempRoots } from "../testing/vault.test-data.ts";

const roots = createTempRoots();
afterEach(() => roots.cleanup());

describe("profile.repo", () => {
  it("perfil e plano fazem ida e volta e são null quando faltam", async () => {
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

  it("arquivo inválido vira issue, não é alterado e a issue some quando volta a ser válido", async () => {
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
});
