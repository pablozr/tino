import type { ScopedTools } from "../runtime/model-runtime.ts";
import { sessionTools } from "../agents/session/tools.ts";
import { chatTools, interviewTools } from "../agents/tutor/tools.ts";
import type { ToolContext } from "./tool-context.ts";
import { toolError } from "./tool-result.ts";
import { toolServerTimeoutMs } from "../config/limits.ts";

/** A ferramenta `Agent` nunca entra em nenhum conjunto: a autoria é uma chamada estruturada, não um subagente. */
export const TOOL_SETS = {
  chat: chatTools,
  interview: interviewTools,
  session: sessionTools,
};

/** Executa uma ferramenta do conjunto pelo nome simples (sem o prefixo mcp__tino__). */
export function createToolRunner(set: keyof typeof TOOL_SETS, ctx: ToolContext) {
  return {
    async call(name: string, input: unknown) {
      const spec = TOOL_SETS[set].find((t) => t.name === name);
      if (!spec) return toolError("invalid_input", `Ferramenta desconhecida: ${name}.`);
      return spec.call(input, ctx);
    },
  };
}

export function scopeTools(set: keyof typeof TOOL_SETS, ctx: ToolContext): ScopedTools {
  return {
    definitions: TOOL_SETS[set],
    timeoutMs: toolServerTimeoutMs(ctx.limits),
    call: createToolRunner(set, ctx).call,
  };
}
