import type { CriterionVerdict, GradeItem, GraderPort, MistakePattern, TutorErrorKind } from "@tino/core";

/** Corretor controlável para testes de caso de uso: dá um veredito fixo (com o padrão de erro dado), devolve item inválido ou falha. */
export function createScriptedGrader(
  script: { verdict: CriterionVerdict } | "invalid" | { error: TutorErrorKind },
  mistake: MistakePattern | null = null,
): GraderPort & { calls: GradeItem[][]; knownCalls: MistakePattern[][] } {
  const grader = {
    calls: [] as GradeItem[][],
    knownCalls: [] as MistakePattern[][],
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
              criteria: item.criteria.map((criterion) => ({ criterion, verdict: script.verdict, evidence: item.answer, justification: "ok" })),
            },
      );
      return { ok: true as const, value: { model: "scripted", runId: "run-1", results } };
    },
  };
  return grader;
}
