import { mkdir, readdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { describe, expect } from "vitest";
import { createIssueBook } from "../fs/issue-book.ts";
import { NewerFileError } from "../fs/json-files.ts";
import { createSessionRepo } from "./session.repo.ts";
import { vaultTest, sampleSession } from "../testing/vault.test-data.ts";

async function setup(makeRoot: () => Promise<string>) {
  const root = await makeRoot();
  const book = createIssueBook();
  return { root, book, repo: createSessionRepo(root, book) };
}

describe("session.repo", () => {
  vaultTest("ida e volta de hoje.json sem deixar temporários", async (roots) => {
    const { root, repo } = await setup(roots.make);
    expect(await repo.readToday()).toBeNull();
    await repo.writeToday(sampleSession());
    expect(await repo.readToday()).toEqual(sampleSession());
    expect(await readdir(root)).toEqual(["hoje.json"]);
  });

  vaultTest("gravar por cima de um hoje.json estragado à mão guarda uma cópia antes", async (roots) => {
    const { root, repo } = await setup(roots.make);
    await writeFile(join(root, "hoje.json"), '{"date":');
    await repo.writeToday(sampleSession());
    expect(await repo.readToday()).toEqual(sampleSession());
    const kept = (await readdir(root)).filter((name) => name.includes(".invalid-"));
    expect(await Promise.all(kept.map((name) => readFile(join(root, name), "utf8")))).toEqual(['{"date":']);
  });

  vaultTest("recusa gravar uma sessão inválida", async (roots) => {
    const { root, repo } = await setup(roots.make);
    await expect(repo.writeToday({ ...sampleSession(), date: "30/11/2026" })).rejects.toThrow();
    expect(await readdir(root)).toEqual([]);
  });

  vaultTest("archiveToday move hoje.json para sessoes/<data>.json", async (roots) => {
    const { root, repo } = await setup(roots.make);
    await repo.writeToday(sampleSession("2026-11-29"));
    await repo.archiveToday();
    expect(await repo.readToday()).toBeNull();
    expect(await readdir(root)).toEqual(["sessoes"]);
    expect(await readdir(join(root, "sessoes"))).toEqual(["2026-11-29.json"]);
    await expect(repo.archiveToday()).resolves.toBeUndefined();
  });

  vaultTest("relógio que volta não substitui uma sessão já arquivada", async (roots) => {
    const { root, repo } = await setup(roots.make);
    for (const rationale of ["primeira", "segunda", "terceira"]) {
      await repo.writeToday(sampleSession("2026-11-29", { rationale }));
      await repo.archiveToday();
    }
    const dir = join(root, "sessoes");
    expect((await readdir(dir)).sort()).toEqual(["2026-11-29-2.json", "2026-11-29-3.json", "2026-11-29.json"]);
    expect(await readFile(join(dir, "2026-11-29-2.json"), "utf8")).toContain("segunda");
    expect((await repo.listSessions("2026-11-01")).map((s) => s.rationale)).toEqual(["primeira"]);
  });

  vaultTest("hoje.json inválido é renomeado, vira issue e não é sobrescrito", async (roots) => {
    const { root, book, repo } = await setup(roots.make);
    await writeFile(join(root, "hoje.json"), "{ quebrado");
    expect(await repo.readToday()).toBeNull();

    const names = await readdir(root);
    const kept = names.find((n) => n.startsWith("hoje.invalid-") && n.endsWith(".json"));
    expect(names).toHaveLength(1);
    expect(kept).toBeDefined();
    expect(await readFile(join(root, kept ?? ""), "utf8")).toBe("{ quebrado");
    expect(book.list()).toHaveLength(1);
    expect(book.list()[0]?.path).toBe("hoje.json");
    expect(book.list()[0]?.message).toContain(kept ?? "");

    await repo.writeToday(sampleSession());
    expect(book.list()).toEqual([]);
    expect((await readdir(root)).sort()).toEqual(["hoje.json", kept ?? ""].sort());
  });

  vaultTest("hoje.json com esquema errado também é guardado como inválido", async (roots) => {
    const { root, repo } = await setup(roots.make);
    await writeFile(join(root, "hoje.json"), JSON.stringify({ version: 1 }));
    expect(await repo.readToday()).toBeNull();
    expect((await readdir(root)).some((n) => n.startsWith("hoje.invalid-"))).toBe(true);
  });

  vaultTest("hoje.json de versão mais nova fica no lugar, com aviso, e não é arquivado nem sobrescrito", async (roots) => {
    const { root, book, repo } = await setup(roots.make);
    const text = JSON.stringify({ ...sampleSession("2026-11-29"), version: 2 });
    await writeFile(join(root, "hoje.json"), text);
    expect(await repo.readToday()).toBeNull();
    await repo.archiveToday();
    await expect(repo.writeToday(sampleSession())).rejects.toBeInstanceOf(NewerFileError);
    expect(await readdir(root)).toEqual(["hoje.json"]);
    expect(await readFile(join(root, "hoje.json"), "utf8")).toBe(text);
    expect(book.list()).toMatchObject([{ path: "hoje.json", newer: true }]);
  });

  vaultTest("listSessions devolve só as sessões desde a data, em ordem, e ignora as inválidas", async (roots) => {
    const { root, book, repo } = await setup(roots.make);
    for (const date of ["2026-11-27", "2026-11-29", "2026-11-28"]) {
      await repo.writeToday(sampleSession(date));
      await repo.archiveToday();
    }
    await writeFile(join(root, "sessoes", "2026-11-30.json"), "nada");
    await writeFile(join(root, "sessoes", "anotacoes.txt"), "ignorado");

    const sessions = await repo.listSessions("2026-11-28");
    expect(sessions.map((s) => s.date)).toEqual(["2026-11-28", "2026-11-29"]);
    expect(book.list().map((i) => i.path)).toEqual(["sessoes/2026-11-30.json"]);

    const all = await repo.listSessions("2026-11-01");
    expect(all.map((s) => s.date)).toEqual(["2026-11-27", "2026-11-28", "2026-11-29"]);
  });

  vaultTest("arquivar ocupa o primeiro sufixo livre e não toca nos já arquivados", async (roots) => {
    const { root, repo } = await setup(roots.make);
    const dir = join(root, "sessoes");
    await mkdir(dir);
    await writeFile(join(dir, "2026-11-30.json"), "um");
    await writeFile(join(dir, "2026-11-30-3.json"), "tres");
    for (const rationale of ["b", "d"]) {
      await repo.writeToday(sampleSession("2026-11-30", { rationale }));
      await repo.archiveToday();
    }
    expect(await readFile(join(dir, "2026-11-30.json"), "utf8")).toBe("um");
    expect(await readFile(join(dir, "2026-11-30-3.json"), "utf8")).toBe("tres");
    expect(await readFile(join(dir, "2026-11-30-2.json"), "utf8")).toContain('"b"');
    expect(await readFile(join(dir, "2026-11-30-4.json"), "utf8")).toContain('"d"');
  });
});
