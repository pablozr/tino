import { copyFile, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import { openIndexDatabase } from "./open-database.ts";
import { SCHEMA_VERSION } from "./schema.ts";

const tables = (db: DatabaseSync) =>
  db.prepare("SELECT name FROM sqlite_master WHERE type = 'table' ORDER BY name").all().map((row) => row["name"]);

it("openIndexDatabase tem FTS5 e acha sem acento", () => {
  const db = openIndexDatabase(":memory:", "C:/vault");
  try {
    expect(db.prepare("SELECT sqlite_compileoption_used('ENABLE_FTS5') AS fts").get()).toEqual({ fts: 1 });
    db.prepare("INSERT INTO search (path, kind, course_id, lesson_id, title, body) VALUES ('a', 'lesson', 'c', 'l', 'Idempotência de filas', '')").run();
    expect(db.prepare("SELECT path FROM search WHERE search MATCH 'idempotencia'").all()).toHaveLength(1);
  } finally {
    db.close();
  }
});

describe("openIndexDatabase em disco", () => {
  let dir: string | undefined;
  const open: DatabaseSync[] = [];

  beforeAll(async () => {
    dir = await mkdtemp(join(tmpdir(), "tino-index-"));
    const db = openIndexDatabase(join(dir, "seed.sqlite"), "C:/vault");
    try {
      db.prepare("INSERT INTO completions (course_id, lesson_id, completed_at) VALUES ('c', 'l', '2026-01-01')").run();
    } finally {
      db.close();
    }
  });

  afterEach(() => {
    for (const db of open.splice(0)) if (db.isOpen) db.close();
  });

  afterAll(async () => {
    if (dir !== undefined) await rm(dir, { recursive: true, force: true });
  });

  function openDb(file: string, vaultRoot = "C:/vault"): DatabaseSync {
    const db = openIndexDatabase(file, vaultRoot);
    open.push(db);
    return db;
  }

  async function copySeed(name: string): Promise<string> {
    const file = join(dir!, name);
    await copyFile(join(dir!, "seed.sqlite"), file);
    return file;
  }

  it("cria o esquema, a versão e o vault_root", () => {
    const db = openDb(join(dir!, "nova", "index.sqlite"));
    expect(tables(db)).toEqual(expect.arrayContaining(["documents", "lessons", "search", "completions"]));
    expect(db.prepare("PRAGMA user_version").get()).toEqual({ user_version: SCHEMA_VERSION });
    expect(db.prepare("SELECT value FROM meta WHERE key = 'vault_root'").get()).toEqual({ value: "C:/vault" });
  });

  it("mantém o banco quando versão e vault_root conferem", async () => {
    const file = await copySeed("same.sqlite");
    expect(openDb(file).prepare("SELECT course_id FROM completions").all()).toHaveLength(1);
  });

  it("recria quando user_version é diferente", async () => {
    const file = await copySeed("old.sqlite");
    const old = new DatabaseSync(file);
    try {
      old.exec("PRAGMA user_version = 99");
    } finally {
      old.close();
    }
    const db = openDb(file);
    expect(db.prepare("SELECT course_id FROM completions").all()).toHaveLength(0);
    expect(db.prepare("PRAGMA user_version").get()).toEqual({ user_version: SCHEMA_VERSION });
  });

  it("recria quando o arquivo é lixo binário", async () => {
    const file = join(dir!, "corrupt.sqlite");
    await writeFile(file, Buffer.alloc(4096, 0xab));
    expect(tables(openDb(file))).toContain("documents");
  });

  it("recria quando o vault_root é outro", async () => {
    const file = await copySeed("another-vault.sqlite");
    const db = openDb(file, "C:/vault-b");
    expect(db.prepare("SELECT course_id FROM completions").all()).toHaveLength(0);
    expect(db.prepare("SELECT value FROM meta WHERE key = 'vault_root'").get()).toEqual({ value: "C:/vault-b" });
  });

  it("falha quando o caminho do arquivo é uma pasta", () => {
    expect(() => openDb(dir!)).toThrow();
  });
});
