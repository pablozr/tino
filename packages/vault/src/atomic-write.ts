import { randomBytes } from "node:crypto";
import { mkdir, open, rename, rm } from "node:fs/promises";
import { dirname } from "node:path";

const RETRY_DELAYS_MS = [20, 40, 80, 160, 320];
const RETRYABLE_CODES = new Set(["EPERM", "EBUSY"]);

function sleep(ms: number): Promise<void> {
  return new Promise((done) => setTimeout(done, ms));
}

// No Windows, antivírus e editores seguram o arquivo por instantes e o rename falha com EPERM/EBUSY.
export async function renameWithRetry(from: string, to: string): Promise<void> {
  for (let attempt = 0; ; attempt++) {
    try {
      await rename(from, to);
      return;
    } catch (error) {
      const code = (error as NodeJS.ErrnoException).code;
      const delay = RETRY_DELAYS_MS[attempt];
      if (delay === undefined || code === undefined || !RETRYABLE_CODES.has(code)) throw error;
      await sleep(delay);
    }
  }
}

export async function writeFileAtomic(file: string, data: string): Promise<void> {
  await mkdir(dirname(file), { recursive: true });
  const temp = `${file}.tmp-${randomBytes(6).toString("hex")}`;
  try {
    const handle = await open(temp, "w");
    try {
      await handle.writeFile(data, "utf8");
      await handle.sync();
    } finally {
      await handle.close();
    }
    await renameWithRetry(temp, file);
  } catch (error) {
    await rm(temp, { force: true });
    throw error;
  }
}
