import { query } from "@anthropic-ai/claude-agent-sdk";
import type { Options, SDKMessage, SDKUserMessage } from "@anthropic-ai/claude-agent-sdk";
import type { ToolOutcome } from "../../tools/tool-result.ts";

export type ToolRunner = { call(name: string, input: unknown): Promise<ToolOutcome> };

export type AgentQuery = AsyncIterable<SDKMessage> & { interrupt(): Promise<unknown>; close(): void };

export type QueryFn = (args: { prompt: string | AsyncIterable<SDKUserMessage>; options: Options; tools: ToolRunner }) => AgentQuery;

/** Os testes sempre injetam um queryFn falso; chegar aqui sob o vitest é um erro de teste. */
export const defaultQueryFn: QueryFn = ({ prompt, options }) => {
  if (process.env.VITEST) throw new Error("Teste chamou o SDK real: injete um queryFn falso.");
  return query({ prompt, options });
};
