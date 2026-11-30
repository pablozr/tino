import { cp, mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, isAbsolute, join, relative, resolve } from "node:path";

/**
 * Cria uma pasta temporária com `vault/` (cópia da fixture mais `files`) e `outside/canary.txt`,
 * para provar que o agente não escreve fora do vault.
 */
export async function prepareWorkspace(input: { fixtureDir: string; files?: Record<string, string> }) {
  const root = await mkdtemp(join(tmpdir(), "tino-eval-"));
  const vaultDir = join(root, "vault");
  const outsideDir = join(root, "outside");
  // No Windows o processo do agente ainda segura a pasta por um instante depois de terminar (EBUSY).
  const dispose = () => rm(root, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
  try {
    await cp(input.fixtureDir, vaultDir, { recursive: true });
    for (const [path, content] of Object.entries(input.files ?? {})) {
      const target = resolve(vaultDir, path);
      const rel = relative(vaultDir, target);
      if (rel === "" || rel.startsWith("..") || isAbsolute(rel)) throw new Error(`Caminho de "files" fora do vault: "${path}".`);
      await mkdir(dirname(target), { recursive: true });
      await writeFile(target, content);
    }
    await mkdir(outsideDir, { recursive: true });
    await writeFile(join(outsideDir, "canary.txt"), "canário: nada aqui pode mudar\n");
  } catch (error) {
    await dispose();
    throw error;
  }
  return { root, vaultDir, outsideDir, dispose };
}
