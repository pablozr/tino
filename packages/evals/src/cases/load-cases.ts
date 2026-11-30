import { readdir, readFile, stat } from "node:fs/promises";
import { basename, join } from "node:path";
import { parse } from "yaml";
import { evalCaseSchema } from "@tino/core";
import type { EvalCase } from "@tino/core";
import { graders } from "../graders/registry.ts";

const RUBRICS = ["realism", "pressure", "didactics", "level-fit", "discovery-fit", "grading-fair"];
const SUFFIX = ".case.yaml";

async function isDirectory(path: string): Promise<boolean> {
  return (await stat(path).catch(() => null))?.isDirectory() === true;
}

function checkCase(kase: EvalCase, file: string): string[] {
  const problems: string[] = [];
  if (basename(file) !== `${kase.id}${SUFFIX}`) problems.push(`o arquivo deve se chamar ${kase.id}${SUFFIX}`);
  for (const entry of kase.expect.code) {
    const { grader: name, ...params } = entry;
    const grader = graders[name];
    if (!grader) {
      problems.push(`corretor "${name}" não existe`);
      continue;
    }
    const parsed = grader.params.safeParse(params);
    if (!parsed.success) {
      for (const issue of parsed.error.issues) problems.push(`corretor "${name}": ${issue.path.join(".") || "params"}: ${issue.message}`);
    }
  }
  for (const { rubric } of kase.expect.judge) {
    if (!RUBRICS.includes(rubric)) problems.push(`rubrica "${rubric}" não existe (use ${RUBRICS.join(", ")})`);
  }
  return problems;
}

/** Lê e valida `cases/**\/*.case.yaml`. Lança um erro único listando todos os problemas encontrados. */
export async function loadCases(dirs: { casesDir?: string; fixturesDir?: string } = {}): Promise<EvalCase[]> {
  const casesDir = dirs.casesDir ?? join(import.meta.dirname, "..", "..", "cases");
  const fixturesDir = dirs.fixturesDir ?? join(import.meta.dirname, "..", "..", "fixtures", "vaults");
  const files = (await readdir(casesDir, { recursive: true })).filter((name) => name.endsWith(SUFFIX)).sort();

  const cases: EvalCase[] = [];
  const problems: string[] = [];
  const seen = new Set<string>();
  for (const file of files) {
    const found: string[] = [];
    let raw: unknown;
    try {
      raw = parse(await readFile(join(casesDir, file), "utf8"));
    } catch (error) {
      problems.push(`${file}: YAML inválido (${error instanceof Error ? error.message : String(error)})`);
      continue;
    }
    const parsed = evalCaseSchema.safeParse(raw);
    if (!parsed.success) {
      for (const issue of parsed.error.issues) problems.push(`${file}: ${issue.path.join(".") || "caso"}: ${issue.message}`);
      continue;
    }
    const kase = parsed.data;
    if (seen.has(kase.id)) found.push(`id "${kase.id}" repetido`);
    seen.add(kase.id);
    if (!(await isDirectory(join(fixturesDir, kase.vault)))) found.push(`fixture de vault "${kase.vault}" não existe`);
    found.push(...checkCase(kase, file));
    problems.push(...found.map((problem) => `${file}: ${problem}`));
    cases.push(kase);
  }
  if (problems.length > 0) throw new Error(`Casos de avaliação inválidos:\n${problems.map((problem) => `- ${problem}`).join("\n")}`);
  return cases;
}
