import { randomBytes } from "node:crypto";
import { mkdir, open, rename, rm } from "node:fs/promises";
import { dirname } from "node:path";
import { vaultPathInfo } from "./vault-path.ts";

const RETRY_DELAYS_MS = [20, 40, 80, 160, 320];
const RETRYABLE_CODES = new Set(["EPERM", "EBUSY"]);

function sleep(ms: number): Promise<void> {
  return new Promise((done) => setTimeout(done, ms));
}

export const isBusy = (error: unknown): boolean => RETRYABLE_CODES.has((error as NodeJS.ErrnoException).code ?? "");

// No Windows, antivírus e editores seguram o arquivo por instantes e abrir ou renomear falha com EPERM/EBUSY.
export async function retryBusy<T>(action: () => Promise<T>): Promise<T> {
  for (let attempt = 0; ; attempt++) {
    try {
      return await action();
    } catch (error) {
      const delay = RETRY_DELAYS_MS[attempt];
      if (delay === undefined || !isBusy(error)) throw error;
      await sleep(delay);
    }
  }
}

/** `beforeRename` roda a cada tentativa; se lançar, nada é renomeado. */
export async function renameWithRetry(root: string, from: string, to: string, beforeRename?: () => Promise<void>): Promise<void> {
  await retryBusy(async () => {
    await beforeRename?.();
    vaultPathInfo(root, from, "file");
    vaultPathInfo(root, to, "file");
    await rename(from, to);
  });
}

export async function writeFileAtomic(root: string, file: string, data: string, beforeReplace?: () => Promise<void>): Promise<void> {
  vaultPathInfo(root, file, "file");
  await mkdir(dirname(file), { recursive: true });
  const temp = `${file}.tmp-${randomBytes(6).toString("hex")}`;
  let created = false;
  try {
    vaultPathInfo(root, temp, "file");
    const handle = await open(temp, "wx");
    created = true;
    try {
      await handle.writeFile(data, "utf8");
      await handle.sync();
    } finally {
      await handle.close();
    }
    await renameWithRetry(root, temp, file, beforeReplace);
  } catch (error) {
    try {
      if (created && vaultPathInfo(root, temp, "file")) await rm(temp, { force: true });
    } catch {
      // A limpeza é uma tentativa. A falha da gravação continua sendo o erro da operação.
    }
    throw error;
  }
}
