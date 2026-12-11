import { createSdkMcpServer, tool } from "@anthropic-ai/claude-agent-sdk";
import { authorCourseTool } from "./author-course.tool.ts";
import { authorLessonTool } from "./author-lesson.tool.ts";
import { discoverTopicsTool } from "./discover-topics.tool.ts";
import { proposeSessionTool } from "./propose-session.tool.ts";
import { readDiscoveryProposalTool } from "./read-discovery-proposal.tool.ts";
import { readLessonTool } from "./read-lesson.tool.ts";
import { readStateTool } from "./read-state.tool.ts";
import { saveInterestTool } from "./save-interest.tool.ts";
import { searchVaultTool } from "./search-vault.tool.ts";
import type { ToolContext } from "./tool-context.ts";
import { toolError } from "./tool-result.ts";
import { updateSavedTool } from "./update-saved.tool.ts";
import { toolServerTimeoutMs } from "../config/limits.ts";
import { writePlanTool } from "./write-plan.tool.ts";
import { writeProfileTool } from "./write-profile.tool.ts";

/** A ferramenta `Agent` nunca entra em nenhum conjunto: a autoria é uma chamada estruturada, não um subagente. */
export const TOOL_SETS = {
  chat: [readStateTool, readLessonTool, searchVaultTool, authorLessonTool, authorCourseTool, discoverTopicsTool, readDiscoveryProposalTool, saveInterestTool, updateSavedTool, writeProfileTool, writePlanTool],
  interview: [readStateTool, writeProfileTool, writePlanTool, authorCourseTool],
  session: [readStateTool, readLessonTool, searchVaultTool, proposeSessionTool],
};

/** Executa uma ferramenta do conjunto pelo nome simples (sem o prefixo mcp__tino__). */
export function createToolRunner(set: keyof typeof TOOL_SETS, ctx: ToolContext) {
  return {
    async call(name: string, input: unknown) {
      const spec = TOOL_SETS[set].find((t) => t.name === name);
      if (!spec) return toolError("invalid_input", `Ferramenta desconhecida: ${name}.`);
      return spec.call(input, ctx);
    },
  };
}

/** Servidor MCP in-process `tino` com as ferramentas do conjunto, todas ligadas ao mesmo contexto. */
export function createToolServer(set: keyof typeof TOOL_SETS, ctx: ToolContext) {
  const runner = createToolRunner(set, ctx);
  return createSdkMcpServer({
    name: "tino",
    alwaysLoad: true,
    timeout: toolServerTimeoutMs(ctx.limits),
    tools: TOOL_SETS[set].map((spec) =>
      tool(spec.name, spec.description, spec.shape, async (input) => {
        const outcome = await runner.call(spec.name, input);
        return { content: [{ type: "text" as const, text: outcome.text }], isError: !outcome.ok };
      }, { annotations: { readOnlyHint: spec.readOnly } }),
    ),
  });
}
