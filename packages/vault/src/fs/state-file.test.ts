import { mkdir, readdir, readFile, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import type { VaultPort } from "@tino/core";
import { describe, expect } from "vitest";
import { createFileVault } from "../create-file-vault.ts";
import { NewerFileError } from "./json-files.ts";
import { vaultTest } from "../testing/vault.test-data.ts";

const AT = "2026-11-30T10:00:00.000Z";
const step = { asked: "pergunta", check: 1, at: { check: AT } };
const card = {
  kind: "texto",
  fsrs: { due: AT, stability: 1, difficulty: 1, elapsedDays: 0, scheduledDays: 1, learningSteps: 0, reps: 1, lapses: 0, state: 2, lastReview: AT },
  pendingAssessmentId: null,
  log: [],
};
const assessment = {
  id: "boa", item: { target: "exercise", courseId: "a", lessonId: "01-b" }, answer: { text: "minha resposta" }, answeredAt: AT,
  elapsedMs: null, status: "pendente", score: null, option: null, criteria: [], gradedBy: null, gradedAt: null,
};

/** Cada arquivo de histórico com registros bons e um estragado, e o que precisa sobrar. */
const files: { path: string; content: unknown; read: (vault: VaultPort) => Promise<unknown>; kept: unknown; rewrite: (vault: VaultPort) => Promise<void> }[] = [
  {
    path: "passos.json",
    content: { version: 1, lessons: { "a/01-b": { um: step, dois: { ...step, check: 9 } }, "a/02-c": { um: step } } },
    read: async (vault) => (await vault.readStepAnswers()).lessons,
    kept: { "a/01-b": { um: step }, "a/02-c": { um: step } },
    rewrite: async (vault) => vault.writeStepAnswers(await vault.readStepAnswers()),
  },
  {
    path: "progresso.json",
    content: { version: 1, lessons: { "a/01-b": { completedAt: AT }, "a/02-c": { completedAt: "ontem" }, "chave ruim": { completedAt: AT } } },
    read: async (vault) => (await vault.readProgress()).lessons,
    kept: { "a/01-b": { completedAt: AT } },
    rewrite: async (vault) => vault.writeProgress(await vault.readProgress()),
  },
  {
    path: "revisao.json",
    content: { version: 1, cards: { "a/01-b#um": card, "a/01-b#dois": { ...card, fsrs: { ...card.fsrs, reps: -1, lapses: "x" } }, "a/01-b#tres": null } },
    read: async (vault) => (await vault.readReviewState()).cards,
    kept: { "a/01-b#um": card },
    rewrite: async (vault) => vault.writeReviewState(await vault.readReviewState()),
  },
  {
    path: "estudos.json",
    content: { version: 1, archived: ["a", 7, "Nome Ruim", "b"] },
    read: async (vault) => (await vault.readStudies()).archived,
    kept: ["a", "b"],
    rewrite: async (vault) => vault.writeStudies(await vault.readStudies()),
  },
  {
    path: "avaliacoes/2026-11-30.json",
    content: { version: 1, date: "2026-11-30", assessments: [{ ...assessment, id: "ruim", score: 900 }, assessment] },
    read: async (vault) => vault.listAssessments(),
    kept: [assessment],
    rewrite: async (vault) => vault.saveAssessment((await vault.listAssessments())[0]!),
  },
];

async function setup(root: string, path: string, text: string) {
  await mkdir(join(root, "avaliacoes"), { recursive: true });
  await writeFile(join(root, path), text);
  return createFileVault({ root });
}
const copiesOf = async (root: string, path: string) => {
  const dir = join(root, path, "..");
  const stem = path.replace(/^.*\//, "").replace(".json", "");
  const names = (await readdir(dir)).filter((name) => name.startsWith(`${stem}.invalid-`));
  return Promise.all(names.map((name) => readFile(join(dir, name), "utf8")));
};

describe.each(files)("$path", ({ path, content, read, kept, rewrite }) => {
  vaultTest("um registro ruim não leva os outros, avisa e deixa cópia antes da gravação seguinte", async (roots) => {
    const root = await roots.make();
    const text = JSON.stringify(content);
    const vault = await setup(root, path, text);
    expect(await read(vault)).toEqual(kept);
    expect(vault.issues().map((issue) => issue.path)).toEqual([path]);
    // Ler não mexe no arquivo: dá para consertar à mão.
    expect(await readFile(join(root, path), "utf8")).toBe(text);

    await rewrite(vault);
    expect(await read(vault)).toEqual(kept);
    expect(await copiesOf(root, path)).toEqual([text]);
    expect(createFileVault({ root }).issues().map((issue) => issue.path)).toEqual([path]);
  });

  vaultTest("vazio, cortado ou de versão sem sentido sai do lugar inteiro, com cópia e aviso", async (roots) => {
    for (const text of ["", JSON.stringify(content).slice(0, -9), JSON.stringify({ ...(content as object), version: "dois" })]) {
      const root = await roots.make();
      const vault = await setup(root, path, text);
      expect(Object.keys((await read(vault)) as object)).toEqual([]);
      expect(await copiesOf(root, path)).toEqual([text]);
      expect(vault.issues().map((issue) => issue.path)).toEqual([path]);
    }
  });

  vaultTest("de versão mais nova do Tino é só leitura: fica no lugar, avisa e recusa a gravação", async (roots) => {
    const root = await roots.make();
    const text = JSON.stringify({ ...(content as object), version: 2, novidade: [1] });
    const vault = await setup(root, path, text);
    expect(Object.keys((await read(vault)) as object)).toEqual([]);
    expect(vault.issues()).toEqual([{ path, newer: true, message: expect.stringContaining("versão mais nova do Tino") as string }]);

    // As avaliações gravam no dia da resposta: parte de outra pasta para ter uma avaliação em mãos.
    const other = await setup(await roots.make(), path, JSON.stringify(content));
    const overwrite = rewrite({ ...vault, listAssessments: () => other.listAssessments() });
    await expect(overwrite).rejects.toBeInstanceOf(NewerFileError);
    expect(await readFile(join(root, path), "utf8")).toBe(text);
    expect(await copiesOf(root, path)).toEqual([]);
    expect((await readdir(root, { recursive: true })).filter((name) => name.includes(".tmp-"))).toEqual([]);
  });

  vaultTest("consertar ou apagar o arquivo à mão tira o aviso", async (roots) => {
    const root = await roots.make();
    const vault = await setup(root, path, JSON.stringify(content));
    await read(vault);
    await rm(join(root, path));
    await read(vault);
    expect(vault.issues()).toEqual([]);
  });
});

vaultTest("arquivo estragado à mão entre a leitura e a gravação ganha cópia antes de ser trocado", async (roots) => {
  const root = await roots.make();
  const vault = createFileVault({ root });
  const progress = await vault.readProgress();
  await writeFile(join(root, "progresso.json"), "{ no meio da edição");
  await vault.writeProgress(progress);
  expect(await copiesOf(root, "progresso.json")).toEqual(["{ no meio da edição"]);
});
