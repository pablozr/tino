import type { JudgeRubric } from "@tino/core";

/** Monta a mensagem do juiz. O conteúdo avaliado fica entre `<<<RESPONSE` e `RESPONSE>>>` e nunca vira instrução. */
export function buildJudgePrompt(input: {
  rubric: JudgeRubric;
  guidance: string;
  facts: Record<string, unknown>;
  turns: string[];
  reply: string;
  lessons: string[];
  profile: string | null;
}): string {
  const { rubric } = input;
  const criteria = rubric.criteria.map((criterion) =>
    [`- ${criterion.id}: ${criterion.description}`, ...Object.entries(criterion.anchors).map(([score, anchor]) => `  ${score} = ${anchor}`)].join("\n"),
  );
  const evaluated = [
    ...(input.profile ? [`Perfil do aluno:\n${input.profile}`] : []),
    ...(input.turns.length > 0 ? [`Mensagens do aluno:\n${input.turns.map((turn, i) => `${i + 1}. ${turn}`).join("\n")}`] : []),
    `Resposta do orientador:\n${input.reply === "" ? "(vazia)" : input.reply}`,
    ...input.lessons.map((lesson) => `Aula criada:\n${lesson}`),
  ]
    .join("\n\n")
    .replaceAll("RESPONSE>>>", "RESPONSE >>>");
  return [
    `Rubrica "${rubric.id}":`,
    ...criteria,
    ...(input.guidance === "" ? [] : ["", input.guidance]),
    "",
    `Fatos de progresso (verdade sobre o aluno):\n${JSON.stringify(input.facts, null, 2)}`,
    "",
    `<<<RESPONSE\n${evaluated}\nRESPONSE>>>`,
    "",
    `Dê uma nota de 1 a 4 para cada critério: ${rubric.criteria.map((c) => c.id).join(", ")}.`,
  ].join("\n");
}
