import { z } from "zod";
import { defineTool } from "./tool-spec.ts";
import { toolError, toolOk } from "./tool-result.ts";

export const readDiscoveryProposalTool = defineTool({
  name: "read_discovery_proposal",
  description: "Lê objetivos e notas da última pesquisa por caminho e número da proposta.",
  shape: { path: z.string().min(1), proposal: z.number().int().min(1).max(3) },
  readOnly: true,
  async run({ path, proposal }, ctx) {
    const discovery = ctx.lastDiscovery;
    const detail = discovery?.path === path ? discovery.proposals[proposal - 1] : undefined;
    if (!detail) return toolError("not_found", "Proposta indisponível. Use o caminho e o número da última descoberta desta conversa.");

    const data = { objetivos: detail.whatYouWillLearn, notasNaOrdemDasFontes: detail.sources.map(({ note }) => note) };
    return toolOk(`Dados da proposta ${proposal}: ${JSON.stringify(data)}\nNão chame author_course antes da escolha.`);
  },
});
