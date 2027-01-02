import { canReplaceSession, materializeDraft, sessionDraftSchema } from "@tino/core";
import { loadStudyState } from "./read-state.tool.ts";
import { defineTool } from "./tool-spec.ts";
import { toolError, toolOk } from "./tool-result.ts";

export const proposeSessionTool = defineTool({
  name: "propose_session",
  description: "Propõe a sessão de estudo de hoje: aulas já escritas. Só aceita aulas que existem e respeita o tempo diário. Se for rejeitada, corrija e chame de novo.",
  shape: sessionDraftSchema.shape,
  readOnly: false,
  async run(draft, ctx) {
    const state = await loadStudyState(ctx);
    if (state.session && !canReplaceSession(state.session)) {
      return toolError("conflict", "A sessão de hoje já tem itens concluídos e não pode ser trocada. Encerre sem propor outra.");
    }
    const archived = draft.items.find((item) => state.archived.has(item.lessonRef.courseId))?.lessonRef.courseId;
    if (archived) return toolError("precondition_failed", `O aluno arquivou o curso ${archived}. Troque os itens dele por aulas de outro curso e chame de novo.`);
    const built = materializeDraft(draft, state.courses, state.today, state.facts.dailyMinutes, []);
    if (!built.ok) return toolError("precondition_failed", "Ajuste os itens (use só aulas listadas por read_study_state) e chame de novo.", [built.error]);
    ctx.proposed.draft = draft;
    return toolOk(`OK sessão aceita com ${draft.items.length} item(ns).`);
  },
});
