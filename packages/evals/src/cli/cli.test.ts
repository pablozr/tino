import { copyFile, cp, mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { evalBaselineSchema } from "@tino/core";
import type { EvalCase } from "@tino/core";
import { main } from "../cli.ts";
import { computeFingerprint } from "../fingerprint/compute.ts";
import { createFakeQueryFn } from "../testing/fake-query.test-data.ts";
import { planBudget } from "./budget.ts";
import { parseConfig } from "./config.ts";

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

let root: string;
let lines: string[];
const out = (line: string) => lines.push(line);
const text = () => lines.join("\n");

beforeEach(async () => {
  root = await mkdtemp(join(tmpdir(), "tino-cli-"));
  lines = [];
  await mkdir(join(root, "cases"), { recursive: true });
  await mkdir(join(root, "fixtures", "vaults", "tiny"), { recursive: true });
  await writeFile(join(root, "cases", "a.case.yaml"), caseYaml("a", { smoke: true, authorCalls: 1, rubrics: 2 }));
  await writeFile(join(root, "cases", "b.case.yaml"), caseYaml("b", { smoke: true, rubrics: 1 }));
  await writeFile(join(root, "cases", "c.case.yaml"), caseYaml("c", { authorCalls: 2 }));
});

afterEach(() => rm(root, { recursive: true, force: true }));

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
});

describe("main", () => {
  it("dry run imprime o plano sem chamar o modelo, mesmo com CI, e nunca imprime o ambiente", async () => {
    const code = await main(["--suite", "full", "--dry-run"], { root, queryFn, out, env: { CI: "true", ANTHROPIC_API_KEY: "segredo-123", PATH: "x" } });
    expect(code).toBe(0);
    expect(text()).toContain("3 caso(s) x 3 tentativa(s)");
    expect(text()).toContain("Chamadas previstas: 9 a 27 (adaptativo:");
    expect(text()).toContain("máximo com reparos 36");
    expect(text()).not.toContain("segredo-123");
  });

  it("--fixed-trials mostra o número fixo de chamadas", async () => {
    expect(await main(["--suite", "full", "--dry-run", "--fixed-trials"], { root, queryFn, out, env: {} })).toBe(0);
    expect(text()).toContain("Chamadas previstas: 27 (máximo com reparos: 36)");
    expect(text()).not.toContain("adaptativo");
  });

  it("smoke considera só os casos marcados", async () => {
    expect(await main(["--dry-run"], { root, queryFn, out, env: {} })).toBe(0);
    expect(text()).toContain("2 caso(s) x 1 tentativa(s)");
    expect(text()).toContain("Chamadas previstas: 6 a 6 (adaptativo:");
    expect(text()).toContain("máximo com reparos 7");
  });

  it("recusa rodar ao vivo com CI definido", async () => {
    expect(await main(["--yes"], { root, queryFn, out, env: { CI: "true" } })).toBe(2);
    expect(text()).toContain("não rodam em CI");
  });

  it("exige --yes acima do limite de chamadas", async () => {
    expect(await main(["--suite", "full"], { root, queryFn, out, env: {} })).toBe(2);
    expect(text()).toContain("repita com --yes");
  });

  it("recusa caso inexistente e argumento inválido", async () => {
    expect(await main(["--case", "zzz", "--dry-run"], { root, queryFn, out, env: {} })).toBe(2);
    expect(text()).toContain("inexistente");
    expect(await main(["--trials", "0"], { root, queryFn, out, env: {} })).toBe(2);
  });

  it("calibração do juiz sai com 3 quando erra além do tolerado", async () => {
    const failing = createFakeQueryFn(Array.from({ length: 12 }, () => [{ result: "error_during_execution" }]));
    expect(await main(["--suite", "judge-calibration"], { queryFn: failing, out, env: {} })).toBe(3);
    expect(text()).toContain("Calibração: 0/12 corretos");
  });
});

describe("--update-baseline", () => {
  const repoRoot = join(import.meta.dirname, "..", "..", "..", "..");
  const live = () => createFakeQueryFn([[{ text: "Oi, tudo bem?" }, { result: "success" }]]);

  async function singleCaseRoot() {
    await rm(join(root, "cases"), { recursive: true });
    await mkdir(join(root, "cases"));
    await writeFile(join(root, "cases", "d.case.yaml"), caseYaml("d", { smoke: true }));
    await cp(join(repoRoot, "packages", "evals", "judge"), join(root, "judge"), { recursive: true });
  }

  it("recusa modelos fora do padrão e atualização parcial sem baseline antes de gastar", async () => {
    expect(await main(["--update-baseline", "--model-chat", "haiku"], { root, repoRoot, queryFn, out, env: {} })).toBe(2);
    expect(text()).toContain("modelos padrão");
    expect(await main(["--case", "a", "--update-baseline"], { root, repoRoot, queryFn, out, env: {} })).toBe(2);
    expect(text()).toContain("não há baseline");
  });

  it("grava a baseline da suíte com impressão digital e hash do caso", async () => {
    await singleCaseRoot();
    expect(await main(["--update-baseline"], { root, repoRoot, queryFn: live(), out, env: {} })).toBe(0);
    const baseline = evalBaselineSchema.parse(JSON.parse(await readFile(join(root, "baselines", "smoke.json"), "utf8")));
    expect(baseline).toMatchObject({ suite: "smoke", trials: 1, cases: { d: { passRate: 1, trials: 1 } } });
    expect(baseline.fingerprint).toEqual(await computeFingerprint(repoRoot));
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
