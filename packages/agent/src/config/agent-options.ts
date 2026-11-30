import type { EffortLevel, McpServerConfig, Options } from "@anthropic-ai/claude-agent-sdk";
import type { ModelName } from "@tino/core";
import { modelOption } from "./models.config.ts";

const TOOL_SERVER_NAME = "tino";

// Sem ferramentas nativas, sem settings do usuário, sem sessão salva, e o que não está liberado é negado.
const ISOLATED = { tools: [], settingSources: [], persistSession: false, permissionMode: "dontAsk" } satisfies Options;

/** Chat e sessão: só as ferramentas do servidor `tino` listadas em `toolNames`. */
export function buildToolOptions(input: {
  model: ModelName;
  env: Record<string, string>;
  cwd: string;
  toolServer: McpServerConfig;
  toolNames: string[];
  maxTurns: number;
  maxBudgetUsd?: number;
  effort?: EffortLevel;
}): Options {
  return {
    ...ISOLATED,
    ...modelOption(input.model),
    env: input.env,
    cwd: input.cwd,
    mcpServers: { [TOOL_SERVER_NAME]: input.toolServer },
    // Nome com que o SDK enxerga uma ferramenta do servidor in-process.
    allowedTools: input.toolNames.map((name) => `mcp__${TOOL_SERVER_NAME}__${name}`),
    maxTurns: input.maxTurns,
    ...(input.maxBudgetUsd !== undefined ? { maxBudgetUsd: input.maxBudgetUsd } : {}),
    ...(input.effort !== undefined ? { effort: input.effort } : {}),
  };
}

/** Chamada sem ferramentas que devolve JSON no schema dado. */
export function buildStructuredOptions(input: {
  model: ModelName;
  env: Record<string, string>;
  cwd: string;
  jsonSchema: Record<string, unknown>;
  maxTurns: number;
  maxBudgetUsd: number;
}): Options {
  return {
    ...ISOLATED,
    ...modelOption(input.model),
    env: input.env,
    cwd: input.cwd,
    maxTurns: input.maxTurns,
    maxBudgetUsd: input.maxBudgetUsd,
    outputFormat: { type: "json_schema", schema: input.jsonSchema },
  };
}
