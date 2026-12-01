import { appendFile, rm } from "node:fs/promises";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { createSqliteIndex } from "@tino/index";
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
