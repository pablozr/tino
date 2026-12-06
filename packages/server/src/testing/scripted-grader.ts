import type { CriterionVerdict, FollowUpItem, FollowUpVerdict, GradeItem, GraderPort, MistakePattern, Reasoning, TutorErrorKind } from "@tino/core";

/** Corretor controlável para testes de caso de uso: dá um veredito fixo (com o padrão de erro dado), devolve item inválido ou falha. `extra` controla o raciocínio dos exercícios e o veredito da segunda resposta. */
export function createScriptedGrader(
  script: { verdict: CriterionVerdict } | "invalid" | { error: TutorErrorKind },
  mistake: MistakePattern | null = null,
  extra: { reasoning?: Reasoning | null; followUp?: FollowUpVerdict | { error: TutorErrorKind } } = {},
): GraderPort & { calls: GradeItem[][]; knownCalls: MistakePattern[][]; followUpCalls: FollowUpItem[] } {
  const grader = {
    calls: [] as GradeItem[][],
    knownCalls: [] as MistakePattern[][],
    followUpCalls: [] as FollowUpItem[],
    async grade({ items, knownMistakes }: { items: GradeItem[]; knownMistakes: MistakePattern[] }) {
      grader.calls.push(items);
      grader.knownCalls.push(knownMistakes);
      if (typeof script === "object" && "error" in script) return { ok: false as const, error: { kind: script.error, message: "falhou" } };
      const results = items.map((item) =>
        script === "invalid"
          ? { id: item.id, status: "invalid" as const, problems: ["evidência inventada"] }
          : {
              id: item.id,
              status: "graded" as const,
              mistake,
              reasoning: item.withReasoning === true ? (extra.reasoning ?? null) : null,
              criteria: item.criteria.map((criterion) => ({ criterion, verdict: script.verdict, evidence: item.answer, justification: "ok" })),
            },
      );
      return { ok: true as const, value: { model: "scripted", runId: "run-1", results } };
    },
    async checkFollowUp({ item }: { item: FollowUpItem }) {
      grader.followUpCalls.push(item);
      const followUp = extra.followUp ?? "fechou";
      if (typeof followUp === "object") return { ok: false as const, error: { kind: followUp.error, message: "falhou" } };
      return { ok: true as const, value: { verdict: followUp, justification: "ok" } };
    },
  };
  return grader;
}
