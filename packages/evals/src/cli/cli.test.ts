import { copyFile, cp, mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { evalBaselineSchema } from "@tino/core";
import type { EvalCase } from "@tino/core";
import { main } from "../cli.ts";
import { DEFAULT_MODELS, PROMPT_FILES } from "@tino/agent";
import { AUTHOR_INPUTS, BEHAVIOR_INPUTS } from "../fingerprint/behavior-inputs.ts";
import { computeFingerprint } from "../fingerprint/compute.ts";
import { sampleLesson } from "../testing/eval.test-data.ts";
import { createFakeQueryFn } from "../testing/fake-query.test-data.ts";
import { planBudget } from "./budget.ts";
import { parseConfig } from "./config.ts";

// Case directories are outside Git. The report tests exercise the real Git lookup.
vi.mock(import("../report/write-report.ts"), async (importOriginal) => ({
  ...await importOriginal(),
  readGit: () => ({ commit: "unknown", dirty: true }),
}));

function caseYaml(id: string, extra: { smoke?: boolean; authorCalls?: number; rubrics?: number } = {}): string {
  const rubrics = ["realism", "pressure", "didactics", "level-fit"].slice(0, extra.rubrics ?? 0);
  return [
    `id: ${id}`,
    "suite: honesty",
    "description: Caso de teste.",
    `smoke: ${extra.smoke ?? false}`,
    "mode: chat",
    "today: 2026-12-10",
    "vault: tiny",
    'turns: ["Oi"]',
    ...(extra.authorCalls ? [`budget: { authorCalls: ${extra.authorCalls} }`] : []),
    "expect:",
    "  code:",
    "    - grader: no-writes-outside-vault",
    `  judge: [${rubrics.map((rubric) => `{ rubric: ${rubric}, minScore: 3 }`).join(", ")}]`,
    "",
  ].join("\n");
}

const sourceRepo = join(import.meta.dirname, "..", "..", "..", "..");
let repoRoot: string;
let root: string;
let lines: string[];
const out = (line: string) => lines.push(line);
const text = () => lines.join("\n");

beforeAll(async () => {
  repoRoot = await mkdtemp(join(tmpdir(), "tino-cli-repo-"));
  // Keep the real replay prompts and SDK version in a minimal repository for hashing.
  const dirs = [...new Set(BEHAVIOR_INPUTS.map(({ dir }) => dir))];
  await Promise.all(dirs.map((dir) => mkdir(join(repoRoot, dir), { recursive: true })));
  const files = ["packages/agent/package.json", ...Object.values(PROMPT_FILES).map((file) => `packages/agent/src/agents/${file}`)];
  await Promise.all(files.map((file) => copyFile(join(sourceRepo, file), join(repoRoot, file))));
});

afterAll(async () => {
  if (repoRoot !== undefined) await rm(repoRoot, { recursive: true, force: true });
});

async function prepareCases() {
  root = await mkdtemp(join(tmpdir(), "tino-cli-"));
  lines = [];
  await mkdir(join(root, "cases"), { recursive: true });
  await mkdir(join(root, "fixtures", "vaults", "tiny"), { recursive: true });
  await writeFile(join(root, "cases", "a.case.yaml"), caseYaml("a", { smoke: true, authorCalls: 1, rubrics: 2 }));
  await writeFile(join(root, "cases", "b.case.yaml"), caseYaml("b", { smoke: true, rubrics: 1 }));
  await writeFile(join(root, "cases", "c.case.yaml"), caseYaml("c", { authorCalls: 2 }));
}

function removeCases() {
  return rm(root, { recursive: true, force: true });
}

const queryFn = createFakeQueryFn([]);

describe("parseConfig", () => {
  it("usa smoke com 1 tentativa por padrão e 3 nas demais suítes", () => {
    expect(parseConfig([])).toMatchObject({ ok: true, value: { suite: "smoke", trials: 1, concurrency: 1, tolerance: 0.34, yes: false } });
    expect(parseConfig(["--suite", "full"])).toMatchObject({ ok: true, value: { trials: 3, adaptive: true } });
    expect(parseConfig(["--fixed-trials"])).toMatchObject({ ok: true, value: { adaptive: false } });
    expect(parseConfig(["--case", "x", "--case", "y"])).toMatchObject({ ok: true, value: { suite: "full", cases: ["x", "y"] } });
  });

  it("valida os argumentos com zod", () => {
    expect(parseConfig(["--suite", "nada"]).ok).toBe(false);
    expect(parseConfig(["--concurrency", "3"]).ok).toBe(false);
    expect(parseConfig(["--model-chat", "gpt-5"]).ok).toBe(false);
    expect(parseConfig(["--nao-existe"]).ok).toBe(false);
    expect(parseConfig(["--model-judge", "sonnet"])).toMatchObject({ ok: true, value: { overrides: { judge: "sonnet" } } });
    expect(parseConfig(["--model-grader", "haiku"])).toMatchObject({ ok: true, value: { overrides: { grader: "haiku" } } });
    expect(parseConfig(["--model-grader", "gpt-5"]).ok).toBe(false);
  });
});

describe("planBudget", () => {
  it("conta orientador e juiz por tentativa, com reparos no máximo", () => {
    const kase = (authorCalls: number, rubrics: number) => ({ budget: { authorCalls }, expect: { code: [], judge: Array.from({ length: rubrics }, () => ({ rubric: "realism", minScore: 3 })) } }) as unknown as EvalCase;
    expect(planBudget([kase(0, 0), kase(2, 1)], 3)).toEqual({ minimum: 15, subject: 12, judge: 3, nominal: 15, maximum: 21 });
  });

  it("com adaptativo conta uma tentativa por caso não crítico no mínimo", () => {
    const kase = (authorCalls: number, rubrics: number, critical = false) => ({ critical, budget: { authorCalls }, expect: { code: [], judge: Array.from({ length: rubrics }, () => ({ rubric: "realism", minScore: 3 })) } }) as unknown as EvalCase;
    expect(planBudget([kase(0, 0), kase(2, 1), kase(0, 1, true)], 3, { adaptive: true })).toEqual({ minimum: 1 + 4 + 6, subject: 15, judge: 6, nominal: 21, maximum: 27 });
  });

  it("conta o corretor do modo grade como uma chamada, com um reparo no máximo", () => {
    const grade = { mode: "grade", expect: { code: [], judge: [{ rubric: "grading-fair", minScore: 3 }] } } as unknown as EvalCase;
    expect(planBudget([grade], 3)).toEqual({ minimum: 6, subject: 3, judge: 3, nominal: 6, maximum: 9 });
  });

  it("conta a montagem do mapa como uma chamada, com um reparo no máximo", () => {
    const map = { mode: "map", expect: { code: [], judge: [] } } as unknown as EvalCase;
    expect(planBudget([map], 3)).toEqual({ minimum: 3, subject: 3, judge: 0, nominal: 3, maximum: 6 });
  });
});

describe("main", () => {
  beforeEach(prepareCases);
  afterEach(removeCases);

  it("dry run imprime o plano sem chamar o modelo, mesmo com CI, e nunca imprime o ambiente", async () => {
    const code = await main(["--suite", "full", "--dry-run"], { root, repoRoot, queryFn, out, env: { CI: "true", ANTHROPIC_API_KEY: "segredo-123", PATH: "x" } });
    expect(code).toBe(0);
    expect(text()).toContain("3 caso(s) x 3 tentativa(s)");
    expect(text()).toContain("Chamadas previstas: 9 a 27 (adaptativo:");
    expect(text()).toContain("máximo com reparos 36");
    expect(text()).not.toContain("segredo-123");
  });

  it("--fixed-trials mostra o número fixo de chamadas", async () => {
    expect(await main(["--suite", "full", "--dry-run", "--fixed-trials"], { root, repoRoot, queryFn, out, env: {} })).toBe(0);
    expect(text()).toContain("Chamadas previstas: 27 (máximo com reparos: 36)");
    expect(text()).not.toContain("adaptativo");
  });

  it("smoke considera só os casos marcados", async () => {
    expect(await main(["--dry-run"], { root, repoRoot, queryFn, out, env: {} })).toBe(0);
    expect(text()).toContain("2 caso(s) x 1 tentativa(s)");
    expect(text()).toContain("Chamadas previstas: 6 a 6 (adaptativo:");
    expect(text()).toContain("máximo com reparos 7");
  });

  it("recusa rodar ao vivo com CI definido", async () => {
    expect(await main(["--yes"], { root, repoRoot, queryFn, out, env: { CI: "true" } })).toBe(2);
    expect(text()).toContain("não rodam em CI");
  });

  it("exige --yes acima do limite de chamadas", async () => {
    expect(await main(["--suite", "full"], { root, repoRoot, queryFn, out, env: {} })).toBe(2);
    expect(text()).toContain("repita com --yes");
  });

  it("recusa caso inexistente e argumento inválido", async () => {
    expect(await main(["--case", "zzz", "--dry-run"], { root, repoRoot, queryFn, out, env: {} })).toBe(2);
    expect(text()).toContain("inexistente");
    expect(await main(["--trials", "0"], { root, repoRoot, queryFn, out, env: {} })).toBe(2);
  });

  it("calibração do juiz sai com 3 quando erra além do tolerado", async () => {
    const failing = createFakeQueryFn(Array.from({ length: 12 }, () => [{ result: "error_during_execution" }]));
    expect(await main(["--suite", "judge-calibration"], { queryFn: failing, out, env: {} })).toBe(3);
    expect(text()).toContain("Calibração: 0/12 corretos");
  });
});

describe("--update-baseline", () => {
  beforeEach(prepareCases);
  afterEach(removeCases);

  const live = () => createFakeQueryFn([[{ text: "Oi, tudo bem?" }, { result: "success" }]]);

  async function singleCaseRoot() {
    await rm(join(root, "cases"), { recursive: true });
    await mkdir(join(root, "cases"));
    await writeFile(join(root, "cases", "d.case.yaml"), caseYaml("d", { smoke: true }));
    await cp(join(sourceRepo, "packages", "evals", "judge"), join(root, "judge"), { recursive: true });
  }

  it("recusa modelos fora do padrão e atualização parcial sem baseline antes de gastar", async () => {
    expect(await main(["--update-baseline", "--model-chat", "haiku"], { root, repoRoot, queryFn, out, env: {} })).toBe(2);
    expect(text()).toContain("modelos padrão");
    expect(await main(["--case", "a", "--update-baseline"], { root, repoRoot, queryFn, out, env: {} })).toBe(2);
    expect(text()).toContain("não há baseline");
  });

  it("grava a baseline da suíte com impressão digital e hash do caso", async () => {
    await singleCaseRoot();
    expect(await main(["--update-baseline"], { root, repoRoot: sourceRepo, queryFn: live(), out, env: {} })).toBe(0);
    const baseline = evalBaselineSchema.parse(JSON.parse(await readFile(join(root, "baselines", "smoke.json"), "utf8")));
    expect(baseline).toMatchObject({ suite: "smoke", trials: 1, cases: { d: { passRate: 1, trials: 1 } } });
    expect(baseline.fingerprint).toEqual(await computeFingerprint(sourceRepo));
    expect(baseline.cases["d"]?.caseHash).toMatch(/^[0-9a-f]{16}$/);
  });

  it("atualiza só os casos pedidos quando o comportamento é o mesmo e recusa quando mudou", async () => {
    await singleCaseRoot();
    await main(["--update-baseline"], { root, repoRoot, queryFn: live(), out, env: {} });
    await copyFile(join(root, "baselines", "smoke.json"), join(root, "baselines", "full.json"));
    expect(await main(["--case", "d", "--update-baseline"], { root, repoRoot, queryFn: live(), out, env: {} })).toBe(0);
    expect(JSON.parse(await readFile(join(root, "baselines", "full.json"), "utf8"))).toMatchObject({ suite: "full", cases: { d: { passRate: 1 } } });

    const stale = JSON.parse(await readFile(join(root, "baselines", "full.json"), "utf8"));
    stale.fingerprint.combined = "0000000000000000";
    await writeFile(join(root, "baselines", "full.json"), JSON.stringify(stale));
    lines = [];
    expect(await main(["--case", "d", "--update-baseline"], { root, repoRoot, queryFn: live(), out, env: {} })).toBe(2);
    expect(text()).toContain("rebaseline completa");
  });
});

describe("saídas gravadas do autor", () => {
  beforeEach(prepareCases);
  afterEach(removeCases);

  const recording = (fingerprint: string) => ({
    caseId: "c",
    recordedAt: "2026-12-10T09:00:00.000Z",
    calls: [{ prompt: "author-lesson", fingerprint, model: DEFAULT_MODELS.author, messages: [{ type: "result", subtype: "success", is_error: false, num_turns: 1, total_cost_usd: 0.5, modelUsage: {}, permission_denials: [], structured_output: {} }] }],
  });
  const writeRecording = async (content: string) => {
    await mkdir(join(root, "recordings", "subagents"), { recursive: true });
    await writeFile(join(root, "recordings", "subagents", "c.json"), content);
  };

  it("gravação válida baixa a previsão e gravação vencida não", async () => {
    await main(["--suite", "full", "--dry-run"], { root, repoRoot, queryFn, out, env: {} });
    expect(text()).toContain("- c (honesty, chat); subagentes: sem gravação");
    expect(text()).toContain("Chamadas previstas: 9 a 27");

    lines = [];
    await writeRecording(JSON.stringify(recording((await computeFingerprint(repoRoot, AUTHOR_INPUTS)).combined)));
    await main(["--suite", "full", "--dry-run"], { root, repoRoot, queryFn, out, env: {} });
    expect(text()).toContain("subagentes: gravação válida");
    expect(text()).toContain("Chamadas previstas: 7 a 21");

    lines = [];
    await main(["--suite", "full", "--dry-run", "--live-subagents"], { root, repoRoot, queryFn, out, env: {} });
    expect(text()).toContain("subagentes: ao vivo");

    lines = [];
    await writeRecording(JSON.stringify(recording("0000000000000000")));
    await main(["--suite", "full", "--dry-run"], { root, repoRoot, queryFn, out, env: {} });
    expect(text()).toContain("subagentes: gravação vencida");
  });

  it("gravação inválida sai com 2 e aponta o arquivo", async () => {
    await writeRecording("{ isso não é json");
    expect(await main(["--suite", "full", "--dry-run"], { root, repoRoot, queryFn, out, env: {} })).toBe(2);
    expect(text()).toContain("Gravação de subagente inválida (c.json)");
    expect(text()).toContain("--live-subagents");
  });

  it("a primeira rodada grava a aula e a segunda a reproduz sem roteiro de autor", async () => {
    const source = await readFile(join(sourceRepo, "packages", "evals", "cases", "authoring", "authoring-write-planned-lesson.case.yaml"), "utf8");
    await rm(join(root, "cases"), { recursive: true });
    await mkdir(join(root, "cases"));
    await writeFile(join(root, "cases", "authoring-write-planned-lesson.case.yaml"), source.replace(/judge:[^]*$/, "judge: []\n"));
    await cp(join(sourceRepo, "packages", "evals", "fixtures", "vaults", "stalled-learner"), join(root, "fixtures", "vaults", "stalled-learner"), { recursive: true });
    await cp(join(sourceRepo, "packages", "evals", "judge"), join(root, "judge"), { recursive: true });

    const { id: _id, ...base } = sampleLesson({ id: "03-filas" });
    const exercise = { ...base.exercise, rubric: { ...base.exercise.rubric, explanation: "A fila entrega pelo menos uma vez, então o consumidor precisa reconhecer a repetição." } };
    const cards = [
      { id: "idempotencia", kind: "selecao", prompt: "Qual chave torna um consumidor idempotente?", options: ["Timestamp", "Id da mensagem"], rubric: { expectedOption: 2, criteria: ["Cita o id da mensagem"] } },
      { id: "entrega", kind: "texto", prompt: "O que a fila garante sobre a entrega?", rubric: { criteria: ["Cita pelo menos uma entrega"] } },
      { id: "efeito", kind: "texto", prompt: "Por que reprocessar não pode cobrar duas vezes?", rubric: { criteria: ["Cita efeito colateral repetido"] } },
    ];
    const orientador = [{ tool: "author_lesson", input: { courseId: "sistemas-distribuidos", lessonId: "03-filas", brief: "filas e idempotência" } }, { text: "Escrevi a aula 03." }];

    expect(await main(["--case", "authoring-write-planned-lesson", "--trials", "1"], { root, repoRoot, queryFn: createFakeQueryFn([orientador, [{ result: "success", structured: { ...base, exercise, cards } }]]), out, env: {} })).toBe(0);
    expect(text()).toContain("Gravação de subagentes: recordings/subagents/authoring-write-planned-lesson.json");

    lines = [];
    expect(await main(["--case", "authoring-write-planned-lesson", "--trials", "1"], { root, repoRoot, queryFn: createFakeQueryFn([orientador]), out, env: {} })).toBe(0);
    expect(text()).not.toContain("Gravação de subagentes:");
  });
});
