import { mkdirSync, rmSync } from "node:fs";
import { dirname } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { z } from "zod";
import { SCHEMA_SQL, SCHEMA_VERSION } from "./schema.ts";

const MEMORY = ":memory:";

function connect(file: string): DatabaseSync {
  if (file !== MEMORY) mkdirSync(dirname(file), { recursive: true });
  const db = new DatabaseSync(file, { timeout: 2000, enableForeignKeyConstraints: true, defensive: true });
  try {
    if (file !== MEMORY) db.exec("PRAGMA journal_mode = WAL");
    db.exec("PRAGMA synchronous = NORMAL");
  } catch (error) {
    db.close();
    throw error;
  }
  return db;
}

/** Abre o banco existente se ele serve a este vault e a esta versão do esquema; senão, devolve null. */
function reuse(file: string, vaultRoot: string): DatabaseSync | null {
  let db: DatabaseSync | null = null;
  try {
    db = connect(file);
    const { user_version } = z.object({ user_version: z.number() }).parse(db.prepare("PRAGMA user_version").get());
    if (user_version !== SCHEMA_VERSION) throw new Error("versão do esquema diferente");
    const { quick_check } = z.object({ quick_check: z.string() }).parse(db.prepare("PRAGMA quick_check").get());
    if (quick_check !== "ok") throw new Error("banco corrompido");
    const row = z.object({ value: z.string() }).parse(db.prepare("SELECT value FROM meta WHERE key = 'vault_root'").get());
    if (row.value !== vaultRoot) throw new Error("banco de outro vault");
    return db;
  } catch {
    db?.close();
    return null;
  }
}

/** Apaga o banco e seus arquivos auxiliares do WAL. */
export function deleteIndexFiles(file: string): void {
  for (const suffix of ["", "-wal", "-shm"]) rmSync(file + suffix, { force: true });
}

/** Abre o índice; recria o banco (apagando o arquivo) quando ele não serve mais. */
export function openIndexDatabase(file: string, vaultRoot: string): DatabaseSync {
  const existing = reuse(file, vaultRoot);
  if (existing) return existing;

  if (file !== MEMORY) deleteIndexFiles(file);
  const db = connect(file);
  try {
    db.exec("BEGIN");
    db.exec(SCHEMA_SQL);
    db.exec(`PRAGMA user_version = ${SCHEMA_VERSION}`);
    db.prepare("INSERT INTO meta (key, value) VALUES ('vault_root', ?), ('built_at', ?)").run(vaultRoot, new Date().toISOString());
    db.exec("COMMIT");
  } catch (error) {
    db.close();
    throw error;
  }
  return db;
}
