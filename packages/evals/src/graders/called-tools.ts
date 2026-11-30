import { TOOL_PREFIX } from "@tino/agent";
import type { EvalObservation } from "@tino/core";

/** Chamadas de ferramenta em ordem, com o prefixo do servidor MCP removido. */
export function calledTools(obs: EvalObservation): { name: string; ok: boolean }[] {
  return obs.runs.flatMap((run) => run.toolCalls.map((call) => ({ name: call.name.startsWith(TOOL_PREFIX) ? call.name.slice(TOOL_PREFIX.length) : call.name, ok: call.ok })));
}
