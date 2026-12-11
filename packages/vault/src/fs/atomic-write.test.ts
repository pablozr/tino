import { mkdir, readdir, readFile, writeFile } from "node:fs/promises";
import { basename, join, sep } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { writeFileAtomic } from "./atomic-write.ts";
import { readText } from "./read-files.ts";
import { createTempRoots } from "../testing/vault.test-data.ts";

const roots = createTempRoots();
afterEach(() => roots.cleanup());

describe("writeFileAtomic", () => {
  it("cria a pasta, grava o conteúdo e não deixa temporário", async () => {
    const root = await roots.make();
    const file = join(root, "a", "b", "arquivo.md");
    await writeFileAtomic(root, file, "conteúdo");
    expect(await readFile(file, "utf8")).toBe("conteúdo");
    expect(await readdir(join(root, "a", "b"))).toEqual(["arquivo.md"]);
  });

  it("substitui um arquivo existente", async () => {
    const root = await roots.make();
    const file = join(root, "arquivo.md");
    await writeFile(file, "antigo");
    await writeFileAtomic(root, file, "novo");
    expect(await readFile(file, "utf8")).toBe("novo");
  });

  it("apaga o temporário quando a gravação falha", async () => {
    const root = await roots.make();
    const target = join(root, "alvo");
    await mkdir(target);
    await expect(writeFileAtomic(root, target, "x")).rejects.toThrow();
    expect(await readdir(root)).toEqual(["alvo"]);
  });
});

describe("readText", () => {
  it("devolve null quando o arquivo não existe", async () => {
    const root = await roots.make();
    expect(await readText(root, join(root, "nada.md"))).toBeNull();
  });
});

it("recusa caminhos fora da raiz antes de ler ou gravar", async () => {
  const root = await roots.make();
  const outside = await roots.make();
  const existing = join(outside, "ficticio.md");
  const traversal = [root, "..", basename(outside), "ficticio.md"].join(sep);
  await writeFile(existing, "externo");

  for (const path of [existing, traversal]) {
    await expect(readText(root, path)).rejects.toThrow("Caminho fora da raiz do cofre");
    await expect(writeFileAtomic(root, path, "novo")).rejects.toThrow("Caminho fora da raiz do cofre");
  }
  expect(await readFile(existing, "utf8")).toBe("externo");
});
