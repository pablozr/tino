import { constants } from "node:fs";
import { readdir } from "node:fs/promises";
import type { Dirent } from "node:fs";
import { retryBusy } from "./atomic-write.ts";
import { openVaultFile, skipBlockedPath, vaultPathInfo } from "./vault-path.ts";

function isMissing(error: unknown): boolean {
  return (error as NodeJS.ErrnoException).code === "ENOENT";
}

export async function readText(root: string, file: string): Promise<string | null> {
  return (await readBytes(root, file))?.toString("utf8") ?? null;
}

export async function readBytes(root: string, file: string): Promise<Buffer | null> {
  try {
    const handle = await retryBusy(() => openVaultFile(root, file, constants.O_RDONLY));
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

export async function listEntries(root: string, dir: string, log: (message: string) => void): Promise<Dirent[]> {
  const entries = await skipBlockedPath(async () => {
    try {
      if (!vaultPathInfo(root, dir, "directory")) return [];
      return await readdir(dir, { withFileTypes: true });
    } catch (error) {
      if (isMissing(error)) return [];
      throw error;
    }
  }, log);
  return entries ?? [];
}
