import type { EvalCase, EvalObservation } from "@tino/core";
import { graders } from "../graders/registry.ts";
import { sampleCase, sampleObservation } from "./eval.test-data.ts";

export function runGrader(name: string, params: unknown = {}, obs: EvalObservation = sampleObservation(), kase: EvalCase = sampleCase()) {
  const grader = graders[name];
  if (!grader) throw new Error(`corretor ${name} não registrado`);
  return grader.run(obs, params, kase);
}
