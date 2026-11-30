import { cp, mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import type { VaultPort } from "@tino/core";
import { createFileVault } from "@tino/vault";

const fixtureDir = join(dirname(fileURLToPath(import.meta.url)), "..", "..", "scripts", "fixtures", "dados");

/** Vault real numa pasta temporária, copiada da fixture do smoke (curso `exemplo`, aula 01 concluída). */
export function createTempVaults() {
  const made: string[] = [];
  return {
    async make(): Promise<{ vault: VaultPort; root: string }> {
      const root = await mkdtemp(join(tmpdir(), "tino-server-"));
      made.push(root);
      await cp(fixtureDir, root, { recursive: true });
      return { vault: createFileVault({ root }), root };
    },
    async cleanup(): Promise<void> {
      await Promise.all(made.splice(0).map((dir) => rm(dir, { recursive: true, force: true })));
    },
  };
}
