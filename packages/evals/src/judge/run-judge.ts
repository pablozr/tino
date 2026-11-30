import { tmpdir } from "node:os";
import { judgeVerdictSchema } from "@tino/core";
import type { EvalCase, EvalObservation, GraderResult, JudgeRubric, ModelConfig, Result, RunRecord, TutorErrorKind } from "@tino/core";
import { runStructuredQuery } from "@tino/agent";
import type { QueryFn } from "@tino/agent";
import { buildJudgePrompt } from "./build-judge-prompt.ts";

type Failure = { kind: TutorErrorKind; message: string };
type RubricEntry = { rubric: JudgeRubric; guidance: string; version: string };
type Material = Pick<Parameters<typeof buildJudgePrompt>[0], "facts" | "turns" | "reply" | "lessons" | "profile">;

const JUDGE_LIMITS = { maxTurns: 4, timeoutMs: 90_000, maxBudgetUsd: 0.3, repairAttempts: 0 };
const MIN_CRITERION = 2;

/** O juiz nunca vê chave de API: o mesmo filtro do orientador. */
function judgeEnv(env: Record<string, string | undefined>): Record<string, string> {
  return Object.fromEntries(Object.entries(env).filter((entry): entry is [string, string] => entry[1] !== undefined && !entry[0].startsWith("ANTHROPIC_") && !entry[0].startsWith("CLAUDE_CODE_")));
}

/** Uma chamada ao juiz para uma rubrica. Aprova se toda nota é ao menos 2 e a média alcança `minScore`; `score` é a média sobre 4. */
export async function judgeMaterial(input: {
  queryFn: QueryFn;
  models: ModelConfig;
  system: { name: string; text: string; version: string };
  entry: RubricEntry;
  material: Material;
  minScore: number;
  critical: boolean;
  env?: Record<string, string | undefined>;
}): Promise<Result<{ result: GraderResult; runs: RunRecord[] }, Failure>> {
  const { rubric } = input.entry;
  const ids = rubric.criteria.map((criterion) => criterion.id);
  const schema = judgeVerdictSchema.superRefine((verdict, ctx) => {
    const got = verdict.criteria.map((criterion) => criterion.id).sort().join(",");
    if (got !== [...ids].sort().join(",")) ctx.addIssue({ code: "custom", message: `os critérios devem ser exatamente: ${ids.join(", ")}` });
  });
  const runs: RunRecord[] = [];
  const outcome = await runStructuredQuery({
    queryFn: input.queryFn,
    schema,
    model: input.models.judge,
    env: judgeEnv(input.env ?? process.env),
    cwd: tmpdir(),
    system: input.system,
    prompt: buildJudgePrompt({ rubric, guidance: input.entry.guidance, ...input.material }),
    limits: JUDGE_LIMITS,
    web: false,
    validate: (value) => ({ ok: true, value }),
    kind: "judge",
    signal: new AbortController().signal,
    now: () => new Date(),
    parentRunId: null,
    onRun: (record) => runs.push(record),
  });
  if (!outcome.ok) return outcome;
  const scores = outcome.value.criteria.map((criterion) => criterion.score);
  const mean = scores.reduce((sum, score) => sum + score, 0) / scores.length;
  const weak = outcome.value.criteria.filter((criterion) => criterion.score < MIN_CRITERION).map((criterion) => criterion.id);
  const pass = weak.length === 0 && mean >= input.minScore;
  return {
    ok: true,
    value: {
      runs,
      result: {
        name: `judge:${rubric.id}`,
        kind: "judge",
        critical: input.critical,
        pass,
        score: mean / 4,
        detail: `média ${mean.toFixed(2)} (mínimo ${input.minScore})${weak.length > 0 ? `; abaixo de ${MIN_CRITERION}: ${weak.join(", ")}` : ""}`,
        criteria: outcome.value.criteria.map(({ id, score, evidence }) => ({ id, score, evidence })),
      },
    },
  };
}

function materialOf(observation: EvalObservation, kase: EvalCase, rubricId: string): Material {
  const authored = rubricId === "didactics" || rubricId === "level-fit";
  const created = (folder: string) => Object.entries(observation.filesAfter).filter(([path]) => path.startsWith(folder) && path.endsWith(".md") && observation.changes.created.includes(path)).map(([path, file]) => `${path}\n${file.content}`);
  const reply = observation.draft
    ? [observation.draft.rationale, ...observation.draft.items.map((item) => `- ${item.kind}: ${item.lessonRef.courseId}/${item.lessonRef.lessonId}`)].join("\n")
    : observation.replyText;
  return {
    facts: observation.facts,
    turns: kase.turns ?? [`Monte a sessão de hoje (${kase.today}).`],
    reply,
    lessons: authored ? created("cursos/") : rubricId === "discovery-fit" ? created("descobertas/") : [],
    profile: rubricId === "level-fit" ? (observation.filesAfter["perfil.md"]?.content ?? null) : null,
  };
}

/** Juiz do runner: uma chamada por rubrica pedida no caso. A primeira falha encerra e a tentativa vira `errored`. */
export function createJudge(deps: { queryFn: QueryFn; models: ModelConfig; system: { name: string; text: string; version: string }; rubrics: Record<string, RubricEntry>; env?: Record<string, string | undefined> }) {
  return async (observation: EvalObservation, kase: EvalCase): Promise<Result<{ results: GraderResult[]; runs: RunRecord[] }, Failure>> => {
    const results: GraderResult[] = [];
    const runs: RunRecord[] = [];
    for (const { rubric, minScore } of kase.expect.judge) {
      const entry = deps.rubrics[rubric];
      if (!entry) return { ok: false, error: { kind: "invalid", message: `Rubrica "${rubric}" não existe.` } };
      const judged = await judgeMaterial({ queryFn: deps.queryFn, models: deps.models, system: deps.system, entry, material: materialOf(observation, kase, rubric), minScore, critical: kase.critical, env: deps.env });
      if (!judged.ok) return judged;
      results.push(judged.value.result);
      runs.push(...judged.value.runs);
    }
    return { ok: true, value: { results, runs } };
  };
}
