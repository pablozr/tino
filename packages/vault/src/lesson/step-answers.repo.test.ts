import { readdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { emptyStepAnswers } from "@tino/core";
import type { StepAnswersFile } from "@tino/core";
import { describe, expect } from "vitest";
import { createIssueBook } from "../fs/issue-book.ts";
import { vaultTest } from "../testing/vault.test-data.ts";
import { createStepAnswersRepo } from "./step-answers.repo.ts";

const answers: StepAnswersFile = {
  version: 1,
  lessons: { "sistemas-distribuidos/03-filas": { chave: { asked: "pergunta", prediction: "skipped", check: 2, at: { prediction: "2026-11-30T09:00:00.000Z", check: "2026-11-30T09:01:00.000Z" } } } },
};

describe("step-answers.repo", () => {
  vaultTest("cofre sem o arquivo lê vazio e não o cria; gravar faz ida e volta", async (roots) => {
    const root = await roots.make();
    const repo = createStepAnswersRepo(root, createIssueBook());
    expect(await repo.readStepAnswers()).toEqual(emptyStepAnswers());
    expect(await readdir(root)).toEqual([]);

    await repo.writeStepAnswers(answers);
    expect(await repo.readStepAnswers()).toEqual(answers);
    expect(await readdir(root)).toEqual(["passos.json"]);
  });

  vaultTest("arquivo inválido é guardado ao lado e vira issue, sem ser sobrescrito", async (roots) => {
    const root = await roots.make();
    const book = createIssueBook();
    const repo = createStepAnswersRepo(root, book);
    await writeFile(join(root, "passos.json"), '{"version":1,"lessons":{"chave ruim":{}}}');

    expect(await repo.readStepAnswers()).toEqual(emptyStepAnswers());
    const names = await readdir(root);
    expect(names).toHaveLength(1);
    expect(names[0]).toMatch(/^passos\.invalid-.*\.json$/);
    expect(book.list()[0]?.path).toBe("passos.json");
  });
});
