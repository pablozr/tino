import { mkdir, readdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { z } from "zod";
import { createClaudeTutor, defaultQueryFn, resolveModels } from "@tino/agent";
import { evalBaselineSchema } from "@tino/core";
import type { EvalBaseline } from "@tino/core";
import { selectCases, planBudget } from "./cli/budget.ts";
import { parseConfig } from "./cli/config.ts";
import { loadCases } from "./cases/load-cases.ts";
import { createJudge } from "./judge/run-judge.ts";
import { runCalibration } from "./judge/calibrate.ts";
import { loadJudgeSystem, loadRubrics, versionOf } from "./judge/load-rubrics.ts";
import { buildReport } from "./report/build-report.ts";
import { recordQueryFn } from "./replay/record-transcript.ts";
import { serializeTranscript } from "./replay/transcript.ts";
import { makeRunId, readGit, writeReport } from "./report/write-report.ts";
import { renderSummary } from "./report/render-summary.ts";
import { runSuite } from "./run/run-suite.ts";

type QueryFn = NonNullable<Parameters<typeof createClaudeTutor>[0]["queryFn"]>;

const agentPackageSchema = z.object({ dependencies: z.object({ "@anthropic-ai/claude-agent-sdk": z.string() }) });

type Deps = {
  env: Record<string, string | undefined>;
  /** Pasta do pacote (cases, fixtures, judge, baselines, reports). */
  root: string;
  queryFn: QueryFn;
  out: (line: string) => void;
};

/**
 * Raiz de composição do CLI. Códigos de saída: 0 ok, 1 regressão ou falha crítica, 2 uso incorreto,
 * infraestrutura ou execução recusada, 3 calibração do juiz abaixo do mínimo.
 */
export async function main(argv: string[], overrides: Partial<Deps> = {}): Promise<number> {
  const deps: Deps = { env: process.env, root: join(import.meta.dirname, ".."), queryFn: defaultQueryFn, out: console.log, ...overrides };
  const { out } = deps;
  const parsed = parseConfig(argv);
  if (!parsed.ok) {
    out(`Argumento inválido: ${parsed.error.message}`);
    return 2;
  }
  const config = parsed.value;
  const models = resolveModels({ env: deps.env, overrides: config.overrides });
  if (!models.ok) {
    out(`Modelo inválido: ${models.error.message}`);
    return 2;
  }

  let cases;
  try {
    cases = config.suite === "judge-calibration" ? [] : selectCases(await loadCases({ casesDir: join(deps.root, "cases"), fixturesDir: join(deps.root, "fixtures", "vaults") }), config);
  } catch (error) {
    out(error instanceof Error ? error.message : String(error));
    return 2;
  }
  const calibrating = config.suite === "judge-calibration";
  const budget = planBudget(cases, config.trials);
  out(`Suite: ${config.suite}, ${calibrating ? "calibração do juiz" : `${cases.length} caso(s) x ${config.trials} tentativa(s)`}`);
  for (const kase of cases) out(`- ${kase.id} (${kase.suite}, ${kase.mode}${kase.smoke ? ", smoke" : ""})`);
  out(`Modelos: ${Object.entries(models.value).map(([role, name]) => `${role}=${name}`).join(", ")}`);
  out(calibrating ? "Chamadas previstas: uma do juiz por exemplo de calibração." : `Chamadas previstas: ${budget.nominal} (máximo com reparos: ${budget.maximum}); orientador ${budget.subject}, juiz ${budget.judge}.`);
  if (config.dryRun) {
    out("Dry run: nenhuma chamada ao modelo foi feita.");
    return 0;
  }

  if (deps.env.CI !== undefined) {
    out("Recusado: avaliações ao vivo gastam a assinatura do dono e não rodam em CI (variável CI definida). Use --dry-run.");
    return 2;
  }
  if (config.updateBaseline) {
    out("Recusado: --update-baseline ainda não está disponível.");
    return 2;
  }
  if (!calibrating && budget.nominal > config.maxCalls && !config.yes) {
    out(`Recusado: ${budget.nominal} chamadas passam do limite de ${config.maxCalls}. Confira o plano e repita com --yes.`);
    return 2;
  }

  const judgeDir = join(deps.root, "judge");
  const [system, rubrics] = await Promise.all([loadJudgeSystem(judgeDir), loadRubrics(judgeDir)]);
  if (calibrating) {
    const result = await runCalibration({ calibrationDir: join(judgeDir, "calibration"), queryFn: deps.queryFn, models: models.value, system, rubrics, env: deps.env });
    out(`Calibração: ${result.correct}/${result.total} corretos${result.misses.map((miss) => `\n- ${miss.id}: esperado ${miss.expected}, veio ${miss.got}`).join("")}`);
    return result.ok ? 0 : 3;
  }

  const startedAt = new Date();
  const sinks: Record<string, Parameters<typeof recordQueryFn>[1]> = {};
  const result = await runSuite({
    cases,
    concurrency: config.concurrency,
    trials: config.trials,
    fixturesDir: join(deps.root, "fixtures", "vaults"),
    models: models.value,
    queryFnFor: (kase, trialIndex) => (config.record && trialIndex === 0 ? recordQueryFn(deps.queryFn, (sinks[kase.id] = [])) : deps.queryFn),
    judge: createJudge({ queryFn: deps.queryFn, models: models.value, system, rubrics, env: deps.env }),
    env: deps.env,
  });

  const baselineName = config.baseline ?? join("baselines", `${config.cases.length > 0 ? "full" : config.suite}.json`);
  let baseline: { path: string; value: EvalBaseline } | null = null;
  try {
    baseline = { path: baselineName, value: evalBaselineSchema.parse(JSON.parse(await readFile(join(deps.root, baselineName), "utf8"))) };
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "ENOENT") {
      out(`Baseline inválida (${baselineName}): ${error instanceof Error ? error.message : String(error)}`);
      return 2;
    }
  }

  const promptsDir = join(deps.root, "..", "agent", "src", "prompts");
  const prompts: Record<string, string> = {};
  for (const file of (await readdir(promptsDir)).filter((name) => name.endsWith(".md")).sort()) prompts[file] = versionOf(await readFile(join(promptsDir, file), "utf8"));
  const agentPackage = agentPackageSchema.parse(JSON.parse(await readFile(join(deps.root, "..", "agent", "package.json"), "utf8")));
  const report = buildReport({
    runId: makeRunId(startedAt, config.suite),
    startedAt: startedAt.toISOString(),
    finishedAt: new Date().toISOString(),
    git: readGit(deps.root),
    config: { suite: config.suite, trials: config.trials, concurrency: config.concurrency, models: models.value },
    versions: {
      prompts,
      rubrics: { [system.name]: system.version, ...Object.fromEntries(Object.entries(rubrics).map(([id, entry]) => [id, entry.version])) },
      sdk: agentPackage.dependencies["@anthropic-ai/claude-agent-sdk"],
      claudeCode: "unknown",
    },
    cases: result.cases,
    baseline,
    tolerance: config.tolerance,
  });
  const transcriptsDir = join(deps.root, "fixtures", "transcripts");
  for (const [caseId, lines] of Object.entries(sinks)) {
    const init = lines.find((line) => line.kind === "sdk" && line.message["subtype"] === "init");
    const claudeCodeVersion = z.string().catch("unknown").parse(init?.kind === "sdk" ? init.message["claude_code_version"] : undefined);
    await mkdir(transcriptsDir, { recursive: true });
    await writeFile(join(transcriptsDir, `${caseId}.jsonl`), serializeTranscript([{ kind: "header", caseId, recordedAt: startedAt.toISOString(), sdkVersion: report.versions.sdk, claudeCodeVersion, models: models.value, promptVersions: prompts }, ...lines]));
    out(`Transcrição gravada: fixtures/transcripts/${caseId}.jsonl`);
  }
  const dir = await writeReport(join(deps.root, "reports"), report);
  out(renderSummary(report));
  out(`Relatório em ${dir}`);
  return report.exitCode;
}

if (import.meta.main) process.exitCode = await main(process.argv.slice(2));
