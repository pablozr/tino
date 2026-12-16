import { cp, mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import type { VaultPort } from "@tino/core";
import { createFileVault } from "@tino/vault";

const fixtureDir = join(dirname(fileURLToPath(import.meta.url)), "..", "..", "scripts", "fixtures", "vault");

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
    /** Pasta das preferências do computador. Fica fora do cofre, porque o servidor recusa gravá-las dentro dele. */
    async makePreferenceDir(): Promise<string> {
      const dir = await mkdtemp(join(tmpdir(), "tino-server-preference-"));
      made.push(dir);
      return dir;
    },
    async cleanup(): Promise<void> {
      await Promise.all(made.splice(0).map((dir) => rm(dir, { recursive: true, force: true })));
    },
  };
}
