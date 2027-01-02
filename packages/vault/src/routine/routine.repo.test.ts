import { readdir, readFile, rename, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { emptyRoutine } from "@tino/core";
import type { Routine } from "@tino/core";
import { afterEach, describe, expect, vi } from "vitest";
import { createIssueBook } from "../fs/issue-book.ts";
import { vaultTest } from "../testing/vault.test-data.ts";
import { createRoutineRepo } from "./routine.repo.ts";

vi.mock("node:fs/promises", async (importOriginal) => {
  const fs = await importOriginal<typeof import("node:fs/promises")>();
  return { ...fs, rename: vi.fn(fs.rename) };
});

const routine: Routine = {
  version: 1,
  days: [{ weekday: 1, cue: "Depois do jantar", time: "19:30", minutes: 25 }, { weekday: 6, cue: null, time: null, minutes: 60 }],
  slack: 1,
  closedWeek: "2026-12-28",
};
const byHand = JSON.stringify({ ...routine, slack: 0 });

describe("routine.repo", () => {
  afterEach(() => vi.mocked(rename).mockClear());

  vaultTest("devolve a rotina vazia quando não há arquivo e faz ida e volta", async (roots) => {
    const root = await roots.make();
    const book = createIssueBook();
    const repo = createRoutineRepo(root, book);
    expect(await repo.readRoutine()).toEqual({ routine: emptyRoutine(), revision: null, issue: null });

    const written = await repo.writeRoutine(routine, null);
    expect(written).toEqual({ ok: true, revision: expect.any(String) });
    expect(await repo.readRoutine()).toEqual({ routine, revision: written.ok && written.revision, issue: null });
    expect(await readdir(root)).toEqual(["rotina.json"]);
    expect(book.list()).toEqual([]);
  });

  vaultTest("arquivo inválido vira aviso e fica intacto na leitura e na gravação", async (roots) => {
    const root = await roots.make();
    const file = join(root, "rotina.json");
    for (const text of ["{ quebrado", '{"version":1,"days":[],"slack":2,"closedWeek":null}', ""]) {
      const book = createIssueBook();
      const repo = createRoutineRepo(root, book);
      await writeFile(file, text);
      const read = await repo.readRoutine();
      expect(read).toEqual({ routine: emptyRoutine(), revision: null, issue: { path: "rotina.json", message: expect.stringContaining("rotina.json inválido") } });
      expect(book.list()).toEqual([read.issue]);
      expect(await repo.writeRoutine(routine, null)).toEqual({ ok: false, reason: "invalid" });
      expect(await readFile(file, "utf8")).toBe(text);
      expect(await readdir(root)).toEqual(["rotina.json"]);
    }
  });

  vaultTest("rotina de versão mais nova do Tino fica intacta e recusa a gravação com o motivo", async (roots) => {
    const root = await roots.make();
    const file = join(root, "rotina.json");
    const text = JSON.stringify({ ...routine, version: 2 });
    await writeFile(file, text);
    const book = createIssueBook();
    const repo = createRoutineRepo(root, book);
    expect((await repo.readRoutine()).issue).toMatchObject({ path: "rotina.json", newer: true });
    expect(book.list()).toMatchObject([{ path: "rotina.json", newer: true }]);
    await expect(repo.writeRoutine(routine, null)).rejects.toThrow("versão mais nova do Tino");
    expect(await readFile(file, "utf8")).toBe(text);
  });

  vaultTest("o aviso some quando o arquivo é corrigido ou apagado", async (roots) => {
    const root = await roots.make();
    const file = join(root, "rotina.json");
    const book = createIssueBook();
    const repo = createRoutineRepo(root, book);
    await writeFile(file, "{");
    await repo.readRoutine();
    await writeFile(file, byHand);
    await repo.readRoutine();
    expect(book.list()).toEqual([]);

    await writeFile(file, "{");
    await repo.readRoutine();
    await rm(file);
    await repo.readRoutine();
    expect(book.list()).toEqual([]);
  });

  vaultTest("não grava sobre um arquivo editado, criado ou apagado depois da leitura", async (roots) => {
    const root = await roots.make();
    const file = join(root, "rotina.json");
    const repo = createRoutineRepo(root, createIssueBook());
    await writeFile(file, byHand);
    expect(await repo.writeRoutine(routine, null)).toEqual({ ok: false, reason: "changed" });

    const { revision } = await repo.readRoutine();
    await writeFile(file, `${byHand}\n`);
    expect(await repo.writeRoutine(routine, revision)).toEqual({ ok: false, reason: "changed" });
    expect(await readFile(file, "utf8")).toBe(`${byHand}\n`);

    const latest = await repo.readRoutine();
    await rm(file);
    expect(await repo.writeRoutine(routine, latest.revision)).toEqual({ ok: false, reason: "changed" });
    expect(await readdir(root)).toEqual([]);
  });

  vaultTest("mantém a edição feita enquanto o arquivo estava preso por um editor", async (roots) => {
    const root = await roots.make();
    const file = join(root, "rotina.json");
    const repo = createRoutineRepo(root, createIssueBook());
    await repo.writeRoutine(routine, null);
    const { revision } = await repo.readRoutine();
    vi.mocked(rename).mockImplementationOnce(async () => {
      await writeFile(file, byHand);
      throw Object.assign(new Error("arquivo em uso"), { code: "EBUSY" });
    });

    expect(await repo.writeRoutine({ ...routine, slack: 1 }, revision)).toEqual({ ok: false, reason: "changed" });
    expect(await readFile(file, "utf8")).toBe(byHand);
    expect(await readdir(root)).toEqual(["rotina.json"]);
  });

  vaultTest("recusa gravar uma rotina que não saberia ler", async (roots) => {
    const root = await roots.make();
    const repo = createRoutineRepo(root, createIssueBook());
    await expect(repo.writeRoutine({ ...routine, slack: 2 }, null)).rejects.toThrow("rotina.json inválido");
    expect(await readdir(root)).toEqual([]);
  });
});
