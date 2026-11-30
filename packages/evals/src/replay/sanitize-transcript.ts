import { TOOL_PREFIX, WEB_TOOLS } from "@tino/agent";
import { z } from "zod";

const text = z.string();
const toolName = (name: string) => name.startsWith(TOOL_PREFIX) || (WEB_TOOLS as readonly string[]).includes(name);

// Lista branca por tipo de mensagem: o que o zod não nomeia é descartado (session_id, uuid, cwd, plugins, mcp_servers...).
const initSchema = z.object({
  type: z.literal("system"),
  subtype: z.literal("init"),
  apiKeySource: text,
  model: text.optional(),
  tools: z.array(text).transform((names) => names.filter(toolName)).optional(),
  permissionMode: text.optional(),
  claude_code_version: text.optional(),
});
const contentSchema = z.object({
  type: z.enum(["assistant", "user"]),
  parent_tool_use_id: text.nullable().optional(),
  error: text.optional(),
  message: z.object({ role: text.optional(), content: z.unknown() }),
});
const streamSchema = z.object({
  type: z.literal("stream_event"),
  event: z.object({ type: z.literal("content_block_delta"), index: z.number().optional(), delta: z.object({ type: z.literal("text_delta"), text }) }),
});
const resultSchema = z.object({
  type: z.literal("result"),
  subtype: text,
  is_error: z.boolean(),
  num_turns: z.number(),
  duration_ms: z.number().optional(),
  result: text.optional(),
  usage: z.unknown().optional(),
  modelUsage: z.record(z.string(), z.unknown()).optional(),
  total_cost_usd: z.number(),
  permission_denials: z.array(z.object({ tool_name: text })),
  errors: z.array(text).optional(),
  structured_output: z.unknown().optional(),
  stop_reason: text.nullable().optional(),
});
const messageSchema = z.union([initSchema, contentSchema, streamSchema, resultSchema]);

/** Troca o caminho (cru, escapado para JSON e com barras) por `placeholder`. */
function replacePath(json: string, path: string, placeholder: string): string {
  const variants = [JSON.stringify(path).slice(1, -1), path, path.replaceAll("\\", "/")];
  return variants.filter((variant) => variant !== "").reduce((acc, variant) => acc.replaceAll(variant, placeholder), json);
}

/** Mensagem do SDK pronta para commitar, ou `null` se o tipo não está na lista branca. O vault vira `<VAULT>` e o home `<HOME>`. */
export function sanitizeMessage(message: unknown, paths: { vault: string; home: string }): Record<string, unknown> | null {
  const parsed = messageSchema.safeParse(message);
  if (!parsed.success) return null;
  const json = replacePath(replacePath(JSON.stringify(parsed.data), paths.vault, "<VAULT>"), paths.home, "<HOME>");
  return z.record(z.string(), z.unknown()).parse(JSON.parse(json));
}
