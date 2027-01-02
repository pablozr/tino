import { createHash } from "node:crypto";
import { graderOutputSchema, validateGradedItem } from "@tino/core";
import type { AbortSignalLike, GradeItem, GraderBatch, Language, MistakePattern, ModelConfig, Result, RunRecord, TutorErrorKind } from "@tino/core";
import type { Limits } from "../../config/limits.ts";
import { loadPrompt, localizedPrompt, renderTemplate } from "../prompt-files.ts";
import type { ModelRuntime } from "../../runtime/model-runtime.ts";
import { runStructuredQuery } from "../../structured/structured-query.ts";

type GradingDeps = {
  models: ModelConfig;
  env: Record<string, string>;
  cwd: string;
  limits: Limits["grader"];
  runtime: ModelRuntime;
  now: () => Date;
  onRun: (record: RunRecord) => void;
  language?: () => Promise<Language>;
};

const MAX_KNOWN_MISTAKES = 30;

/**
 * Marca que identifica o fim da resposta no prompt, derivada do próprio texto: o aluno não consegue escrevê-la de antemão.
 * Se a resposta fingir fechar `</resposta>` ou abrir outro `<item>`, isso continua dentro dela, porque o fim de verdade leva a marca.
 */
export const answerMark = (answer: string): string => {
  for (let attempt = 0; ; attempt += 1) {
    const mark = createHash("sha256").update(`${attempt}:${answer}`).digest("hex").slice(0, 8);
    if (!answer.includes(mark)) return mark;
  }
};

const renderItem = (item: GradeItem) => {
  const mark = answerMark(item.answer);
  return [
    `<item id="${item.id}">`,
    `Enunciado: ${item.prompt}`,
    ...(item.context !== undefined ? [`Contexto: ${item.context}`] : []),
    "Critérios (o meio que eles citam é um exemplo; outro meio que funciona, com motivo correto, também atende):",
    ...item.criteria.map((criterion, i) => `${i + 1}. ${criterion}`),
    ...(item.withReasoning === true ? ["Devolva também reasoning para este item."] : []),
    `<resposta id="${item.id}" marca="${mark}">`,
    item.answer,
    `</resposta marca="${mark}">`,
    "</item>",
  ].join("\n");
};

/**
 * Corrige um lote de respostas num query só, sem ferramentas. O prompt leva só os campos de `GradeItem`.
 * Cada item é validado sozinho (critérios na ordem da régua, evidência literal); os problemas voltam ao modelo na mesma sessão.
 * Se o reparo não basta, os itens que passaram saem `graded` e os outros `invalid`; falha de infraestrutura é erro do lote.
 */
export async function runGrading(deps: GradingDeps, input: { items: GradeItem[]; knownMistakes: MistakePattern[]; signal?: AbortSignalLike }): Promise<Result<GraderBatch, { kind: TutorErrorKind; message: string }>> {
  const language = deps.language ? await deps.language() : "pt";
  const system = localizedPrompt("grade-answers.system", language);
  const user = loadPrompt("grade-answers.user");
  const verdicts = new Map<string, ReturnType<typeof validateGradedItem>>();
  let parsedOnce = false;
  let runId = "";
  const known = input.knownMistakes
    .toSorted((a, b) => (a.id < b.id ? -1 : 1))
    .slice(0, MAX_KNOWN_MISTAKES)
    .map((m) => `- ${m.id}: ${m.label}`);

  const found = await runStructuredQuery({
    runtime: deps.runtime,
    schema: graderOutputSchema,
    model: deps.models.grader,
    env: deps.env,
    cwd: deps.cwd,
    system: { ...system, version: `${system.version}+${user.version}` },
    prompt: renderTemplate(user.text, { knownMistakes: known.length > 0 ? known.join("\n") : "(nenhum)", items: input.items.map(renderItem).join("\n\n") }),
    limits: deps.limits,
    web: false,
    validate: (value) => {
      parsedOnce = true;
      verdicts.clear();
      for (const item of input.items) {
        const output = value.items.find((o) => o.id === item.id);
        verdicts.set(item.id, output ? validateGradedItem(item, output) : { ok: false, error: [`${item.id}: o item não foi corrigido`] });
      }
      const problems = [...verdicts.values()].flatMap((v) => (v.ok ? [] : v.error));
      return problems.length > 0 ? { ok: false, error: problems.map((p) => `- ${p}`) } : { ok: true, value };
    },
    kind: "grader",
    signal: input.signal ?? new AbortController().signal,
    now: deps.now,
    parentRunId: null,
    onRun: (record) => {
      runId = record.runId;
      deps.onRun(record);
    },
  });

  if (!found.ok && !(found.error.kind === "invalid" && parsedOnce)) return found;
  const results = input.items.map((item) => {
    const verdict = verdicts.get(item.id) ?? { ok: false as const, error: [`${item.id}: o item não foi corrigido`] };
    return verdict.ok ? { id: item.id, status: "graded" as const, criteria: verdict.value.criteria, mistake: verdict.value.mistake, reasoning: verdict.value.reasoning } : { id: item.id, status: "invalid" as const, problems: verdict.error };
  });
  return { ok: true, value: { model: deps.models.grader, runId, results } };
}
