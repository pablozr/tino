import {
  assessmentsSectionOf,
  issuesFromZod,
  profileFrontmatterSchema,
  profileSchema,
  replaceAssessmentsSection,
  stripAssessmentsSection,
  toLocalDate,
} from "@tino/core";
import { z } from "zod";
import { defineTool } from "./tool-spec.ts";
import { toolError, toolOk } from "./tool-result.ts";

export const writeProfileTool = defineTool({
  name: "write_profile",
  description: "Grava o perfil do aluno (perfil.md): quem é, o que faz, o que quer aprender e como estuda. Substitui o perfil anterior, então inclua tudo o que deve ser mantido. A seção \"Avaliações\" (entre marcadores) é gerada pelo Tino a partir das notas: não a escreva, ela é mantida sozinha.",
  shape: { body: z.string().min(1), repos: profileFrontmatterSchema.shape.repos },
  readOnly: false,
  async run({ body, repos }, ctx) {
    // O app também regrava o perfil (seção "Avaliações"): ler-modificar-gravar passa pela fila de escrita.
    const saved = await ctx.serialize(async () => {
      const current = await ctx.vault.readProfile();
      // A seção "Avaliações" é derivada pelo core: o que o modelo mandar dela é descartado e a atual é mantida.
      const kept = replaceAssessmentsSection(stripAssessmentsSection(body), assessmentsSectionOf(current?.body ?? ""));
      const parsed = profileSchema.safeParse({ updatedAt: toLocalDate(ctx.now()), body: kept, ...(repos ? { repos } : {}) });
      if (!parsed.success) return toolError("invalid_input", "Corrija os campos e chame de novo.", issuesFromZod(parsed.error));
      await ctx.vault.writeProfile(parsed.data);
      return { existed: current !== null };
    });
    if ("ok" in saved) return saved;
    ctx.index.markDirty();
    ctx.emit({ type: "action", action: { verb: saved.existed ? "changed" : "created", target: "profile", label: "Perfil" } });
    return toolOk("OK perfil.md salvo.");
  },
});
