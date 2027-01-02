import type { ModelName, RunRecord } from "@tino/core";
import type { ZodRawShape } from "zod";
import type { ToolOutcome } from "../tools/tool-result.ts";

export type ScopedTools = {
  definitions: readonly { name: string; description: string; shape: ZodRawShape; readOnly: boolean }[];
  timeoutMs: number;
  call(name: string, input: unknown): Promise<ToolOutcome>;
};

export type RuntimePrompt = string | { type: "text"; text: string }[];

export type RuntimeEffort = "low" | "medium" | "high";

/** Máximo de buscas e de páginas abertas na sessão inteira, com os reparos. */
export type WebLimits = { searches: number; pages: number };

export type RunRequest = {
  model: ModelName;
  systemPrompt: string;
  env: Record<string, string>;
  cwd: string;
  maxRounds: number;
  maxCostUsd?: number;
} & (
  | { output: "text"; web: boolean; role: "chat" | "interview" | "session"; effort?: RuntimeEffort; tools: ScopedTools; messages: string | AsyncIterable<string> }
  /** Em `web`, com limites, o motor nega o que passar deles; `true` libera sem limite. */
  | { output: "structured"; web: boolean | WebLimits; role: RunRecord["kind"]; effort?: RuntimeEffort; jsonSchema: Record<string, unknown>; maxCostUsd: number; messages: string | AsyncIterable<RuntimePrompt> }
);

type AssistantBlock = { kind: "text"; text: string } | { kind: "tool-call"; id: string; name: string; input: unknown };
type Usage = RunRecord["usage"];

export type RuntimeResult = {
  kind: "end" | "error";
  subtype: string;
  message: string;
  structured?: unknown;
  numTurns: number;
  deniedTools: string[];
  cumulativeCostUsd: number | null;
  cumulativeUsage: Usage;
};

export type RuntimeEvent =
  | { kind: "start"; apiKeySource: string; model?: string }
  | { kind: "text-delta" | "thinking-delta"; text: string }
  | { kind: "assistant"; topLevel: boolean; model?: string; error?: string; blocks: AssistantBlock[] }
  | { kind: "tool-results"; topLevel: boolean; results: { id: string; ok: boolean; content: unknown }[] }
  | RuntimeResult;

export type RuntimeSession = AsyncIterable<RuntimeEvent> & {
  interrupt(): Promise<unknown>;
  close(): void;
};

/** Uma sessão pode durar vários turnos; cada evento terminal encerra só o turno corrente. */
export type ModelRuntime = {
  open(request: RunRequest): RuntimeSession;
};
