import { mkdir, open, readdir, readFile, rm, writeFile } from "node:fs/promises";
import { basename, join, sep } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { writeFileAtomic } from "./atomic-write.ts";
import { readText } from "./read-files.ts";
import { createTempRoots } from "../testing/vault.test-data.ts";

vi.mock("node:fs/promises", async (importOriginal) => {
  const fs = await importOriginal<typeof import("node:fs/promises")>();
  return { ...fs, open: vi.fn(fs.open), rm: vi.fn(fs.rm) };
});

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

  it("relança o erro da gravação mesmo quando a remoção do temporário falha", async () => {
    const root = await roots.make();
    const target = join(root, "arquivo.md");
    await writeFile(target, "conteúdo anterior");
    const writeError = new Error("falha fictícia na gravação");
    const cleanupError = new Error("falha fictícia na limpeza");
    const fs = await vi.importActual<typeof import("node:fs/promises")>("node:fs/promises");
    vi.mocked(open).mockImplementationOnce(async (...args) => {
      const handle = await fs.open(...args);
      vi.spyOn(handle, "writeFile").mockRejectedValueOnce(writeError);
      return handle;
    });
    vi.mocked(rm).mockRejectedValueOnce(cleanupError);

    await expect(writeFileAtomic(root, target, "novo")).rejects.toBe(writeError);
    expect(rm).toHaveBeenLastCalledWith(expect.stringContaining(`${target}.tmp-`), { force: true });
    expect(await readFile(target, "utf8")).toBe("conteúdo anterior");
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
