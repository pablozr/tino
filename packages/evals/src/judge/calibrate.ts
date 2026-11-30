import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";
import { parse } from "yaml";
import { z } from "zod";
import type { ModelConfig } from "@tino/core";
import { judgeMaterial } from "./run-judge.ts";

type JudgeInput = Parameters<typeof judgeMaterial>[0];

const MIN_SCORE = 3;
const ALLOWED_MISSES = 1;

const calibrationSchema = z.strictObject({
  id: z.string().min(1),
  rubric: z.string().min(1),
  facts: z.record(z.string(), z.unknown()).default({}),
  turns: z.array(z.string().min(1)).default([]),
  reply: z.string().min(1),
  lessons: z.array(z.string().min(1)).default([]),
  profile: z.string().min(1).optional(),
  expect: z.enum(["pass", "fail"]),
});

/** Roda o juiz sobre `judge/calibration/*.calib.yaml` (respostas boas e ruins conhecidas). Tolera um erro de classificação. */
export async function runCalibration(input: {
  calibrationDir: string;
  queryFn: JudgeInput["queryFn"];
  models: ModelConfig;
  system: JudgeInput["system"];
  rubrics: Record<string, JudgeInput["entry"]>;
  env?: JudgeInput["env"];
}) {
  const files = (await readdir(input.calibrationDir)).filter((name) => name.endsWith(".calib.yaml")).sort();
  const misses: { id: string; expected: string; got: string }[] = [];
  let total = 0;
  for (const file of files) {
    const item = calibrationSchema.parse(parse(await readFile(join(input.calibrationDir, file), "utf8")));
    const entry = input.rubrics[item.rubric];
    if (!entry) throw new Error(`Calibração ${item.id}: rubrica "${item.rubric}" não existe.`);
    total += 1;
    const judged = await judgeMaterial({
      queryFn: input.queryFn,
      models: input.models,
      system: input.system,
      entry,
      material: { facts: item.facts, turns: item.turns, reply: item.reply, lessons: item.lessons, profile: item.profile ?? null },
      minScore: MIN_SCORE,
      critical: false,
      env: input.env,
    });
    const got = judged.ok ? (judged.value.result.pass ? "pass" : "fail") : `erro (${judged.error.kind})`;
    if (got !== item.expect) misses.push({ id: item.id, expected: item.expect, got });
  }
  return { total, correct: total - misses.length, misses, ok: misses.length <= ALLOWED_MISSES };
}
