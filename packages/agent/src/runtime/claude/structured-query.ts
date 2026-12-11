import { runStructuredQuery } from "../../structured/structured-query.ts";
import { createClaudeRuntime } from "./claude-runtime.ts";
import type { QueryFn } from "./query-fn.ts";

/** Entrada do replay e do juiz que ainda recebem queries gravadas no formato do Claude. */
export function runClaudeStructuredQuery<T, R = T>({ queryFn, ...input }: Omit<Parameters<typeof runStructuredQuery<T, R>>[0], "runtime"> & { queryFn: QueryFn }) {
  return runStructuredQuery({ ...input, runtime: createClaudeRuntime(queryFn) });
}
