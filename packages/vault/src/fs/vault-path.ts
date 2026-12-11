import { constants, lstatSync } from "node:fs";
import type { Stats } from "node:fs";
import { open } from "node:fs/promises";
import type { FileHandle } from "node:fs/promises";
import { isAbsolute, join, parse, relative, sep } from "node:path";

type PathKind = "file" | "directory";

function assertEntry(info: Stats, label: string, kind: PathKind): void {
  if (info.isSymbolicLink()) throw new Error(`Link simbólico ou junção recusado no cofre: "${label}".`);
  if (kind === "directory" ? !info.isDirectory() : !info.isFile() || info.nlink > 1) {
    throw new Error(`Tipo de caminho recusado no cofre: "${label}".`);
  }
}

function rootInfo(root: string): Stats | undefined {
  const volume = parse(root).root;
  if (!isAbsolute(root) || root === volume) throw new Error("Raiz do cofre inválida.");
  let current = volume;
  let info: Stats | undefined;
  for (const part of relative(volume, root).split(sep)) {
    current = join(current, part);
    info = lstatSync(current, { throwIfNoEntry: false });
    if (!info) return undefined;
    assertEntry(info, "raiz", "directory");
  }
  return info;
}

export async function openVaultFile(root: string, path: string, flags: number): Promise<FileHandle> {
  vaultPathInfo(root, path, "file");
  const handle = await open(path, flags | (constants.O_NOFOLLOW ?? 0) | (constants.O_NONBLOCK ?? 0));
  try {
    const opened = await handle.stat();
    assertEntry(opened, relative(root, path), "file");
    const current = vaultPathInfo(root, path, "file");
    if (!current || current.dev !== opened.dev || current.ino !== opened.ino) {
      throw new Error("Caminho do cofre mudou durante a abertura.");
    }
    return handle;
  } catch (error) {
    await handle.close();
    throw error;
  }
}

/** Confere cada componente antes do I/O. Caminhos ausentes podem ser criados pelos repositórios. */
export function vaultPathInfo(root: string, path: string, kind: PathKind): Stats | undefined {
  const local = relative(root, path);
  const parts = local === "" ? [] : local.split(sep);
  if (!isAbsolute(path) || path.split(/[\\/]/).includes("..") || isAbsolute(local) || parts[0] === ".." || (parts.length === 0 && kind === "file")) {
    throw new Error("Caminho fora da raiz do cofre.");
  }

  let info = rootInfo(root);
  let current = root;
  for (const [index, part] of parts.entries()) {
    if (!info) return undefined;
    current = join(current, part);
    info = lstatSync(current, { throwIfNoEntry: false });
    if (info) assertEntry(info, parts.slice(0, index + 1).join("/"), index === parts.length - 1 ? kind : "directory");
  }
  return info;
}
