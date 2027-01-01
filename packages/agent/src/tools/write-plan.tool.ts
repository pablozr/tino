import { issuesFromZod, planFrontmatterSchema, planSchema, toLocalDate } from "@tino/core";
import { z } from "zod";
import { defineTool } from "./tool-spec.ts";
import { toolError, toolOk } from "./tool-result.ts";

const { startedOn: _startedOn, dailyMinutes, ...fields } = planFrontmatterSchema.shape;

export const writePlanTool = defineTool({
  name: "write_plan",
  description: "Grava o plano de estudo (plano.md): curso atual, minutos por dia, duração em semanas e o texto do plano. Campo omitido continua como estava; o texto substitui o anterior.",
  shape: { ...fields, dailyMinutes: dailyMinutes.unwrap().optional(), body: z.string().min(1) },
  readOnly: false,
  run: (input, ctx) => ctx.serialize(async () => {
    const existing = await ctx.vault.readPlan();
    // `readPlan` dá `null` sem arquivo e com ele ilegível; no segundo caso, gravar apagaria o texto do aluno.
    const issue = existing === null ? ctx.vault.issues().find(({ path }) => path === "plano.md") : undefined;
    if (issue) return toolError("precondition_failed", "O plano.md está ilegível e não foi alterado. Avise o aluno para corrigir o arquivo.", [issue]);
    // O que não veio continua como estava: mudar o texto não troca o foco, os minutos nem a duração.
    const parsed = planSchema.safeParse({
      currentCourse: input.currentCourse ?? existing?.currentCourse,
      dailyMinutes: input.dailyMinutes ?? existing?.dailyMinutes,
      weeks: input.weeks ?? existing?.weeks,
      startedOn: existing?.startedOn ?? toLocalDate(ctx.now()),
      body: input.body,
    });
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
