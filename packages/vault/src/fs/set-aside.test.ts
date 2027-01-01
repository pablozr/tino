import { mkdir, readdir, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { describe, expect } from "vitest";
import { createFileVault } from "../create-file-vault.ts";
import { vaultTest, sampleSession } from "../testing/vault.test-data.ts";

const BOM = "\uFEFF";

describe("JSON com BOM e em quarentena", () => {
  vaultTest("lê JSON salvo com BOM sem guardar cópia", async (roots) => {
    const root = await roots.make();
    const vault = createFileVault({ root });
    await writeFile(join(root, "progresso.json"), `${BOM}{"version":1,"lessons":{"a/01-b":{"completedAt":"2026-11-30T10:00:00.000Z"}}}`);
    expect(Object.keys((await vault.readProgress()).lessons)).toEqual(["a/01-b"]);
    expect(await readdir(root)).toEqual(["progresso.json"]);
    expect(vault.issues()).toEqual([]);
  });

  vaultTest("o aviso continua depois de gravar e de reiniciar, até o arquivo guardado sair", async (roots) => {
    const root = await roots.make();
    const vault = createFileVault({ root });
    await vault.writeToday(sampleSession());
    for (const name of ["revisao.json", "progresso.json", "estudos.json", "hoje.json"]) await writeFile(join(root, name), "{ quebrado");
    const day = "2026-11-30.json";
    await mkdir(join(root, "avaliacoes"));
    await writeFile(join(root, "avaliacoes", day), "nada");

    const review = await vault.readReviewState();
    const progress = await vault.readProgress();
    await vault.readStudies();
    await vault.readToday();
    await vault.listAssessments();
    await vault.writeReviewState(review);
    await vault.writeProgress(progress);

    const paths = [`avaliacoes/${day}`, "estudos.json", "hoje.json", "progresso.json", "revisao.json"];
    const issues = createFileVault({ root }).issues();
    expect(issues.map((i) => i.path).sort()).toEqual(paths);
    const kept = (await readdir(root)).find((n) => n.startsWith("revisao.invalid-")) ?? "";
    const message = issues.find((i) => i.path === "revisao.json")?.message ?? "";
    expect(message).toContain(kept);
    expect(message).toContain("recomeçou");
    expect(message).toContain("Apagar ou mover");

    for (const dir of [root, join(root, "avaliacoes")]) {
      for (const name of await readdir(dir)) if (name.includes(".invalid-")) await rm(join(dir, name));
    }
    expect(createFileVault({ root }).issues()).toEqual([]);
  });
});
