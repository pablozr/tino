import type { IndexPort, ModelConfig, RunRecord, TutorPort, VaultPort } from "@tino/core";
import { DEFAULT_LIMITS } from "./config/limits.ts";
import type { Limits } from "./config/limits.ts";
import { authorConceptMap } from "./authoring/run-authoring.ts";
import { cleanAgentEnv } from "./env/clean-env.ts";
import { withLangfuse } from "./run/langfuse.ts";
import { defaultQueryFn } from "./run/query-fn.ts";
import type { QueryFn } from "./run/query-fn.ts";
import { generateSession } from "./session/generate-session.ts";
import { createLiveConversation } from "./session/live-conversation.ts";

/** Orientador de estudo sobre o Claude Agent SDK. Roda com a assinatura do usuário: nenhuma `ANTHROPIC_*` chega ao SDK. */
export function createClaudeTutor(opts: {
  vault: VaultPort;
  index: IndexPort;
  cwd: string;
  models: ModelConfig;
  env?: Record<string, string | undefined>;
  limits?: Limits;
  queryFn?: QueryFn;
  now?: () => Date;
  serialize?: <T>(task: () => Promise<T>) => Promise<T>;
  fetchTitle?: (url: string) => Promise<string | null>;
  onRun?: (record: RunRecord) => void;
}): TutorPort {
  const env = opts.env ?? process.env;
  const cleaned = cleanAgentEnv(env);
  const status = { lastApiKeySource: null as string | null };
  const deps = {
    vault: opts.vault,
    index: opts.index,
    cwd: opts.cwd,
    models: opts.models,
    env: cleaned.env,
    limits: opts.limits ?? DEFAULT_LIMITS,
    queryFn: opts.queryFn ?? defaultQueryFn,
    now: opts.now ?? (() => new Date()),
    serialize: opts.serialize ?? (<T>(task: () => Promise<T>) => task()),
    fetchTitle: opts.fetchTitle ?? (async () => null),
    onRun: withLangfuse(env, opts.onRun),
    onApiKeySource: (source: string) => void (status.lastApiKeySource = source),
  };
  const conversation = createLiveConversation(deps);
  return {
    chat: (input) => conversation.chat(input),
    generateSession: (input) => generateSession(deps, input),
    buildConceptMap: (input) => authorConceptMap(deps, input),
    status: () => ({ apiKeyWasSet: cleaned.hadApiKey, authTokenWasSet: cleaned.hadAuthToken, lastApiKeySource: status.lastApiKeySource }),
    async close() {
      conversation.close();
    },
  };
}
