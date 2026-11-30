import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { DatabaseSync } from "node:sqlite";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { openIndexDatabase } from "./open-database.ts";
import { SCHEMA_VERSION } from "./schema.ts";

let dir: string;
let open: DatabaseSync[];

beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), "tino-index-"));
  open = [];
});

afterEach(async () => {
  for (const db of open) if (db.isOpen) db.close();
  await rm(dir, { recursive: true, force: true });
});

function openDb(file: string, vaultRoot = "C:/vault"): DatabaseSync {
  const db = openIndexDatabase(file, vaultRoot);
  open.push(db);
  return db;
}

const tables = (db: DatabaseSync) =>
  db.prepare("SELECT name FROM sqlite_master WHERE type = 'table' ORDER BY name").all().map((row) => row["name"]);

describe("openIndexDatabase", () => {
  it("cria o esquema, a versão e o vault_root", () => {
    const db = openDb(join(dir, "nova", "index.sqlite"));
    expect(tables(db)).toEqual(expect.arrayContaining(["documents", "lessons", "search", "completions"]));
    expect(db.prepare("PRAGMA user_version").get()).toEqual({ user_version: SCHEMA_VERSION });
    expect(db.prepare("SELECT value FROM meta WHERE key = 'vault_root'").get()).toEqual({ value: "C:/vault" });
  });

  it("tem FTS5 e acha sem acento", () => {
    const db = openDb(":memory:");
    expect(db.prepare("SELECT sqlite_compileoption_used('ENABLE_FTS5') AS fts").get()).toEqual({ fts: 1 });
    db.prepare("INSERT INTO search (path, kind, course_id, lesson_id, title, body) VALUES ('a', 'lesson', 'c', 'l', 'Idempotência de filas', '')").run();
    expect(db.prepare("SELECT path FROM search WHERE search MATCH 'idempotencia'").all()).toHaveLength(1);
  });

  it("mantém o banco quando versão e vault_root conferem", () => {
    const file = join(dir, "index.sqlite");
    const first = openDb(file);
    first.prepare("INSERT INTO completions (course_id, lesson_id, completed_at) VALUES ('c', 'l', '2026-01-01')").run();
    first.close();
    expect(openDb(file).prepare("SELECT course_id FROM completions").all()).toHaveLength(1);
  });

  it("recria quando user_version é diferente", () => {
    const file = join(dir, "index.sqlite");
    const first = openDb(file);
    first.prepare("INSERT INTO completions (course_id, lesson_id, completed_at) VALUES ('c', 'l', '2026-01-01')").run();
    first.exec("PRAGMA user_version = 99");
    first.close();
    const db = openDb(file);
    expect(db.prepare("SELECT course_id FROM completions").all()).toHaveLength(0);
    expect(db.prepare("PRAGMA user_version").get()).toEqual({ user_version: SCHEMA_VERSION });
  });

  it("recria quando o arquivo é lixo binário", async () => {
    const file = join(dir, "index.sqlite");
    await writeFile(file, Buffer.alloc(4096, 0xab));
    expect(tables(openDb(file))).toContain("documents");
  });

  it("recria quando o vault_root é outro", () => {
    const file = join(dir, "index.sqlite");
    const first = openDb(file, "C:/vault-a");
    first.prepare("INSERT INTO completions (course_id, lesson_id, completed_at) VALUES ('c', 'l', '2026-01-01')").run();
    first.close();
    const db = openDb(file, "C:/vault-b");
    expect(db.prepare("SELECT course_id FROM completions").all()).toHaveLength(0);
    expect(db.prepare("SELECT value FROM meta WHERE key = 'vault_root'").get()).toEqual({ value: "C:/vault-b" });
  });

  it("falha quando o caminho do arquivo é uma pasta", () => {
    expect(() => openDb(dir)).toThrow();
  });
});
