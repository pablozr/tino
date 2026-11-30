import type { EvalCase } from "@tino/core";
import { runCase, skippedCase } from "./run-case.ts";

type CaseInput = Parameters<typeof runCase>[0];

/** Roda os casos com até `concurrency` em paralelo. Depois de um erro de limite ou autenticação, os casos que ainda não começaram ficam `skipped`. */
export async function runSuite(input: Omit<CaseInput, "kase"> & { cases: EvalCase[]; concurrency: number }) {
  const { cases, concurrency, ...rest } = input;
  const results: Awaited<ReturnType<typeof runCase>>[] = new Array(cases.length);
  let next = 0;
  let stopped = false;
  async function worker(): Promise<void> {
    for (let i = next++; i < cases.length; i = next++) {
      const kase = cases[i] as EvalCase;
      if (stopped) {
        results[i] = skippedCase(kase, rest.trials);
        continue;
      }
      const result = await runCase({ ...rest, kase });
      if (result.stopped) stopped = true;
      results[i] = result;
    }
  }
  await Promise.all(Array.from({ length: Math.max(1, concurrency) }, worker));
  return { cases: results, stopped };
}
