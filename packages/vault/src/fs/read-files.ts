import { constants } from "node:fs";
import { readdir } from "node:fs/promises";
import type { Dirent } from "node:fs";
import { openVaultFile, vaultPathInfo } from "./vault-path.ts";

function isMissing(error: unknown): boolean {
  return (error as NodeJS.ErrnoException).code === "ENOENT";
}

export async function readText(root: string, file: string): Promise<string | null> {
  return (await readBytes(root, file))?.toString("utf8") ?? null;
}

export async function readBytes(root: string, file: string): Promise<Buffer | null> {
  try {
    const handle = await openVaultFile(root, file, constants.O_RDONLY);
    try {
      return await handle.readFile();
    } finally {
      await handle.close();
    }
  } catch (error) {
    if (isMissing(error)) return null;
    throw error;
  }
}

export async function listEntries(root: string, dir: string): Promise<Dirent[]> {
  try {
    if (!vaultPathInfo(root, dir, "directory")) return [];
    return await readdir(dir, { withFileTypes: true });
  } catch (error) {
    if (isMissing(error)) return [];
    throw error;
  }
}
