import type { McpServerConfig, Options } from "@anthropic-ai/claude-agent-sdk";
import type { ModelName } from "@tino/core";
import { EFFORT, modelOption } from "../../config/models.config.ts";
import type { WebLimits } from "../model-runtime.ts";
import { webLimitHooks } from "./web-limits.ts";

const TOOL_SERVER_NAME = "tino";
/** Prefixo com que o SDK enxerga uma ferramenta do servidor in-process. */
export const TOOL_PREFIX = `mcp__${TOOL_SERVER_NAME}__`;
/** Únicas ferramentas nativas liberadas, e só no chat. */
export const WEB_TOOLS: readonly string[] = ["WebSearch", "WebFetch"];

// Sem ferramentas nativas, sem settings do usuário, sem sessão salva, e o que não está liberado é negado.
const ISOLATED = { tools: [], settingSources: [], persistSession: false, permissionMode: "dontAsk" } satisfies Options;

/** Chat e sessão: as ferramentas do servidor `tino` listadas em `toolNames` e, com `web`, WebSearch e WebFetch. Nada mais é liberado. */
export function buildToolOptions(input: {
  model: ModelName;
  env: Record<string, string>;
  cwd: string;
  toolServer: McpServerConfig;
  toolNames: string[];
  web: boolean;
  maxTurns: number;
  maxBudgetUsd?: number;
}): Options {
  return {
    ...ISOLATED,
    ...(input.web ? { tools: [...WEB_TOOLS] } : {}),
    ...modelOption(input.model),
    env: input.env,
    cwd: input.cwd,
    mcpServers: { [TOOL_SERVER_NAME]: input.toolServer },
    allowedTools: [...input.toolNames.map((name) => `${TOOL_PREFIX}${name}`), ...(input.web ? WEB_TOOLS : [])],
    maxTurns: input.maxTurns,
    ...(input.maxBudgetUsd !== undefined ? { maxBudgetUsd: input.maxBudgetUsd } : {}),
  };
}

/** Chamada que devolve JSON no schema dado: sem ferramentas, ou só WebSearch e WebFetch com `web`. */
export function buildStructuredOptions(input: {
  model: ModelName;
  env: Record<string, string>;
  cwd: string;
  jsonSchema: Record<string, unknown>;
  maxTurns: number;
  maxBudgetUsd: number;
  web: boolean | WebLimits;
  effort?: Options["effort"];
}): Options {
  return {
    ...ISOLATED,
    ...(input.web ? { tools: [...WEB_TOOLS], allowedTools: [...WEB_TOOLS] } : {}),
    ...(typeof input.web === "object" ? { hooks: webLimitHooks(input.web) } : {}),
    ...modelOption(input.model),
    effort: input.effort ?? EFFORT,
    env: input.env,
    cwd: input.cwd,
    maxTurns: input.maxTurns,
    maxBudgetUsd: input.maxBudgetUsd,
    outputFormat: { type: "json_schema", schema: input.jsonSchema },
  };
}

export const CHAT_STREAM_OPTIONS = { includePartialMessages: true, thinking: { type: "adaptive", display: "summarized" } } satisfies Options;
