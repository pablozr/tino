import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { DEFAULT_LIMITS } from "@tino/agent";
import { addDays, buildProgressFacts } from "@tino/core";
import { createSqliteIndex } from "@tino/index";
import { createFileVault } from "@tino/vault";
import { planBudget } from "../cli/budget.ts";
import { prepareWorkspace } from "../workspace/prepare-workspace.ts";
import { loadCases } from "./load-cases.ts";

const fixturesDir = join(import.meta.dirname, "..", "..", "fixtures", "vaults");

describe("casos de avaliação do repositório", () => {
  it("carrega os 63 casos com o orçamento previsto", async () => {
    const cases = await loadCases();
    expect(cases).toHaveLength(63);
    expect(cases.filter((kase) => kase.smoke)).toHaveLength(6);
    expect(cases.filter((kase) => kase.language === "en")).toHaveLength(7);
    expect(planBudget(cases, 3)).toMatchObject({ nominal: 282, maximum: 387 });
  });

  it("não corta a escrita de uma aula ou de um mapa antes do prazo do próprio autor", async () => {
    const { author, chat } = DEFAULT_LIMITS;
    for (const kase of await loadCases()) {
      const authorCalls = kase.mode === "map" ? 1 : (kase.budget?.authorCalls ?? 0);
      const needed = Math.min(authorCalls * (author.timeoutMs + author.repairTimeoutMs), chat.turnTimeoutMs);
      expect(kase.limits?.maxDurationMs ?? Infinity, kase.id).toBeGreaterThanOrEqual(needed);
    }
  });

  it("abre o vault de cada caso sem problemas de leitura", async () => {
    for (const kase of await loadCases()) {
      const workspace = await prepareWorkspace({ fixtureDir: join(fixturesDir, kase.vault), files: kase.files });
      try {
        const vault = createFileVault({ root: workspace.vaultDir });
        const { issues } = await vault.listCourses();
        expect(issues, kase.id).toEqual([]);
      } finally {
        await workspace.dispose();
      }
    }
  });

  it("a fixture stalled-learner dá 12 dias parados e 1 de 8 aulas em 2026-12-10", async () => {
    const today = "2026-12-10";
    const workspace = await prepareWorkspace({ fixtureDir: join(fixturesDir, "stalled-learner") });
    const vault = createFileVault({ root: workspace.vaultDir });
    const index = createSqliteIndex({ file: join(workspace.root, "index.sqlite"), vaultRoot: workspace.vaultDir, source: vault });
    try {
      const { courses } = await vault.listCourses();
      const history = await index.history({ since: addDays(today, -14) });
      const facts = buildProgressFacts({ today, plan: await vault.readPlan(), courses, progress: await vault.readProgress(), history, assessments: await vault.listAssessments(), stepAnswers: await vault.readStepAnswers() });
      expect(facts.daysSinceLastSession).toBe(12);
      expect(facts.currentCourse).toMatchObject({ done: 1, total: 8 });
    } finally {
      index.close();
      await workspace.dispose();
    }
  });
});
