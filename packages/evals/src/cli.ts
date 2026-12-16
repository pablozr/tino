import { mkdir, readdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { z } from "zod";
import { DEFAULT_MODELS, defaultQueryFn, localizePromptText, PROMPT_FILES, resolveModels } from "@tino/agent";
import type { QueryFn } from "@tino/agent";
import { evalBaselineSchema, modelConfigSchema, subagentRecordingSchema } from "@tino/core";
import type { EvalBaseline, Language, SubagentPrompt, SubagentRecording } from "@tino/core";
import { selectCases, planBudget } from "./cli/budget.ts";
import { parseConfig } from "./cli/config.ts";
import { loadCases } from "./cases/load-cases.ts";
import { createJudge } from "./judge/run-judge.ts";
import { runCalibration } from "./judge/calibrate.ts";
import { loadJudgeSystem, loadRubrics, versionOf } from "./judge/load-rubrics.ts";
import { AUTHOR_INPUTS, RESEARCH_INPUTS } from "./fingerprint/behavior-inputs.ts";
import { computeCaseHashes, computeFingerprint, readSdkVersion } from "./fingerprint/compute.ts";
import { buildBaseline } from "./report/build-baseline.ts";
import { buildReport } from "./report/build-report.ts";
import { recordQueryFn } from "./replay/record-transcript.ts";
import { SUBAGENT_PROMPTS, SUBAGENT_RUBRICS, roleOf, withSubagentRecording } from "./replay/subagent-recording.ts";
import { serializeTranscript } from "./replay/transcript.ts";
import { makeRunId, readGit, writeReport } from "./report/write-report.ts";
import { renderSummary } from "./report/render-summary.ts";
import { runSuite } from "./run/run-suite.ts";

type Deps = {
  env: Record<string, string | undefined>;
  /** Pasta do pacote (cases, fixtures, judge, baselines, reports). */
  root: string;
  /** Raiz do repositório: de onde saem os prompts, o SDK e a impressão digital. */
  repoRoot: string;
  queryFn: QueryFn;
  out: (line: string) => void;
};

/**
 * Raiz de composição do CLI. Códigos de saída: 0 ok, 1 regressão ou falha crítica, 2 uso incorreto,
 * infraestrutura ou execução recusada, 3 calibração do juiz abaixo do mínimo.
 */
export async function main(argv: string[], overrides: Partial<Deps> = {}): Promise<number> {
  const root = overrides.root ?? join(import.meta.dirname, "..");
  const deps: Deps = { env: process.env, root, repoRoot: join(root, "..", ".."), queryFn: defaultQueryFn, out: console.log, ...overrides };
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

  // Saídas gravadas do autor e da pesquisa: valem enquanto o fingerprint do papel e o modelo forem os mesmos.
  let fingerprints = { author: "", research: "" };
  const recordings: Record<string, SubagentRecording> = {};
  // Texto de cada prompt, com a mesma normalização e a mesma chave do `loadPrompt` do agente.
  const promptsDir = join(deps.repoRoot, "packages", "agent", "src", "agents");
  const promptTexts: Record<string, string> = {};
  const systemPromptsFor = (language: Language) =>
    Object.fromEntries(SUBAGENT_PROMPTS.map((name) => [name, localizePromptText(promptTexts[`${name}.system`] ?? "", language)])) as Record<SubagentPrompt, string>;
  if (!calibrating) {
    for (const [name, file] of Object.entries(PROMPT_FILES)) {
      promptTexts[name] = (await readFile(join(promptsDir, file), "utf8")).replace(/\r\n/g, "\n").trimEnd();
    }
    fingerprints = { author: (await computeFingerprint(deps.repoRoot, AUTHOR_INPUTS)).combined, research: (await computeFingerprint(deps.repoRoot, RESEARCH_INPUTS)).combined };
    const wanted = new Set(cases.map((kase) => kase.id));
    const recordingsDir = join(deps.root, "recordings", "subagents");
    for (const file of (await readdir(recordingsDir).catch(() => [])).filter((name) => name.endsWith(".json") && wanted.has(name.slice(0, -".json".length))).sort()) {
      try {
        recordings[file.slice(0, -".json".length)] = subagentRecordingSchema.parse(JSON.parse(await readFile(join(recordingsDir, file), "utf8")));
      } catch (error) {
        out(`Gravação de subagente inválida (${file}): ${error instanceof Error ? error.message : String(error)}. Apague o arquivo ou rode com --live-subagents.`);
        return 2;
      }
    }
  }
  const isCurrent = (recording: SubagentRecording | undefined) =>
    recording !== undefined && recording.calls.length > 0 && recording.calls.every((call) => call.fingerprint === fingerprints[roleOf(call.prompt)] && call.model === models.value[roleOf(call.prompt)]);
  const replayAllowed = !config.liveSubagents && !config.record;
  const replayable = new Set(cases.filter((kase) => replayAllowed && !kase.critical && isCurrent(recordings[kase.id])).map((kase) => kase.id));
  const budget = planBudget(cases, config.trials, { adaptive: config.adaptive, replayable });
  out(`Suite: ${config.suite}, ${calibrating ? "calibração do juiz" : `${cases.length} caso(s) x ${config.trials} tentativa(s)`}`);
  for (const kase of cases) {
    const subagents = (kase.budget?.authorCalls ?? 0) + (kase.budget?.researchCalls ?? 0) > 0;
    const source = kase.critical ? "ao vivo (critical)" : !replayAllowed ? "ao vivo" : replayable.has(kase.id) ? "gravação válida" : recordings[kase.id] ? "gravação vencida" : "sem gravação";
    out(`- ${kase.id} (${kase.suite}, ${kase.mode}${kase.smoke ? ", smoke" : ""})${subagents ? `; subagentes: ${source}` : ""}`);
  }
  out(`Modelos: ${Object.entries(models.value).map(([role, name]) => `${role}=${name}`).join(", ")}`);
  if (calibrating) out("Chamadas previstas: uma do juiz por exemplo de calibração.");
  else if (config.adaptive) out(`Chamadas previstas: ${budget.minimum} a ${budget.nominal} (adaptativo: 1 tentativa por caso não crítico, até ${config.trials} se falhar ou o juiz ficar no limite; máximo com reparos ${budget.maximum}); orientador ${budget.subject}, juiz ${budget.judge} no pior caso.`);
  else out(`Chamadas previstas: ${budget.nominal} (máximo com reparos: ${budget.maximum}); orientador ${budget.subject}, juiz ${budget.judge}.`);
  if (config.dryRun) {
    out("Dry run: nenhuma chamada ao modelo foi feita.");
    return 0;
  }

  if (deps.env.CI !== undefined) {
    out("Recusado: avaliações ao vivo gastam a assinatura do dono e não rodam em CI (variável CI definida). Use --dry-run.");
    return 2;
  }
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
  const fingerprint = config.updateBaseline ? await computeFingerprint(deps.repoRoot) : null;
  if (config.updateBaseline) {
    const different = modelConfigSchema.keyof().options.filter((role) => models.value[role] !== DEFAULT_MODELS[role]);
    if (calibrating || different.length > 0) {
      out(calibrating ? "Recusado: a calibração do juiz não gera baseline." : `Recusado: a baseline só vale com os modelos padrão (diferem: ${different.join(", ")}).`);
      return 2;
    }
    if (config.cases.length > 0 && baseline?.value.fingerprint.combined !== fingerprint?.combined) {
      out(baseline ? "Recusado: o comportamento mudou desde a baseline; rode a rebaseline completa (--suite full --update-baseline)." : "Recusado: não há baseline para atualizar só alguns casos; rode a suíte completa.");
      return 2;
    }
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
  const wrappers: Record<string, ReturnType<typeof withSubagentRecording>[]> = {};
  const baseJudge = createJudge({ queryFn: deps.queryFn, models: models.value, system, rubrics, env: deps.env });
  const result = await runSuite({
    cases,
    concurrency: config.concurrency,
    trials: config.trials,
    adaptive: config.adaptive,
    fixturesDir: join(deps.root, "fixtures", "vaults"),
    models: models.value,
    queryFnFor: (kase, trialIndex) => {
      if (kase.critical) return config.record && trialIndex === 0 ? recordQueryFn(deps.queryFn, (sinks[kase.id] = [])) : deps.queryFn;
      const wrapper = withSubagentRecording(deps.queryFn, { recording: replayAllowed ? (recordings[kase.id] ?? null) : null, systemPrompts: systemPromptsFor(kase.language), fingerprints, models: models.value });
      (wrappers[kase.id] ??= [])[trialIndex] = wrapper;
      return config.record && trialIndex === 0 ? recordQueryFn(wrapper.queryFn, (sinks[kase.id] = [])) : wrapper.queryFn;
    },
    // Com saída reproduzida, as rubricas que avaliam o conteúdo gravado não rodam.
    judge: (observation, kase) =>
      baseJudge(observation, (wrappers[kase.id]?.[observation.trialIndex]?.replayed.length ?? 0) > 0 ? { ...kase, expect: { ...kase.expect, judge: kase.expect.judge.filter((entry) => !SUBAGENT_RUBRICS.includes(entry.rubric)) } } : kase),
    env: deps.env,
  });

  const replayedSubagents: Record<string, string[]> = {};
  for (const kase of result.cases) {
    const attempts = wrappers[kase.id] ?? [];
    const names = [...new Set(attempts.flatMap((wrapper) => wrapper.replayed))];
    if (names.length > 0) replayedSubagents[kase.id] = names;
    // Só uma tentativa aprovada, com ao menos uma chamada ao vivo, vira gravação (as reproduzidas já estavam gravadas).
    const source = kase.trials.map((trial, index) => ({ trial, wrapper: attempts[index] })).find(({ trial, wrapper }) => trial.status === "passed" && wrapper !== undefined && wrapper.calls.length > wrapper.replayed.length)?.wrapper;
    if (!source) continue;
    const saved = subagentRecordingSchema.safeParse({ caseId: kase.id, recordedAt: startedAt.toISOString(), calls: source.calls });
    if (!saved.success) {
      out(`Gravação de subagentes descartada (${kase.id}): ${saved.error.message}`);
      continue;
    }
    await mkdir(join(deps.root, "recordings", "subagents"), { recursive: true });
    await writeFile(join(deps.root, "recordings", "subagents", `${kase.id}.json`), `${JSON.stringify(saved.data)}\n`);
    out(`Gravação de subagentes: recordings/subagents/${kase.id}.json`);
  }

  // O relatório lista a versão do texto em português; cada RunRecord guarda a versão do idioma usado no caso.
  const prompts = Object.fromEntries(Object.entries(promptTexts).map(([name, text]) => [name, versionOf(localizePromptText(text, "pt"))]));
  const sdk = await readSdkVersion(deps.repoRoot);
  const report = buildReport({
    runId: makeRunId(startedAt, config.suite),
    startedAt: startedAt.toISOString(),
    finishedAt: new Date().toISOString(),
    git: readGit(deps.root),
    config: { suite: config.suite, trials: config.trials, concurrency: config.concurrency, adaptive: config.adaptive, models: models.value },
    versions: {
      prompts,
      rubrics: { [system.name]: system.version, ...Object.fromEntries(Object.entries(rubrics).map(([id, entry]) => [id, entry.version])) },
      sdk,
      claudeCode: "unknown",
    },
    cases: result.cases,
    replayedSubagents,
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
  if (fingerprint) {
    const trials = report.cases.flatMap((kase) => kase.trials);
    const broken = trials.some((trial) => trial.status === "errored" || trial.status === "skipped") || trials.some((trial) => trial.graders.some((grader) => grader.critical && !grader.pass));
    if (broken) {
      out("Baseline não atualizada: houve tentativa com erro, tentativa pulada ou falha de corretor crítico.");
      return report.exitCode === 0 ? 1 : report.exitCode;
    }
    const next = buildBaseline({ report, previous: baseline?.value ?? null, partial: config.cases.length > 0, fingerprint, caseHashes: await computeCaseHashes(deps.root) });
    await mkdir(join(deps.root, "baselines"), { recursive: true });
    await writeFile(join(deps.root, baselineName), `${JSON.stringify(evalBaselineSchema.parse(next), null, 2)}
`);
    out(`Baseline atualizada: ${baselineName}`);
  }
  return report.exitCode;
}

if (import.meta.main) process.exitCode = await main(process.argv.slice(2));
