import type { EffortLevel } from "@anthropic-ai/claude-agent-sdk";
import { issueFromZod, modelConfigSchema } from "@tino/core";
import type { ModelConfig, ModelName, Result } from "@tino/core";

export const DEFAULT_MODELS: ModelConfig = {
  session: "haiku",
  chat: "claude-sonnet-5-5",
  research: "sonnet",
  author: "opus",
  grader: "sonnet",
  judge: "opus",
};

/** Esforço da sessão, da autoria e do juiz. O chat usa o padrão da CLI (ADR 0016). */
export const EFFORT: EffortLevel = "medium";

const MODEL_ENV = {
  session: "TINO_MODEL_SESSION",
  chat: "TINO_MODEL_CHAT",
  research: "TINO_MODEL_RESEARCH",
  author: "TINO_MODEL_AUTHOR",
  authorMapPartial: "TINO_MODEL_AUTHOR_MAP_PARTIAL",
  grader: "TINO_MODEL_GRADER",
  judge: "TINO_MODEL_JUDGE",
} satisfies Record<keyof ModelConfig, string>;

/** Prioridade: overrides, depois env `TINO_MODEL_<PAPEL>`, depois o padrão. */
export function resolveModels(input: { env: Record<string, string | undefined>; overrides?: Partial<ModelConfig> }): Result<ModelConfig> {
  const merged: Record<string, string> = { ...DEFAULT_MODELS };
  for (const role of Object.keys(MODEL_ENV) as (keyof ModelConfig)[]) {
    const fromEnv = input.env[MODEL_ENV[role]];
    if (fromEnv) merged[role] = fromEnv;
    const override = input.overrides?.[role];
    if (override) merged[role] = override;
  }
  const parsed = modelConfigSchema.safeParse(merged);
  return parsed.success ? { ok: true, value: parsed.data } : { ok: false, error: issueFromZod(parsed.error) };
}

/** `default` deixa o SDK usar o modelo padrão da CLI. */
export function modelOption(name: ModelName): { model?: string } {
  return name === "default" ? {} : { model: name };
}
