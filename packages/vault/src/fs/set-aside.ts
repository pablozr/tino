import { constants, readdirSync } from "node:fs";
import type { Dirent } from "node:fs";
import { access, copyFile } from "node:fs/promises";
import { basename, dirname, extname, join } from "node:path";
import type { Result, VaultIssue } from "@tino/core";
import { SET_ASIDE_NAME, relativeToRoot } from "./paths.ts";
import { readBytes, readText } from "./read-files.ts";
import { vaultPathInfo } from "./vault-path.ts";

/** Nome livre `<nome>.invalid-<ts>.<ext>` ao lado do arquivo. */
export async function asidePath(file: string): Promise<string> {
  const stamp = new Date().toISOString().replace(/[:.]/g, "-");
  const ext = extname(file);
  const stem = join(dirname(file), `${basename(file, ext)}.invalid-${stamp}`);
  let target = `${stem}${ext}`;
  for (let n = 2; ; n++) {
    try {
      await access(target);
    } catch {
      return target;
    }
    target = `${stem}-${n}${ext}`;
  }
}

async function hasCopy(root: string, file: string): Promise<boolean> {
  const bytes = await readBytes(root, file);
  for (const entry of entriesOf(root, dirname(file))) {
    const match = SET_ASIDE_NAME.exec(entry.name);
    if (!match || `${match[1]}.${match[2]}` !== basename(file)) continue;
    try {
      if (bytes !== null && (await readBytes(root, join(dirname(file), entry.name)))?.equals(bytes)) return true;
    } catch {
      // Cópia travada ou recusada não conta: melhor guardar outra que perder o texto.
    }
  }
  return false;
}

async function copyAside(root: string, file: string): Promise<void> {
  vaultPathInfo(root, file, "file");
  // Uma gravação que falha e é repetida não deixa uma cópia igual por tentativa.
  if (await hasCopy(root, file)) return;
  const target = await asidePath(file);
  vaultPathInfo(root, target, "file");
  await copyFile(file, target, constants.COPYFILE_EXCL);
}

/** Um arquivo que o aluno editou e não dá para ler parece ausente para quem grava; a cópia evita perdê-lo. */
export async function keepUnreadable(root: string, file: string, parse: (text: string) => Result<unknown>): Promise<void> {
  const text = await readText(root, file);
  if (text !== null && !parse(text).ok) await copyAside(root, file);
}

function entriesOf(root: string, dir: string): Dirent[] {
  try {
    if (!vaultPathInfo(root, dir, "directory")) return [];
    return readdirSync(dir, { withFileTypes: true });
  } catch {
    // Pasta bloqueada ou ilegível: quem a lê já reclama; aqui só não há aviso para dar.
    return [];
  }
}

// Em .json o Tino segue com os registros legíveis, ou com o estado vazio; em .md (aula, curso, perfil e plano) ele grava uma versão nova por cima.
export function keptNotice(file: string, kept: string[]): string {
  const what = file.endsWith(".json")
    ? `O Tino não conseguiu ler ${file} por inteiro. Seguiu com o que deu para aproveitar ou, sem nada legível, recomeçou do zero. O arquivo antigo está`
    : `O Tino foi gravar ${file}, que não podia ser lido. A versão anterior foi`;
  return `${what} guardado como ${kept.join(", ")}. Apagar ou mover o arquivo guardado dispensa este aviso.`;
}

/** Os problemas do book mais um aviso por arquivo com cópia guardada: vem do disco, então sobrevive a gravações e reinícios. */
export function withSetAsideNotices(root: string, issues: VaultIssue[]): VaultIssue[] {
  const courses = entriesOf(root, join(root, "cursos")).filter((e) => e.isDirectory());
  // Só as pastas onde se guarda cópia: a raiz, as avaliações e cada curso.
  const dirs = [root, join(root, "avaliacoes"), ...courses.map((course) => join(root, "cursos", course.name))];
  const kept = new Map<string, string[]>();
  for (const dir of dirs) {
    for (const entry of entriesOf(root, dir)) {
      const match = SET_ASIDE_NAME.exec(entry.name);
      if (!match || !entry.isFile()) continue;
      const path = relativeToRoot(root, join(dir, `${match[1]}.${match[2]}`));
      kept.set(path, [...(kept.get(path) ?? []), entry.name].sort());
    }
  }
  const byPath = new Map(issues.map((issue) => [issue.path, issue]));
  for (const [path, names] of kept) {
    const issue = byPath.get(path);
    const current = issue?.message;
    // Logo após a quarentena o book já traz o aviso, junto do motivo.
    if (current !== undefined && names.every((name) => current.includes(name))) continue;
    const notice = keptNotice(basename(path), names);
    byPath.set(path, { ...issue, path, message: current === undefined ? notice : `${current} ${notice}` });
  }
  return [...byPath.values()];
}
