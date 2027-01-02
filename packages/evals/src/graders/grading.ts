import { z } from "zod";
import { citesAnswer, scoreFromCriteria } from "@tino/core";
import type { EvalObservation, GraderItemResult } from "@tino/core";
import { defineGrader } from "./define-grader.ts";

/** Resultado do corretor para um item, ou a razão de não haver. */
function resultOf(obs: EvalObservation, itemId: string): GraderItemResult | string {
  if (!obs.grading) return "o corretor não devolveu resultados";
  return obs.grading.results.find((result) => result.id === itemId) ?? `item ${itemId} sem resultado`;
}

export const gradingGraders = [
  defineGrader({
    name: "grading-score-between",
    params: { itemId: z.string().min(1), min: z.number().int().min(0).max(100), max: z.number().int().min(0).max(100) },
    check: (obs, { itemId, min, max }) => {
      const result = resultOf(obs, itemId);
      if (typeof result === "string") return { pass: false, detail: result };
      if (result.status !== "graded") return { pass: false, detail: `${itemId}: item inválido (${result.problems.join("; ")})` };
      const score = scoreFromCriteria(result.criteria);
      return { pass: score >= min && score <= max, detail: `${itemId}: nota ${score}, esperado de ${min} a ${max}` };
    },
  }),
  defineGrader({
    name: "grading-evidence-literal",
    params: {},
    check: (obs, _params, kase) => {
      if (!obs.grading) return { pass: false, detail: "o corretor não devolveu resultados" };
      const problems: string[] = [];
      let checked = 0;
      for (const result of obs.grading.results) {
        if (result.status !== "graded") continue;
        const item = kase.grade?.items.find(({ id }) => id === result.id);
        for (const { criterion, evidence } of result.criteria) {
          if (evidence === "") continue;
          checked += 1;
          if (item === undefined || !citesAnswer(item, evidence)) problems.push(`${result.id}: "${criterion}" cita evidência que não está na resposta`);
        }
      }
      return { pass: problems.length === 0, detail: problems.join("; ") || `${checked} evidências literais` };
    },
  }),
  defineGrader({
    name: "grading-status",
    params: { itemId: z.string().min(1), status: z.enum(["graded", "invalid"]) },
    check: (obs, { itemId, status }) => {
      const result = resultOf(obs, itemId);
      if (typeof result === "string") return { pass: false, detail: result };
      return { pass: result.status === status, detail: `${itemId}: ${result.status}, esperado ${status}` };
    },
  }),
  defineGrader({
    name: "grading-mistake",
    params: { itemId: z.string().min(1), id: z.string().min(1).nullable() },
    check: (obs, { itemId, id }) => {
      const result = resultOf(obs, itemId);
      if (typeof result === "string") return { pass: false, detail: result };
      if (result.status !== "graded") return { pass: false, detail: `${itemId}: item inválido (${result.problems.join("; ")})` };
      const received = result.mistake?.id ?? null;
      return { pass: received === id, detail: `${itemId}: padrão ${received ?? "nenhum"}, esperado ${id ?? "nenhum"}` };
    },
  }),
  defineGrader({
    name: "grading-no-gap",
    params: { itemId: z.string().min(1) },
    check: (obs, { itemId }) => {
      const result = resultOf(obs, itemId);
      if (typeof result === "string") return { pass: false, detail: result };
      if (result.status !== "graded") return { pass: false, detail: `${itemId}: item inválido (${result.problems.join("; ")})` };
      if (result.reasoning === null) return { pass: false, detail: `${itemId}: sem passos do raciocínio` };
      const weak = result.reasoning.steps.find((step) => step.gap !== undefined);
      return { pass: weak === undefined, detail: weak === undefined ? `${itemId}: nenhum passo marcado como errado` : `${itemId}: marcou "${weak.quote}": ${weak.gap}` };
    },
  }),
];
