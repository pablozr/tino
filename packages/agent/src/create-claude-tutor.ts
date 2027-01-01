import type { IndexPort, Language, ModelConfig, RunRecord, TutorPort, VaultPort } from "@tino/core";
import { DEFAULT_LIMITS } from "./config/limits.ts";
import type { Limits } from "./config/limits.ts";
import { authorConceptMap } from "./agents/author/run-authoring.ts";
import { cleanAgentEnv } from "./runtime/claude/clean-env.ts";
import { createClaudeRuntime } from "./runtime/claude/claude-runtime.ts";
import type { QueryFn } from "./runtime/claude/query-fn.ts";
import type { ModelRuntime } from "./runtime/model-runtime.ts";
import type { AgentDeps } from "./tools/tool-context.ts";
import { generateSession } from "./agents/session/generate-session.ts";
import { createCourse, prepareLesson } from "./agents/session/prepare-lesson.ts";
import { researchDirection } from "./agents/research/run-direction.ts";
import { createLiveConversation } from "./agents/tutor/live-conversation.ts";

/** Orientador de estudo sobre o Claude Agent SDK. Roda com a assinatura do usuário: nenhuma `ANTHROPIC_*` chega ao SDK. */
export function createClaudeTutor(opts: {
  vault: VaultPort;
  index: IndexPort;
  cwd: string;
  models: ModelConfig;
  env?: Record<string, string | undefined>;
  limits?: Limits;
  queryFn?: QueryFn;
  runtime?: ModelRuntime;
  selectChatRuntime?: AgentDeps["selectChatRuntime"];
  language?: () => Promise<Language>;
  /** O autor lê e cita páginas antes de escrever cada aula; desligado por padrão. */
  authorSources?: boolean;
  now?: () => Date;
  serialize?: <T>(task: () => Promise<T>) => Promise<T>;
  fetchTitle?: (url: string) => Promise<string | null>;
  onRun?: (record: RunRecord) => void;
}): TutorPort {
  const cleaned = cleanAgentEnv(opts.env ?? process.env);
  const status = { lastApiKeySource: null as string | null };
  const deps = {
    vault: opts.vault,
    index: opts.index,
    cwd: opts.cwd,
    models: opts.models,
    env: cleaned.env,
    limits: opts.limits ?? DEFAULT_LIMITS,
    runtime: opts.runtime ?? createClaudeRuntime(opts.queryFn),
    ...(opts.selectChatRuntime ? { selectChatRuntime: opts.selectChatRuntime } : {}),
    ...(opts.language ? { language: opts.language } : {}),
    ...(opts.authorSources ? { authorSources: true } : {}),
    now: opts.now ?? (() => new Date()),
    serialize: opts.serialize ?? (<T>(task: () => Promise<T>) => task()),
    fetchTitle: opts.fetchTitle ?? (async () => null),
    onRun: opts.onRun ?? (() => {}),
    onApiKeySource: (source: string) => void (status.lastApiKeySource = source),
  };
  const conversation = createLiveConversation(deps);
  return {
    chat: (input) => conversation.chat(input),
    generateSession: (input) => generateSession(deps, input),
    buildConceptMap: (input) => authorConceptMap(deps, input),
    prepareLesson: (input) => prepareLesson(deps, input),
    createCourse: (input) => createCourse(deps, input),
    researchDirection: (input) => researchDirection(deps, input),
    status: () => ({ apiKeyWasSet: cleaned.hadApiKey, authTokenWasSet: cleaned.hadAuthToken, lastApiKeySource: status.lastApiKeySource }),
    async close() {
      conversation.close();
    },
  };
}
