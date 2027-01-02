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
import { editText } from "./edit-text.ts";
import { defineTool } from "./tool-spec.ts";
import { toolError, toolOk } from "./tool-result.ts";

export const writeProfileTool = defineTool({
  name: "write_profile",
  description: "Grava no perfil do aluno (perfil.md): quem é, o que faz, o que quer aprender e como estuda. body entra no fim do perfil e o texto anterior continua lá: envie só o que é novo. Para corrigir ou tirar algo, copie em replaces o trecho exato de read_study_state; body entra no lugar dele (vazio apaga o trecho). A seção \"Avaliações\" (entre marcadores) é gerada pelo Tino a partir das notas: não a escreva, ela é mantida sozinha.",
  shape: { body: z.string(), replaces: z.string().min(1).optional(), repos: profileFrontmatterSchema.shape.repos },
  readOnly: false,
  async run({ body, replaces, repos }, ctx) {
    // O app também regrava o perfil (seção "Avaliações"): ler-modificar-gravar passa pela fila de escrita.
    const saved = await ctx.serialize(async () => {
      const current = await ctx.vault.readProfile();
      // `readProfile` dá `null` sem arquivo e com ele ilegível; no segundo caso, gravar apagaria o texto do aluno.
      const issue = current === null ? ctx.vault.issues().find(({ path }) => path === "perfil.md") : undefined;
      if (issue) return toolError("precondition_failed", "O perfil.md está ilegível e não foi alterado. Avise o aluno para corrigir o arquivo.", [issue]);
      // A seção "Avaliações" é derivada pelo core: o que o modelo mandar dela é descartado e a atual é mantida.
      const edited = editText(stripAssessmentsSection(current?.body ?? ""), stripAssessmentsSection(body), replaces);
      if (!edited.ok) return toolError("invalid_input", "Nada foi gravado. Leia o texto atual em read_study_state e chame de novo.", [edited.error]);
      const allRepos = [...new Set([...(current?.repos ?? []), ...(repos ?? [])])];
      const parsed = profileSchema.safeParse({
        updatedAt: toLocalDate(ctx.now()),
        body: replaceAssessmentsSection(edited.value, assessmentsSectionOf(current?.body ?? "")),
        ...(allRepos.length > 0 ? { repos: allRepos } : {}),
      });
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
