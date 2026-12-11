import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative, sep } from "node:path";

const root = join(import.meta.dirname, "..");
const problems: string[] = [];
// Tipos internos de um pacote (não reexportados pelo index.ts) que podem ser exportados fora do core.
const internalTypeFiles = new Set([
  "packages/vault/src/fs/issue-book.ts",
  "packages/agent/src/config/limits.ts",
  "packages/agent/src/runtime/claude/query-fn.ts",
  "packages/agent/src/runtime/model-runtime.ts",
  "packages/agent/src/tools/tool-context.ts",
  "packages/agent/src/tools/tool-result.ts",
]);

function listDir(dir: string): string[] {
  try {
    return readdirSync(dir);
  } catch {
    return [];
  }
}

function walk(dir: string, out: string[]): void {
  for (const name of listDir(dir)) {
    if (name === "node_modules" || name === "dist") continue;
    const full = join(dir, name);
    if (statSync(full).isDirectory()) walk(full, out);
    else if (/\.tsx?$/.test(name) && !name.endsWith(".d.ts")) out.push(full);
  }
}

function sourceRoots(): string[] {
  const roots = [join(root, "scripts")];
  for (const group of ["packages", "apps"]) {
    for (const name of listDir(join(root, group))) {
      roots.push(join(root, group, name, "src"));
      if (group === "packages") roots.push(join(root, group, name, "scripts"));
    }
  }
  return roots;
}

function stripComments(text: string): string {
  return text.replace(/\/\*[\s\S]*?\*\//g, (m) => m.replace(/[^\n]/g, " ")).replace(/\/\/.*$/gm, "");
}

// Retorna as linhas (1-based) de instruções que não são `export ... from "..."` nem `export {}`.
function badIndexLines(text: string): number[] {
  const code = stripComments(text);
  const bad: number[] = [];
  const statement = /[^;]*?(?:;|$)/gs;
  const allowed = /^export\s+(?:type\s+)?(?:\*(?:\s+as\s+\w+)?|\{[^}]*\})\s+from\s+["'][^"']+["']\s*;?$|^export\s+\{\s*\}\s*;?$/;
  for (const match of code.matchAll(statement)) {
    const raw = match[0];
    const stmt = raw.trim();
    if (stmt === "" || allowed.test(stmt)) continue;
    const offset = (match.index ?? 0) + raw.length - raw.trimStart().length;
    bad.push(code.slice(0, offset).split("\n").length);
  }
  return bad;
}

for (const dir of sourceRoots()) {
  const files: string[] = [];
  walk(dir, files);
  for (const file of files) {
    const rel = relative(root, file).split(sep).join("/");
    const text = readFileSync(file, "utf8");
    const isIndex = /(^|\/)index\.ts$/.test(rel);
    if (isIndex) {
      for (const line of badIndexLines(text)) problems.push(`${rel}:${line}: index.ts só pode reexportar`);
    }
    // O index.ts só reexporta: um `export type { X } from` nele é a porta de saída de um tipo interno.
    if (!rel.startsWith("packages/core/") && !internalTypeFiles.has(rel) && !isIndex) {
      text.split(/\r?\n/).forEach((line, i) => {
        if (/^\s*export\s+(type|interface|enum)\b/.test(line)) {
          problems.push(`${rel}:${i + 1}: tipos exportados só em packages/core`);
        }
      });
    }
  }
}

if (problems.length > 0) {
  console.error(problems.join("\n"));
  process.exit(1);
}
console.log("check-purity: ok");
