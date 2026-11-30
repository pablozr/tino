import { canReplaceSession, materializeDraft, sessionDraftSchema } from "@tino/core";
import { loadStudyState } from "./read-state.tool.ts";
import { defineTool } from "./tool-spec.ts";
import { toolError, toolOk } from "./tool-result.ts";

export const proposeSessionTool = defineTool({
  name: "propose_session",
  description: "Propõe a sessão de estudo de hoje: perguntas de revisão e aulas já escritas. Só aceita aulas que existem e respeita o tempo diário. Se for rejeitada, corrija e chame de novo.",
  shape: sessionDraftSchema.shape,
  readOnly: false,
  async run(draft, ctx) {
    const state = await loadStudyState(ctx);
    if (state.session && !canReplaceSession(state.session)) {
      return toolError("conflict", "A sessão de hoje já tem itens concluídos e não pode ser trocada. Encerre sem propor outra.");
    }
    const built = materializeDraft(draft, state.courses, state.today, state.facts.dailyMinutes);
    if (!built.ok) return toolError("precondition_failed", "Ajuste os itens (use só aulas listadas por read_study_state) e chame de novo.", [built.error]);
    ctx.proposed.draft = draft;
    return toolOk(`OK sessão aceita com ${draft.items.length} item(ns).`);
  },
});
