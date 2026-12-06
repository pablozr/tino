import type { GraderPort } from "@tino/core";

/** Corretor de mentira para desenvolver sem gastar a assinatura: dá todos os critérios como atendidos, citando a resposta inteira. */
export function createFakeGrader(): GraderPort {
  return {
    async grade({ items }) {
      const results = items.map((item) => ({
        id: item.id,
        status: "graded" as const,
        mistake: null,
        reasoning: item.withReasoning === true ? { steps: [{ quote: item.answer }], question: null } : null,
        criteria: item.criteria.map((criterion) => ({
          criterion,
          verdict: "atendido" as const,
          evidence: item.answer,
          justification: "Modo de teste: critério dado como atendido.",
        })),
      }));
      return { ok: true, value: { model: "fake", runId: "fake-run", results } };
    },
    async checkFollowUp() {
      return { ok: true, value: { verdict: "fechou" as const, justification: "Modo de teste: segunda resposta dada como suficiente." } };
    },
  };
}
