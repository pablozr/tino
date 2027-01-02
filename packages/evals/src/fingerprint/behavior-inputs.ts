import { readdir } from "node:fs/promises";
import { join } from "node:path";

/**
 * Tudo que muda o que o orientador diz ou faz: prompts, ferramentas, opções do SDK, limites, modelos, os esquemas
 * e regras do `core` que o modelo lê, o juiz e a versão do SDK (esta entra em `compute.ts`).
 *
 * Ficam de fora, de propósito: testes, snapshots e `testing/`; a orquestração do agente (`run/`, `stream/`,
 * `errors/`, `live-conversation.ts`, `generate-session.ts`, `create-claude-tutor.ts`); servidor, vault, índice e apps;
 * CSS e documentos; e os casos, que têm hash próprio.
 */
const core = (dir: string, file: string) => ({ dir: `packages/core/src/${dir}`, pattern: new RegExp(`^${file.replaceAll(".", "\\.")}$`) });

const SHARED_PROMPTS = { dir: "packages/agent/src/agents", pattern: /^(?:prompt-files\.ts|structured-(?:patch|repair)\.user\.md)$/ };
const AUTHOR = { dir: "packages/agent/src/agents/author", pattern: /^(?!.*\.test)[^/]+\.(?:md|ts)$/ };
const RESEARCH = { dir: "packages/agent/src/agents/research", pattern: /^(?!.*\.test)[^/]+\.(?:md|ts)$/ };
const CLAUDE_RUNTIME = { dir: "packages/agent/src/runtime/claude", pattern: /^(?:agent-options|claude-runtime|clean-env|normalize-event|query-fn)\.ts$/ };

export const BEHAVIOR_INPUTS = [
  SHARED_PROMPTS,
  { dir: "packages/agent/src/agents/tutor", pattern: /^(?:[^/]+\.md|context\.prompt\.ts|tools\.ts)$/ },
  { dir: "packages/agent/src/agents/session", pattern: /^(?:[^/]+\.md|tools\.ts)$/ },
  { dir: "packages/agent/src/tools", pattern: /^(?:[^/]+\.tool\.ts|edit-text\.ts|tool-sets\.ts|tool-result\.ts|tool-spec\.ts)$/ },
  AUTHOR,
  RESEARCH,
  { dir: "packages/agent/src/structured", pattern: /^(?:field-patch|structured-query)\.ts$/ },
  { dir: "packages/agent/src/config", pattern: /^(?:limits|models\.config)\.ts$/ },
  CLAUDE_RUNTIME,
  { dir: "packages/agent/src/agents/grader", pattern: /^(?!.*\.test)[^/]+\.(?:md|ts)$/ },
  core("assessment", "assessment.schema.ts"),
  core("discovery", "discovery.schema.ts"),
  core("direction", "direction.schema.ts"),
  core("direction", "direction.rules.ts"),
  core("lesson", "lesson.schema.ts"),
  core("mistake", "mistake.schema.ts"),
  core("mistake", "open-mistakes.rules.ts"),
  core("mistake", "fragile-steps.rules.ts"),
  core("course", "course.schema.ts"),
  core("saved", "saved.schema.ts"),
  core("session", "session.schema.ts"),
  core("session", "session.rules.ts"),
  core("profile", "profile.schema.ts"),
  core("tutor", "progress-facts.rules.ts"),
  core("tutor", "tutor-context.rules.ts"),
  core("index", "index.schema.ts"),
  { dir: "packages/evals/judge", pattern: /^judge\.system\.md$/ },
  { dir: "packages/evals/judge/rubrics", pattern: /^[^/]+\.md$/ },
];

const SUBAGENT_CONFIG = { dir: "packages/agent/src/config", pattern: /^(?:limits|models\.config)\.ts$/ };
const SUBAGENT_STRUCTURED = { dir: "packages/agent/src/structured", pattern: /^(?:field-patch|structured-query)\.ts$/ };

/** Subconjunto conservador de `BEHAVIOR_INPUTS` que molda a saída do autor (curso e aula). */
export const AUTHOR_INPUTS = [
  SHARED_PROMPTS,
  { dir: AUTHOR.dir, pattern: /^(?:author-(?:lesson|course)\.(?:system|user)\.md|author-lesson-sources\.user\.md|(?!.*\.test)[^/]+\.ts)$/ },
  SUBAGENT_STRUCTURED,
  SUBAGENT_CONFIG,
  CLAUDE_RUNTIME,
  { dir: "packages/agent/src/tools", pattern: /^author-(?:lesson|course)\.tool\.ts$/ },
  core("lesson", "lesson.schema.ts"),
  core("mistake", "mistake.schema.ts"),
  core("mistake", "open-mistakes.rules.ts"),
  core("mistake", "fragile-steps.rules.ts"),
  core("course", "course.schema.ts"),
];

/** Subconjunto conservador de `BEHAVIOR_INPUTS` que molda a saída da pesquisa de tópicos. */
export const RESEARCH_INPUTS = [
  SHARED_PROMPTS,
  RESEARCH,
  SUBAGENT_STRUCTURED,
  SUBAGENT_CONFIG,
  CLAUDE_RUNTIME,
  { dir: "packages/agent/src/tools", pattern: /^discover-topics\.tool\.ts$/ },
  core("discovery", "discovery.schema.ts"),
  core("direction", "direction.schema.ts"),
  core("direction", "direction.rules.ts"),
];

/** Caminhos (relativos à raiz do repositório, com `/`) que uma entrada casa hoje, em ordem. */
export async function listInputFiles(repoRoot: string, entry: (typeof BEHAVIOR_INPUTS)[number]): Promise<string[]> {
  const names = await readdir(join(repoRoot, entry.dir), { withFileTypes: true });
  return names
    .filter((name) => name.isFile() && entry.pattern.test(name.name))
    .map((name) => `${entry.dir}/${name.name}`)
    .sort();
}
