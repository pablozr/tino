import { open, readFile, rename, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { afterEach, describe, expect, vi } from "vitest";
import { z } from "zod";
import { vaultTest } from "../testing/vault.test-data.ts";
import { createIssueBook } from "./issue-book.ts";
import { readText } from "./read-files.ts";
import { readState, writeState } from "./state-file.ts";

const actual = await vi.importActual<typeof import("node:fs/promises")>("node:fs/promises");
vi.mock("node:fs/promises", async (importOriginal) => {
  const fs = await importOriginal<typeof import("node:fs/promises")>();
  return { ...fs, open: vi.fn(fs.open), rename: vi.fn(fs.rename) };
});

afterEach(() => {
  vi.mocked(open).mockReset().mockImplementation(actual.open);
  vi.mocked(rename).mockImplementation(actual.rename);
});

const busy = (code: string) => Object.assign(new Error(code), { code });
const schema = z.object({ version: z.literal(1), cards: z.record(z.string(), z.number()) });
const empty = { version: 1 as const, cards: {} };

describe("leitura com o arquivo em uso", () => {
  vaultTest("lê a versão nova quando o arquivo é trocado durante a abertura", async (roots) => {
    const root = await roots.make();
    const file = join(root, "revisao.json");
    await writeFile(file, "antigo");
    vi.mocked(open).mockImplementationOnce(async (...args) => {
      const handle = await actual.open(...args);
      await actual.rename(file, join(root, "fora-do-lugar.json"));
      await writeFile(file, "novo");
      return handle;
    });
    expect(await readText(root, file)).toBe("novo");
  });

  vaultTest("várias telas abrem o mesmo arquivo ilegível ao mesmo tempo", async (roots) => {
    const root = await roots.make();
    const file = join(root, "revisao.json");
    await writeFile(file, '{"version":');
    const book = createIssueBook();
    const reads = Array.from({ length: 12 }, () => readState(root, book, { file, schema, empty }));
    expect(await Promise.all(reads)).toEqual(Array(12).fill(empty));
  });

  for (const code of ["EPERM", "EBUSY"]) {
    vaultTest(`espera quem segura o arquivo por instantes (${code})`, async (roots) => {
      const root = await roots.make();
      const file = join(root, "revisao.json");
      await writeFile(file, "conteúdo");
      vi.mocked(open).mockRejectedValueOnce(busy(code)).mockRejectedValueOnce(busy(code));
      expect(await readText(root, file)).toBe("conteúdo");
    });
  }

  vaultTest("arquivo ilegível que não sai do lugar não trava a tela, e é copiado antes da gravação", async (roots) => {
    const root = await roots.make();
    const file = join(root, "revisao.json");
    await writeFile(file, '{"version":');
    const book = createIssueBook();
    vi.mocked(rename).mockRejectedValue(busy("EBUSY"));
    expect(await readState(root, book, { file, schema, empty })).toEqual(empty);
    expect(await readFile(file, "utf8")).toBe('{"version":');
    expect(JSON.stringify(book.list())).toContain("revisao.json");

    vi.mocked(rename).mockImplementation(actual.rename);
    await writeState(root, book, { file, schema }, { version: 1, cards: { a: 1 } });
    const kept = (await actual.readdir(root)).filter((name) => name.includes(".invalid-"));
    expect(await Promise.all(kept.map((name) => readFile(join(root, name), "utf8")))).toEqual(['{"version":']);
  });
});
