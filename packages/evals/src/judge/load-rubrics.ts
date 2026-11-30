import { createHash } from "node:crypto";
import { readdir, readFile } from "node:fs/promises";
import { basename, join } from "node:path";
import { judgeRubricSchema, splitFrontmatter } from "@tino/core";
import type { JudgeRubric } from "@tino/core";

const JUDGE_DIR = join(import.meta.dirname, "..", "..", "judge");

export function versionOf(text: string): string {
  return createHash("sha256").update(text).digest("hex").slice(0, 12);
}

/** Lê `judge/rubrics/*.md`: o frontmatter é a rubrica, o corpo é orientação extra. A versão muda com o texto. */
export async function loadRubrics(judgeDir: string = JUDGE_DIR): Promise<Record<string, { rubric: JudgeRubric; guidance: string; version: string }>> {
  const dir = join(judgeDir, "rubrics");
  const rubrics: Record<string, { rubric: JudgeRubric; guidance: string; version: string }> = {};
  for (const file of (await readdir(dir)).filter((name) => name.endsWith(".md")).sort()) {
    const text = (await readFile(join(dir, file), "utf8")).replace(/\r\n/g, "\n");
    const split = splitFrontmatter(text);
    if (!split.ok) throw new Error(`Rubrica ${file}: ${split.error.message}`);
    const parsed = judgeRubricSchema.safeParse(split.value.data);
    if (!parsed.success) throw new Error(`Rubrica ${file}: ${parsed.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; ")}`);
    if (parsed.data.id !== basename(file, ".md")) throw new Error(`Rubrica ${file}: o id "${parsed.data.id}" deve ser o nome do arquivo.`);
    rubrics[parsed.data.id] = { rubric: parsed.data, guidance: split.value.body.trim(), version: versionOf(text) };
  }
  return rubrics;
}

export async function loadJudgeSystem(judgeDir: string = JUDGE_DIR): Promise<{ name: string; text: string; version: string }> {
  const text = (await readFile(join(judgeDir, "judge.system.md"), "utf8")).replace(/\r\n/g, "\n").trimEnd();
  return { name: "judge.system", text, version: versionOf(text) };
}
