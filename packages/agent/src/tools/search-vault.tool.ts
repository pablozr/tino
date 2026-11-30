import { searchQuerySchema } from "@tino/core";
import { defineTool } from "./tool-spec.ts";
import { toolError, toolOk } from "./tool-result.ts";

export const searchVaultTool = defineTool({
  name: "search_vault",
  description: "Busca por texto nas aulas e cursos escritos. Devolve título, trecho e caminho de cada resultado.",
  shape: searchQuerySchema.shape,
  readOnly: true,
  async run(input, ctx) {
    let hits;
    try {
      hits = await ctx.index.search(input);
    } catch {
      return toolError("precondition_failed", "O índice de busca está indisponível agora. Use read_study_state para listar cursos e aulas.");
    }
    if (hits.length === 0) return toolOk("Nenhum resultado.");
    return toolOk(
      hits
        .map((h) => `- ${h.kind === "lesson" ? `cursos/${h.courseId}/${h.lessonId}.md` : `cursos/${h.courseId}/COURSE.md`} "${h.title}": ${h.snippet}`)
        .join("\n"),
    );
  },
});
