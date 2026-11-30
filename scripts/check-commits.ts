import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";

// Uso:
//   node scripts/check-commits.ts <intervalo-git>   ex.: origin/main..HEAD
//   node scripts/check-commits.ts --message "<texto>"
//   node scripts/check-commits.ts --stdin
// Valida só o que recebe; nunca o histórico inteiro.

const TYPES = "feat|fix|docs|chore|refactor|test|ci|perf|build|revert";
const FIRST_LINE = new RegExp(`^(?:${TYPES})(?:\\([a-z0-9][a-z0-9-]*\\))?!?: (.+)$`);
const ATTRIBUTION = [/^\s*co-authored-by\s*:/im, /generated with/i];
const MAX_FIRST_LINE = 100;

function problemsOf(message: string): string[] {
  const problems: string[] = [];
  const first = message.split(/\r?\n/)[0] ?? "";
  const match = FIRST_LINE.exec(first);
  if (!match) {
    problems.push(`primeira linha fora do formato "type(scope)?: summary" (tipos: ${TYPES.replaceAll("|", ", ")})`);
  } else {
    const summary = match[1] ?? "";
    if (!/^[\p{Ll}\p{N}`]/u.test(summary)) problems.push("o resumo deve começar com letra minúscula");
    if (summary.endsWith(".")) problems.push("o resumo não pode terminar com ponto final");
  }
  if (first.length > MAX_FIRST_LINE) problems.push(`primeira linha com ${first.length} caracteres (máximo ${MAX_FIRST_LINE})`);
  if (ATTRIBUTION.some((pattern) => pattern.test(message))) problems.push("linha de atribuição não é permitida (Co-Authored-By, Generated with)");
  return problems;
}

function readMessages(args: string[]): string[] {
  const [flag, value] = args;
  if (flag === "--message" && value !== undefined) return [value];
  if (flag === "--stdin") return [readFileSync(0, "utf8")];
  if (flag === undefined || flag.startsWith("-")) {
    console.error("uso: node scripts/check-commits.ts <intervalo-git> | --message <texto> | --stdin");
    process.exit(2);
  }
  const out = execFileSync("git", ["log", "--no-merges", "--format=%H%x1f%B%x1e", flag], { encoding: "utf8" });
  return out
    .split("\x1e")
    .map((entry) => entry.trim())
    .filter((entry) => entry !== "")
    .map((entry) => {
      const [hash = "", ...rest] = entry.split("\x1f");
      return `${hash.slice(0, 7)}\x1f${rest.join("\x1f")}`;
    });
}

let failed = 0;
const messages = readMessages(process.argv.slice(2));
for (const raw of messages) {
  const [prefix, body] = raw.includes("\x1f") ? raw.split("\x1f") : ["mensagem", raw];
  const message = (body ?? "").trim();
  const problems = problemsOf(message);
  if (problems.length === 0) continue;
  failed += 1;
  console.error(`${prefix}: ${message.split(/\r?\n/)[0] ?? ""}`);
  for (const problem of problems) console.error(`  - ${problem}`);
}

if (failed > 0) {
  console.error(`check-commits: ${failed} de ${messages.length} mensagem(ns) inválida(s)`);
  process.exit(1);
}
console.log(`check-commits: ok (${messages.length})`);
