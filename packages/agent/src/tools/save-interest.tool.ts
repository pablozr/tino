import { newSavedItem, saveRequestSchema, savedLinkUrl } from "@tino/core";
import { defineTool } from "./tool-spec.ts";
import { toolOk } from "./tool-result.ts";

export const saveInterestTool = defineTool({
  name: "save_interest",
  description:
    "Guarda um link ou assunto que o aluno quer ver depois (a mesma caixa de entrada do botão Guardar link de Rumo). Use só quando o aluno pedir para guardar. Não cria aula nem curso.",
  shape: { text: saveRequestSchema.shape.text },
  readOnly: false,
  async run({ text }, ctx) {
    const url = savedLinkUrl(text);
    const pageTitle = url === null ? null : await ctx.fetchTitle(url);
    const item = await ctx.serialize(() => ctx.vault.addSaved(newSavedItem({ text, pageTitle, now: ctx.now() })));
    ctx.emit({ type: "action", action: { verb: "saved", target: "saved", label: item.title, detail: "sem assunto" } });
    return toolOk(`Guardado ${item.id}: ${item.title}`);
  },
});
