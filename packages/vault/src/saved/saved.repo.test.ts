import { readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import type { SavedDraft } from "@tino/core";
import { describe, expect } from "vitest";
import { createFileVault } from "../create-file-vault.ts";
import { vaultTest } from "../testing/vault.test-data.ts";

const draft = (title: string, savedAt: string): SavedDraft => ({
  kind: "note",
  url: null,
  title,
  savedAt,
  courseId: null,
  status: "open",
  resolvedAt: null,
  ref: null,
});
const noon = new Date(2026, 10, 30, 12).toISOString();

describe("saved.repo", () => {
  vaultTest("add grava entrada/<data>-<slug>.json e devolve o item", async (roots) => {
    const vault = createFileVault({ root: await roots.make() });
    const item = await vault.addSaved(draft("Ownership em Rust", noon));
    expect(item.id).toBe("2026-11-30-ownership-em-rust");
    expect(await vault.listSaved()).toEqual([item]);
  });

  vaultTest("segundo add com o mesmo título ganha sufixo -2", async (roots) => {
    const vault = createFileVault({ root: await roots.make() });
    await vault.addSaved(draft("Monads", noon));
    expect((await vault.addSaved(draft("Monads", noon))).id).toBe("2026-11-30-monads-2");
  });

  vaultTest("list devolve os válidos por savedAt e registra issue para JSON inválido", async (roots) => {
    const root = await roots.make();
    const vault = createFileVault({ root });
    const newer = await vault.addSaved(draft("Novo", new Date(2026, 10, 30, 15).toISOString()));
    const older = await vault.addSaved(draft("Antigo", new Date(2026, 10, 30, 9).toISOString()));
    await writeFile(join(root, "entrada", "2026-11-30-quebrado.json"), "{ não é json");
    expect(await vault.listSaved()).toEqual([older, newer]);
    expect(vault.issues().map((i) => i.path)).toEqual(["entrada/2026-11-30-quebrado.json"]);
  });

  vaultTest("read devolve o item, null se não existe e null com issue se é inválido", async (roots) => {
    const root = await roots.make();
    const vault = createFileVault({ root });
    const item = await vault.addSaved(draft("Ownership", noon));
    expect(await vault.readSaved(item.id)).toEqual(item);
    expect(await vault.readSaved("2026-11-30-nada")).toBeNull();
    await writeFile(join(root, "entrada", "2026-11-30-quebrado.json"), "{ não é json");
    expect(await vault.readSaved("2026-11-30-quebrado")).toBeNull();
    expect(vault.issues().map((i) => i.path)).toEqual(["entrada/2026-11-30-quebrado.json"]);
  });

  vaultTest("list sem a pasta entrada/ devolve vazio", async (roots) => {
    expect(await createFileVault({ root: await roots.make() }).listSaved()).toEqual([]);
  });

  vaultTest("ignora JSON com id divergente na lista e relê o guardado após o conserto", async (roots) => {
    const root = await roots.make();
    const vault = createFileVault({ root });
    const item = await vault.addSaved(draft("Monads", noon));
    const other = await vault.addSaved(draft("Functors", noon));
    const file = join(root, "entrada", `${item.id}.json`);
    const mismatched = JSON.stringify({ ...item, id: other.id });
    await writeFile(file, mismatched);

    expect(await vault.listSaved()).toEqual([other]);
    expect(await vault.readSaved(item.id)).toBeNull();
    expect(vault.issues()).toEqual([{ path: `entrada/${item.id}.json`, message: expect.stringContaining("id não bate") }]);
    expect(await readFile(file, "utf8")).toBe(mismatched);

    await writeFile(file, JSON.stringify(item));
    expect(await vault.readSaved(item.id)).toEqual(item);
    expect(vault.issues()).toEqual([]);
  });

  vaultTest("write troca o status do item", async (roots) => {
    const vault = createFileVault({ root: await roots.make() });
    const item = await vault.addSaved(draft("Monads", noon));
    await vault.writeSaved({ ...item, status: "discarded", resolvedAt: noon });
    expect((await vault.listSaved())[0]?.status).toBe("discarded");
  });

  vaultTest("write rejeita item inválido e preserva a versão gravada", async (roots) => {
    const root = await roots.make();
    const vault = createFileVault({ root });
    const item = await vault.addSaved(draft("Monads", noon));
    const file = join(root, "entrada", `${item.id}.json`);
    const before = await readFile(file, "utf8");

    await expect(vault.writeSaved({ ...item, status: "lesson" })).rejects.toThrow("guardado inválido");
    expect(await readFile(file, "utf8")).toBe(before);
    expect(await vault.readSaved(item.id)).toEqual(item);
  });
});
