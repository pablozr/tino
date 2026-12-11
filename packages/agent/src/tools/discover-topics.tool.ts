import { z } from "zod";
import { discoverTopics } from "../agents/research/run-discovery.ts";
import { defineTool } from "./tool-spec.ts";

export const discoverTopicsTool = defineTool({
  name: "discover_topics",
  description:
    "Pesquisa na web (leva de 1 a 4 min) e devolve de 2 a 3 propostas de assunto para a lacuna do aluno, cada uma com fontes lidas de verdade, e grava a descoberta em descobertas/. Em brief, diga a lacuna, o nível e o objetivo do aluno, sem nomes de pessoas ou empresas. Não cria curso: depois da escolha do aluno, use author_course.",
  shape: { brief: z.string().min(20).max(2000) },
  readOnly: false,
  run: (input, ctx) => discoverTopics(ctx, input),
});
