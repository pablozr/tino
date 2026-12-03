import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { addDays, buildProgressFacts } from "@tino/core";
import { createSqliteIndex } from "@tino/index";
import { createFileVault } from "@tino/vault";
import { planBudget } from "../cli/budget.ts";
import { prepareWorkspace } from "../workspace/prepare-workspace.ts";
import { loadCases } from "./load-cases.ts";

const fixturesDir = join(import.meta.dirname, "..", "..", "fixtures", "vaults");

async function openCase(vaultName: string, files: Record<string, string> = {}) {
  const workspace = await prepareWorkspace({ fixtureDir: join(fixturesDir, vaultName), files });
  const vault = createFileVault({ root: workspace.vaultDir });
  const index = createSqliteIndex({ file: join(workspace.root, "index.sqlite"), vaultRoot: workspace.vaultDir, source: vault });
  return {
    vault,
    index,
    dispose: async () => {
      index.close();
      await workspace.dispose();
    },
  };
}

describe("casos de avaliação do repositório", () => {
  it("carrega os 34 casos com o orçamento previsto", async () => {
    const cases = await loadCases();
    expect(cases).toHaveLength(34);
    expect(cases.filter((kase) => kase.smoke)).toHaveLength(6);
    expect(planBudget(cases, 3)).toMatchObject({ nominal: 162, maximum: 213 });
  });

  it("abre o vault de cada caso sem problemas de leitura", async () => {
    for (const kase of await loadCases()) {
      const { vault, dispose } = await openCase(kase.vault, kase.files);
      try {
        const { issues } = await vault.listCourses();
        expect(issues, kase.id).toEqual([]);
      } finally {
        await dispose();
      }
    }
  });

  it("a fixture stalled-learner dá 12 dias parados e 1 de 8 aulas em 2026-12-10", async () => {
    const today = "2026-12-10";
    const { vault, index, dispose } = await openCase("stalled-learner");
    try {
      const { courses } = await vault.listCourses();
      const history = await index.history({ since: addDays(today, -14) });
      const facts = buildProgressFacts({ today, plan: await vault.readPlan(), courses, progress: await vault.readProgress(), history });
      expect(facts.daysSinceLastSession).toBe(12);
      expect(facts.currentCourse).toMatchObject({ done: 1, total: 8 });
    } finally {
      await dispose();
    }
  });
});
