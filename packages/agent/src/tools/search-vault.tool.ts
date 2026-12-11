import { searchQuerySchema } from "@tino/core";
import { defineTool } from "./tool-spec.ts";
import { toolError, toolOk } from "./tool-result.ts";

const DEFAULT_LIMIT = 4;

export const searchVaultTool = defineTool({
  name: "search_vault",
  description: "Busca nas aulas, cursos e descobertas gravados. Devolve título, trecho e caminho. Use courseId e kinds para focar a busca ou offset para ver mais resultados.",
  shape: {
    ...searchQuerySchema.shape,
    limit: searchQuerySchema.shape.limit.default(DEFAULT_LIMIT),
    offset: searchQuerySchema.shape.offset.describe("Posição inicial. Use o próximo offset com o mesmo texto e filtros."),
  },
  readOnly: true,
  async run(input, ctx) {
    let hits;
    try {
      hits = await ctx.index.search(input);
    } catch {
      return toolError("precondition_failed", "O índice de busca está indisponível agora. Use read_study_state para listar cursos e passe courseId para ver as aulas.");
    }
    if (hits.length === 0) return toolOk("Nenhum resultado.");

    const lines = hits.map((h) => `- ${h.path} "${h.title}": ${h.snippet}`);
    if (hits.length === input.limit) lines.push(`Para buscar mais com os mesmos filtros, use offset: ${(input.offset ?? 0) + hits.length}.`);
    return toolOk(lines.join("\n"));
  },
});
