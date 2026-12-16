import { randomUUID } from "node:crypto";
import { lstat, mkdir, open, readFile, rename, rm } from "node:fs/promises";
import { basename, dirname, join } from "node:path";
import type { z } from "zod";
import { isInside, isMissing, resolveLocalPath } from "./local-path.ts";

/** JSON local por usuário, gravado de uma vez só e sempre fora do cofre. Arquivo ausente ou inválido é lido como `null`. */
export function localPreferenceStore<S extends z.ZodType>({ file, vaultDir, schema }: { file: string; vaultDir: string; schema: S }) {
  async function localFile() {
    const [directory, vault] = await Promise.all([resolveLocalPath(dirname(file)), resolveLocalPath(vaultDir)]);
    const target = join(directory, basename(file));
    if (isInside(vaultDir, file) || isInside(vault, target)) {
      throw new Error("A preferência local precisa ficar fora do cofre.");
    }
    return target;
  }

  return {
    async read() {
      const target = await localFile();
      try {
        if (!(await lstat(target)).isFile()) return null;
        const parsed = schema.safeParse(JSON.parse(await readFile(target, "utf8")));
        return parsed.success ? parsed.data : null;
      } catch (error) {
        if (isMissing(error) || error instanceof SyntaxError) return null;
        throw error;
      }
    },

    async write(preference: z.infer<S>) {
      const target = await localFile();
      await mkdir(dirname(target), { recursive: true });
      const temporary = `${target}.${randomUUID()}.tmp`;
      const handle = await open(temporary, "wx", 0o600);
      try {
        try {
          await handle.writeFile(JSON.stringify(preference) + "\n", "utf8");
          await handle.sync();
        } finally {
          await handle.close();
        }
        await rename(temporary, target);
      } catch (error) {
        await rm(temporary, { force: true }).catch(() => {});
        throw error;
      }
    },
  };
}
