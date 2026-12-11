import { appendFile, link, rename, rm, symlink } from "node:fs/promises";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { createSqliteIndex } from "@tino/index";
import { createFileVault } from "@tino/vault";
import { afterEach, describe, expect, it } from "vitest";
import { createScriptedTutor } from "../testing/fake-tutor-port.ts";
import { createTempVaults } from "../testing/temp-vault.ts";
import { createSerialQueue } from "../queue/serial-queue.ts";
import { createEnsureToday } from "../usecases/ensure-today.ts";

const vaults = createTempVaults();
afterEach(() => vaults.cleanup());

/** Todas as linhas das tabelas derivadas, sem a data de indexação. */
function dump(file: string): Record<string, string[]> {
  const db = new DatabaseSync(file, { readOnly: true });
  try {
    const names = db
      .prepare("SELECT name FROM sqlite_master WHERE type = 'table' ORDER BY name")
      .all()
      .map((row) => String(row["name"]))
      .filter((name) => name !== "meta" && !name.startsWith("search_"));
    return Object.fromEntries(
      names.map((name) => [
        name,
        db
          .prepare(`SELECT * FROM ${name}`)
          .all()
          .map(({ indexed_at: _indexedAt, ...rest }) => JSON.stringify(rest))
          .sort(),
      ]),
    );
  } finally {
    db.close();
  }
}

describe("índice reconstruível", () => {
  it("retira do índice apenas os itens bloqueados pelo cofre", async () => {
    const { root } = await vaults.make();
    const { root: otherRoot } = await vaults.make();
    const warnings: string[] = [];
    const vault = createFileVault({ root, log: (message) => warnings.push(message) });
    const file = join(otherRoot, "index.sqlite");
    const index = createSqliteIndex({ file, vaultRoot: root, source: vault });
    const ref = { courseId: "exemplo", lessonId: "02-segunda" };
    try {
      await index.sync();
      expect(await index.search({ text: "Segunda", kinds: ["lesson"] })).toHaveLength(1);
      expect(dump(file).completions).toHaveLength(1);

      const lesson = vault.lessonFilePath(ref);
      const otherLesson = join(otherRoot, "segunda.md");
      const progress = join(root, "progresso.json");
      const otherProgress = join(otherRoot, "progresso-vinculado.json");
      await rename(lesson, otherLesson);
      await link(otherLesson, lesson);
      await rename(progress, otherProgress);
      await link(otherProgress, progress);
      await symlink(join(otherRoot, "cursos", "exemplo"), join(root, "cursos", "atalho"), process.platform === "win32" ? "junction" : "dir");

      expect((await index.sync()).removed).toBe(2);
      expect(index.status().state).toBe("ready");
      expect(await index.search({ text: "Segunda", kinds: ["lesson"] })).toEqual([]);
      expect(await index.search({ text: "Primeira", kinds: ["lesson"] })).toHaveLength(1);
      expect(dump(file).completions).toEqual([]);
      expect(warnings).toContain('Tipo de caminho recusado no cofre: "cursos/exemplo/02-segunda.md".');
      expect(warnings).toContain('Link simbólico ou junção recusado no cofre: "cursos/atalho".');
      await expect(vault.readLesson(ref)).rejects.toThrow("caminho recusado");
    } finally {
      index.close();
    }
  });

  it("apagar o banco e sincronizar de novo dá o mesmo conteúdo de um índice novo", async () => {
    const { vault, root } = await vaults.make();
    const draft = { rationale: "Teste.", items: [{ kind: "lesson" as const, lessonRef: { courseId: "exemplo", lessonId: "02-segunda" } }] };
    const tutor = createScriptedTutor({ session: draft });
    await createEnsureToday({ vault, tutor, now: () => new Date(2026, 10, 29, 9, 0, 0), log: () => {}, serialize: createSerialQueue() }).ensure();
    await vault.archiveToday();

    const file = join(root, "index.sqlite");
    const open = (target: string) => createSqliteIndex({ file: target, vaultRoot: root, source: vault });

    const first = open(file);
    const initial = await first.sync();
    expect(initial.added).toBeGreaterThan(0);
    const history = await first.history({ since: null });
    expect(history.sessions).toHaveLength(1);

    await appendFile(vault.lessonFilePath({ courseId: "exemplo", lessonId: "02-segunda" }), "\nLinha nova depois do índice.\n", "utf8");
    first.markDirty();
    expect((await first.sync()).updated).toBe(1);
    const edited = dump(file);
    first.close();

    await rm(file);
    const recreated = open(file);
    await recreated.sync();
    expect(dump(file)).toEqual(edited);
    expect((await recreated.history({ since: null })).sessions).toEqual(history.sessions);
    recreated.close();

    const fresh = open(join(root, "outro.sqlite"));
    await fresh.sync();
    expect(dump(join(root, "outro.sqlite"))).toEqual(edited);
    fresh.close();
  });
});
