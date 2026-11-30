import { issuesFromZod } from "@tino/core";
import { z } from "zod";
import type { ToolContext } from "./tool-context.ts";
import { toolError } from "./tool-result.ts";
import type { ToolOutcome } from "./tool-result.ts";

type ToolSpec = {
  name: string;
  description: string;
  shape: z.ZodRawShape;
  readOnly: boolean;
  call(raw: unknown, ctx: ToolContext): Promise<ToolOutcome>;
};

/** Valida a entrada com o shape (schemas do core), limita as chamadas por mensagem e nunca lança. */
export function defineTool<S extends z.ZodRawShape>(def: {
  name: string;
  description: string;
  shape: S;
  readOnly: boolean;
  run(input: z.infer<z.ZodObject<S>>, ctx: ToolContext): Promise<ToolOutcome>;
}): ToolSpec {
  const schema = z.object(def.shape);
  return {
    name: def.name,
    description: def.description,
    shape: def.shape,
    readOnly: def.readOnly,
    async call(raw, ctx) {
      const started = Date.now();
      let outcome: ToolOutcome;
      const parsed = schema.safeParse(raw);
      const max = ctx.limits.chat.perMessage[def.name];
      const used = (ctx.counters.get(def.name) ?? 0) + 1;
      ctx.counters.set(def.name, used);
      if (!parsed.success) {
        outcome = toolError("invalid_input", "Corrija os campos abaixo e chame a ferramenta de novo.", issuesFromZod(parsed.error));
      } else if (max !== undefined && used > max) {
        outcome = toolError("limit_exceeded", `Limite de ${max} chamada(s) de ${def.name} por mensagem. Responda ao aluno com o que já foi feito.`);
      } else {
        try {
          outcome = await def.run(parsed.data, ctx);
        } catch (error) {
          outcome = toolError("internal", "Falha inesperada na ferramenta. Não repita a chamada; avise o aluno.", [{ message: error instanceof Error ? error.message : String(error) }]);
        }
      }
      ctx.onCall({ name: def.name, ok: outcome.ok, errorCode: outcome.ok ? null : outcome.code, durationMs: Date.now() - started });
      return outcome;
    },
  };
}
