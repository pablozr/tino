import { mkdir, readdir, readFile, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { describe, expect } from "vitest";
import { directionFileSample } from "../../../core/src/direction/direction.test-data.ts";
import { createFileVault } from "../create-file-vault.ts";
import { vaultTest } from "../testing/vault.test-data.ts";

const chosen = { directionId: "dados", at: "2026-12-31T13:00:00.000Z", courseId: "dados-2026-12-31" };

describe("direction.repo", () => {
  vaultTest("cofre sem a pasta devolve lista vazia e não a cria", async (roots) => {
    const root = await roots.make();
    const vault = createFileVault({ root });
    expect(await vault.listDirections()).toEqual([]);
    expect(await readdir(root)).toEqual([]);
    expect(vault.issues()).toEqual([]);
  });

  vaultTest("grava em rumos/, dá sufixo ao nome repetido e lista pela hora da pesquisa", async (roots) => {
    const root = await roots.make();
    const vault = createFileVault({ root });
    const late = await vault.addDirection(directionFileSample({ researchedAt: "2026-12-31T18:00:00.000Z" }));
    const early = await vault.addDirection(directionFileSample());
    expect([late.name, early.name]).toEqual(["2026-12-31-direcao-avaliar-agentes", "2026-12-31-direcao-avaliar-agentes-2"]);
    expect(await vault.listDirections()).toEqual([early, late]);
    expect(JSON.parse(await readFile(join(root, "rumos", `${late.name}.json`), "utf8"))).not.toHaveProperty("name");
  });

  vaultTest("troca só a escolha", async (roots) => {
    const vault = createFileVault({ root: await roots.make() });
    const saved = await vault.addDirection(directionFileSample());
    expect(await vault.chooseDirection(saved.name, chosen)).toBe(true);
    expect(await vault.listDirections()).toEqual([{ ...saved, chosen }]);
    expect(await vault.chooseDirection("2026-12-31-nao-existe", chosen)).toBe(false);
  });

  vaultTest("rumo de versão mais nova do Tino fica intacto e recusa a escolha com o motivo", async (roots) => {
    const root = await roots.make();
    const vault = createFileVault({ root });
    const text = JSON.stringify({ ...directionFileSample(), version: 2 });
    await mkdir(join(root, "rumos"));
    await writeFile(join(root, "rumos", "2026-12-31-futuro.json"), text);
    expect(await vault.listDirections()).toEqual([]);
    expect(vault.issues()).toMatchObject([{ path: "rumos/2026-12-31-futuro.json", newer: true }]);
    await expect(vault.chooseDirection("2026-12-31-futuro", chosen)).rejects.toThrow("versão mais nova do Tino");
    expect(await readFile(join(root, "rumos", "2026-12-31-futuro.json"), "utf8")).toBe(text);
  });

  vaultTest("arquivo inválido vira aviso e nunca é apagado nem sobrescrito", async (roots) => {
    const root = await roots.make();
    const vault = createFileVault({ root });
    const name = "2026-12-31-direcao-avaliar-agentes";
    const file = join(root, "rumos", `${name}.json`);
    await mkdir(join(root, "rumos"));
    await writeFile(file, "{ quebrado");
    await writeFile(join(root, "rumos", "anotacao.json"), "{}");
    expect(await vault.listDirections()).toEqual([]);
    expect(vault.issues().map((issue) => issue.path).sort()).toEqual([`rumos/${name}.json`, "rumos/anotacao.json"]);
    expect(await vault.chooseDirection(name, chosen)).toBe(false);
    expect((await vault.addDirection(directionFileSample())).name).toBe(`${name}-2`);
    expect(await readFile(file, "utf8")).toBe("{ quebrado");

    await rm(file);
    await vault.listDirections();
    expect(vault.issues().map((issue) => issue.path)).toEqual(["rumos/anotacao.json"]);
  });
});
