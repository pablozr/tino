import { mkdir, readdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { writeFileAtomic } from "./atomic-write.ts";
import { readText } from "./markdown-files.ts";
import { createTempRoots } from "../testing/vault.test-data.ts";

const roots = createTempRoots();
afterEach(() => roots.cleanup());

describe("writeFileAtomic", () => {
  it("cria a pasta, grava o conteúdo e não deixa temporário", async () => {
    const root = await roots.make();
    const file = join(root, "a", "b", "arquivo.md");
    await writeFileAtomic(file, "conteúdo");
    expect(await readFile(file, "utf8")).toBe("conteúdo");
    expect(await readdir(join(root, "a", "b"))).toEqual(["arquivo.md"]);
  });

  it("substitui um arquivo existente", async () => {
    const root = await roots.make();
    const file = join(root, "arquivo.md");
    await writeFile(file, "antigo");
    await writeFileAtomic(file, "novo");
    expect(await readFile(file, "utf8")).toBe("novo");
  });

  it("apaga o temporário quando a gravação falha", async () => {
    const root = await roots.make();
    const target = join(root, "alvo");
    await mkdir(target);
    await expect(writeFileAtomic(target, "x")).rejects.toThrow();
    expect(await readdir(root)).toEqual(["alvo"]);
  });
});

describe("readText", () => {
  it("devolve null quando o arquivo não existe", async () => {
    const root = await roots.make();
    expect(await readText(join(root, "nada.md"))).toBeNull();
  });
});
