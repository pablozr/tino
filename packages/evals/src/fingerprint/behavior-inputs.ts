import { readdir } from "node:fs/promises";
import { join } from "node:path";

/**
 * Tudo que muda o que o orientador diz ou faz: prompts, ferramentas, opções do SDK, limites, modelos, os esquemas
 * e regras do `core` que o modelo lê, o juiz e a versão do SDK (esta entra em `compute.ts`).
 *
 * Ficam de fora, de propósito: testes, snapshots e `testing/`; a orquestração do agente (`run/`, `stream/`,
 * `errors/`, `session/`, `create-claude-tutor.ts`); `packages/server`, `packages/vault`, `packages/index` e `apps/*`;
 * CSS e documentos; e os casos, que têm hash próprio.
 */
const core = (dir: string, file: string) => ({ dir: `packages/core/src/${dir}`, pattern: new RegExp(`^${file.replaceAll(".", "\\.")}$`) });

export const BEHAVIOR_INPUTS = [
  { dir: "packages/agent/src/prompts", pattern: /^(?:[^/]+\.md|context\.prompt\.ts)$/ },
  { dir: "packages/agent/src/tools", pattern: /^(?:[^/]+\.tool\.ts|tool-sets\.ts|tool-result\.ts|tool-spec\.ts)$/ },
  { dir: "packages/agent/src/authoring", pattern: /^(?!.*\.test)[^/]+\.ts$/ },
  { dir: "packages/agent/src/discovery", pattern: /^(?!.*\.test)[^/]+\.ts$/ },
  { dir: "packages/agent/src/structured", pattern: /^structured-query\.ts$/ },
  { dir: "packages/agent/src/config", pattern: /^(?:agent-options|limits|models\.config)\.ts$/ },
  { dir: "packages/agent/src/grading", pattern: /^(?!.*\.test)[^/]+\.ts$/ },
  core("assessment", "assessment.schema.ts"),
  core("discovery", "discovery.schema.ts"),
  core("lesson", "lesson.schema.ts"),
  core("mistake", "mistake.schema.ts"),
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

const SUBAGENT_CONFIG = { dir: "packages/agent/src/config", pattern: /^(?:agent-options|limits|models\.config)\.ts$/ };
const SUBAGENT_STRUCTURED = { dir: "packages/agent/src/structured", pattern: /^structured-query\.ts$/ };

/** Subconjunto conservador de `BEHAVIOR_INPUTS` que molda a saída do autor (curso e aula). */
export const AUTHOR_INPUTS = [
  { dir: "packages/agent/src/prompts", pattern: /^(?:author-(?:lesson|course)\.(?:system|user)|author-lesson\.guide|structured-repair\.user)\.md$/ },
  { dir: "packages/agent/src/authoring", pattern: /^(?!.*\.test)[^/]+\.ts$/ },
  SUBAGENT_STRUCTURED,
  SUBAGENT_CONFIG,
  { dir: "packages/agent/src/tools", pattern: /^author-(?:lesson|course)\.tool\.ts$/ },
  core("lesson", "lesson.schema.ts"),
  core("mistake", "mistake.schema.ts"),
  core("course", "course.schema.ts"),
];

/** Subconjunto conservador de `BEHAVIOR_INPUTS` que molda a saída da pesquisa de tópicos. */
export const RESEARCH_INPUTS = [
  { dir: "packages/agent/src/prompts", pattern: /^(?:discover-topics\.(?:system|user)|structured-repair\.user)\.md$/ },
  { dir: "packages/agent/src/discovery", pattern: /^(?!.*\.test)[^/]+\.ts$/ },
  SUBAGENT_STRUCTURED,
  SUBAGENT_CONFIG,
  { dir: "packages/agent/src/tools", pattern: /^discover-topics\.tool\.ts$/ },
  core("discovery", "discovery.schema.ts"),
];

/** Caminhos (relativos à raiz do repositório, com `/`) que uma entrada casa hoje, em ordem. */
export async function listInputFiles(repoRoot: string, entry: (typeof BEHAVIOR_INPUTS)[number]): Promise<string[]> {
  const names = await readdir(join(repoRoot, entry.dir), { withFileTypes: true });
  return names
    .filter((name) => name.isFile() && entry.pattern.test(name.name))
    .map((name) => `${entry.dir}/${name.name}`)
    .sort();
}
