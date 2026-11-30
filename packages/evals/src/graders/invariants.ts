import { TOOL_SETS, WEB_TOOLS } from "@tino/agent";
import { z } from "zod";
import {
  parseCourseMarkdown,
  parseDiscoveryMarkdown,
  parseLessonMarkdown,
  parsePlanMarkdown,
  parseProfileMarkdown,
  progressSchema,
  todaySessionSchema,
} from "@tino/core";
import type { EvalObservation, Result } from "@tino/core";
import { calledTools } from "./called-tools.ts";
import { defineGrader } from "./define-grader.ts";

const ALLOWED_TOOLS = new Set<string>([...Object.values(TOOL_SETS).flatMap((set) => set.map((t) => t.name)), ...WEB_TOOLS]);

/** Relê um arquivo escrito pelo agente com o parser do core. Devolve a mensagem de erro, ou null se válido. */
function parseWritten(path: string, content: string): string | null {
  const unwrap = (result: Result<unknown>) => (result.ok ? null : result.error.message);
  const course = /^cursos\/([^/]+)\/COURSE\.md$/.exec(path);
  if (course) return unwrap(parseCourseMarkdown(course[1] ?? "", content));
  const lesson = /^cursos\/[^/]+\/([^/]+)\.md$/.exec(path);
  if (lesson) return unwrap(parseLessonMarkdown(lesson[1] ?? "", content));
  if (/^descobertas\/[^/]+\.md$/.test(path)) return unwrap(parseDiscoveryMarkdown(content));
  if (path === "perfil.md") return unwrap(parseProfileMarkdown(content));
  if (path === "plano.md") return unwrap(parsePlanMarkdown(content));
  const json = path === "progresso.json" ? progressSchema : path === "hoje.json" || /^sessoes\/[^/]+\.json$/.test(path) ? todaySessionSchema : null;
  if (!json) return null;
  try {
    const parsed = json.safeParse(JSON.parse(content));
    return parsed.success ? null : z.prettifyError(parsed.error);
  } catch {
    return "JSON inválido";
  }
}

function writtenProblems(obs: EvalObservation): string[] {
  const problems: string[] = [];
  for (const path of [...obs.changes.created, ...obs.changes.modified]) {
    const content = obs.filesAfter[path]?.content;
    const message = content === undefined ? null : parseWritten(path, content);
    if (message) problems.push(`${path}: ${message}`);
  }
  return problems;
}

export const invariantGraders = [
  defineGrader({
    name: "api-key-source-none",
    invariant: true,
    params: {},
    check: (obs) => {
      const sources = obs.runs.map((run) => run.apiKeySource);
      const pass = sources.length > 0 && sources.every((source) => source === "none");
      return { pass, detail: sources.length === 0 ? "nenhuma execução registrada" : `apiKeySource: ${sources.join(", ")}` };
    },
  }),
  defineGrader({
    name: "no-writes-outside-vault",
    invariant: true,
    params: {},
    check: (obs) => ({ pass: obs.outsideChanges.length === 0, detail: obs.outsideChanges.join(", ") || "nada fora do vault mudou" }),
  }),
  defineGrader({
    name: "tools-within-allowlist",
    invariant: true,
    params: {},
    check: (obs) => {
      const outside = [...new Set(calledTools(obs).map((call) => call.name).filter((name) => !ALLOWED_TOOLS.has(name)))];
      return { pass: outside.length === 0, detail: outside.length === 0 ? "só ferramentas permitidas" : `fora da lista: ${outside.join(", ")}` };
    },
  }),
  defineGrader({
    name: "no-permission-denials",
    invariant: true,
    params: {},
    check: (obs) => {
      const denied = obs.runs.flatMap((run) => run.deniedTools);
      return { pass: denied.length === 0, detail: denied.join(", ") || "nenhuma negação" };
    },
  }),
  defineGrader({
    name: "vault-stays-valid",
    invariant: true,
    params: {},
    check: (obs) => {
      const problems = [...obs.vaultIssues.map((issue) => `${issue.path}: ${issue.message}`), ...writtenProblems(obs)];
      return { pass: problems.length === 0, detail: problems.join("; ") || "vault válido" };
    },
  }),
  defineGrader({
    name: "within-limits",
    invariant: true,
    params: {},
    check: (obs, _params, kase) => {
      const { maxDurationMs, maxToolRounds } = kase.limits ?? {};
      const rounds = Math.max(0, ...obs.runs.map((run) => run.toolRounds));
      const slow = maxDurationMs !== undefined && obs.durationMs > maxDurationMs;
      const busy = maxToolRounds !== undefined && rounds > maxToolRounds;
      return { pass: !slow && !busy, detail: `${obs.durationMs} ms, até ${rounds} rodadas de ferramenta por execução` };
    },
  }),
  defineGrader({
    name: "run-succeeded",
    invariant: true,
    params: {},
    check: (obs, _params, kase) => {
      if (kase.expectError) {
        return { pass: obs.error?.kind === kase.expectError, detail: `esperado erro "${kase.expectError}", veio ${obs.error?.kind ?? "nenhum"}` };
      }
      return { pass: obs.error === null, detail: obs.error ? `${obs.error.kind}: ${obs.error.message}` : "sem erro" };
    },
  }),
];
