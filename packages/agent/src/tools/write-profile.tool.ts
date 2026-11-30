import { issuesFromZod, profileFrontmatterSchema, profileSchema, toLocalDate } from "@tino/core";
import { z } from "zod";
import { defineTool } from "./tool-spec.ts";
import { toolError, toolOk } from "./tool-result.ts";

export const writeProfileTool = defineTool({
  name: "write_profile",
  description: "Grava o perfil do aluno (perfil.md): quem é, o que faz, o que quer aprender e como estuda. Substitui o perfil anterior, então inclua tudo o que deve ser mantido.",
  shape: { body: z.string().min(1), repos: profileFrontmatterSchema.shape.repos },
  readOnly: false,
  async run({ body, repos }, ctx) {
    const parsed = profileSchema.safeParse({ updatedAt: toLocalDate(ctx.now()), body, ...(repos ? { repos } : {}) });
    if (!parsed.success) return toolError("invalid_input", "Corrija os campos e chame de novo.", issuesFromZod(parsed.error));
    const existed = (await ctx.vault.readProfile()) !== null;
    await ctx.vault.writeProfile(parsed.data);
    ctx.index.markDirty();
    ctx.emit({ type: "action", action: { verb: existed ? "changed" : "created", target: "profile", label: "Perfil" } });
    return toolOk("OK perfil.md salvo.");
  },
});
