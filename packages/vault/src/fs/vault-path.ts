import { constants, lstatSync, realpathSync } from "node:fs";
import type { Stats } from "node:fs";
import { open } from "node:fs/promises";
import type { FileHandle } from "node:fs/promises";
import { basename, dirname, isAbsolute, join, parse, relative, resolve, sep } from "node:path";

type PathKind = "file" | "directory";

export class VaultPathError extends Error {}

function assertEntry(info: Stats, label: string, kind: PathKind): void {
  if (info.isSymbolicLink()) throw new VaultPathError(`Link simbólico ou junção recusado no cofre: "${label}".`);
  if (kind === "directory" ? !info.isDirectory() : !info.isFile() || info.nlink > 1) {
    throw new VaultPathError(`Tipo de caminho recusado no cofre: "${label}".`);
  }
}

export function resolveVaultRoot(configured: string): string {
  if (!configured.trim()) throw new Error("Raiz do cofre inválida.");
  let parent = resolve(configured);
  const missing: string[] = [];
  while (parent !== parse(parent).root && !lstatSync(parent, { throwIfNoEntry: false })) {
    missing.unshift(basename(parent));
    parent = dirname(parent);
  }
  // Resolve apenas a parte existente para manter a criação da pasta sob demanda.
  const root = join(realpathSync.native(parent), ...missing);
  vaultPathInfo(root, root, "directory");
  return root;
}

export async function skipBlockedPath<T>(read: () => Promise<T>, log: (message: string) => void): Promise<T | null> {
  try {
    return await read();
  } catch (error) {
    if (!(error instanceof VaultPathError)) throw error;
    log(error.message);
    return null;
  }
}

/** Trocas seguidas do mesmo arquivo que a abertura tolera antes de desistir. */
const SWAP_RETRIES = 5;

export async function openVaultFile(root: string, path: string, flags: number): Promise<FileHandle> {
  for (let attempt = 0; ; attempt++) {
    const handle = await openChecked(root, path, flags);
    if (handle) return handle;
    if (attempt === SWAP_RETRIES) throw new VaultPathError("Caminho do cofre mudou durante a abertura.");
  }
}

/** `null` se o arquivo foi trocado ou tirado do lugar entre abrir e conferir: uma gravação ou a quarentena, e vale abrir de novo. */
async function openChecked(root: string, path: string, flags: number): Promise<FileHandle | null> {
  vaultPathInfo(root, path, "file");
  const handle = await open(path, flags | (constants.O_NOFOLLOW ?? 0) | (constants.O_NONBLOCK ?? 0));
  try {
    const opened = await handle.stat();
    assertEntry(opened, relative(root, path), "file");
    const current = vaultPathInfo(root, path, "file");
    if (!current || current.dev !== opened.dev || current.ino !== opened.ino) {
      await handle.close();
      return null;
    }
    return handle;
  } catch (error) {
    await handle.close();
    throw error;
  }
}

/** Confere cada componente antes do I/O. Caminhos ausentes podem ser criados pelos repositórios. */
export function vaultPathInfo(root: string, path: string, kind: PathKind): Stats | undefined {
  if (!isAbsolute(root) || root === parse(root).root) throw new Error("Raiz do cofre inválida.");
  const local = relative(root, path);
  const parts = local === "" ? [] : local.split(sep);
  if (!isAbsolute(path) || path.split(/[\\/]/).includes("..") || isAbsolute(local) || parts[0] === ".." || (parts.length === 0 && kind === "file")) {
    throw new Error("Caminho fora da raiz do cofre.");
  }

  let info = lstatSync(root, { throwIfNoEntry: false });
  if (info) assertEntry(info, "raiz", "directory");
  let current = root;
  for (const [index, part] of parts.entries()) {
    if (!info) return undefined;
    current = join(current, part);
    info = lstatSync(current, { throwIfNoEntry: false });
    if (info) assertEntry(info, parts.slice(0, index + 1).join("/"), index === parts.length - 1 ? kind : "directory");
  }
  return info;
}
