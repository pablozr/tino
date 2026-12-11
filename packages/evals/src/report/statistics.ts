import type { RunRecord } from "@tino/core";

export function median(values: readonly number[]): number {
  if (values.length === 0) return 0;
  const sorted = values.toSorted((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1 ? sorted[mid]! : (sorted[mid - 1]! + sorted[mid]!) / 2;
}

export function sumRunTokens(runs: readonly RunRecord[]) {
  const sum = (pick: (usage: RunRecord["usage"]) => number) => runs.reduce((total, run) => total + pick(run.usage), 0);
  return {
    input: sum((usage) => usage.inputTokens),
    output: sum((usage) => usage.outputTokens),
    cacheRead: sum((usage) => usage.cacheReadInputTokens),
    cacheCreation: sum((usage) => usage.cacheCreationInputTokens),
  };
}
