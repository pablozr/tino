import { issuesFromZod, planFrontmatterSchema, planSchema, toLocalDate } from "@tino/core";
import { z } from "zod";
import { defineTool } from "./tool-spec.ts";
import { toolError, toolOk } from "./tool-result.ts";

export const writePlanTool = defineTool({
  name: "write_plan",
  description: "Grava o plano de estudo (plano.md): curso atual, minutos por dia, duração em semanas e o texto do plano. Substitui o plano anterior.",
  shape: { ...planFrontmatterSchema.omit({ startedOn: true }).shape, body: z.string().min(1) },
  readOnly: false,
  run: (input, ctx) => ctx.serialize(async () => {
    const existing = await ctx.vault.readPlan();
    // Sem curso informado, o estudo em foco continua: só o texto e a rotina mudam.
    const parsed = planSchema.safeParse({ ...input, currentCourse: input.currentCourse ?? existing?.currentCourse, startedOn: existing?.startedOn ?? toLocalDate(ctx.now()) });
    if (!parsed.success) return toolError("invalid_input", "Corrija os campos e chame de novo.", issuesFromZod(parsed.error));
    const { currentCourse } = input;
    if (currentCourse !== undefined) {
      const course = await ctx.vault.readCourse(currentCourse);
      if (!course.ok) return toolError("not_found", "Crie o curso com author_course antes de torná-lo o curso atual.", [{ path: "currentCourse", message: course.error.message }]);
    }
    await ctx.vault.writePlan(parsed.data);
    ctx.index.markDirty();
    ctx.emit({ type: "action", action: { verb: existing ? "changed" : "created", target: "plan", label: "Plano de estudo" } });
    return toolOk("OK plano.md salvo.");
  }),
});
