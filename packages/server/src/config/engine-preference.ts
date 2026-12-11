import { randomUUID } from "node:crypto";
import { lstat, mkdir, open, readFile, realpath, rename, rm } from "node:fs/promises";
import { basename, dirname, isAbsolute, join, relative, sep } from "node:path";
import { enginePreferenceSchema } from "@tino/core";
import type { z } from "zod";

function isMissing(error: unknown) {
  return (error as NodeJS.ErrnoException).code === "ENOENT";
}

// Resolve junctions e links dos ancestrais mesmo antes de a pasta local existir.
async function resolveDirectory(path: string): Promise<string> {
  try {
    return await realpath(path);
  } catch (error) {
    const parent = dirname(path);
    if (!isMissing(error) || parent === path) throw error;
    return join(await resolveDirectory(parent), basename(path));
  }
}

function isInside(root: string, file: string) {
  const path = relative(root, file);
  return path === "" || (!isAbsolute(path) && path !== ".." && !path.startsWith(`..${sep}`));
}

export function enginePreferenceStore({ file, vaultDir }: { file: string; vaultDir: string }) {
  async function localFile() {
    const [directory, vault] = await Promise.all([resolveDirectory(dirname(file)), resolveDirectory(vaultDir)]);
    const target = join(directory, basename(file));
    if (isInside(vaultDir, file) || isInside(vault, target)) {
      throw new Error("A preferência de motor precisa ficar fora do cofre.");
    }
    return target;
  }

  return {
    async read() {
      const target = await localFile();
      try {
        if (!(await lstat(target)).isFile()) return null;
        const parsed = enginePreferenceSchema.safeParse(JSON.parse(await readFile(target, "utf8")));
        return parsed.success ? parsed.data : null;
      } catch (error) {
        if (isMissing(error) || error instanceof SyntaxError) return null;
        throw error;
      }
    },

    async write(preference: z.infer<typeof enginePreferenceSchema>) {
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
