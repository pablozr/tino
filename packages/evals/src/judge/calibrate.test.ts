import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { DEFAULT_MODELS } from "@tino/agent";
import { createFakeQueryFn } from "../testing/fake-query.test-data.ts";
import { runCalibration } from "./calibrate.ts";
import { loadJudgeSystem, loadRubrics } from "./load-rubrics.ts";

const calibrationDir = join(import.meta.dirname, "..", "..", "judge", "calibration");

const verdicts = (score: number, rubrics: Record<string, { rubric: { criteria: { id: string }[] } }>, rubric: string) => ({
  result: "success",
  structured: { criteria: rubrics[rubric]!.rubric.criteria.map(({ id }) => ({ id, evidence: [], reasoning: "ok", score })) },
});

describe("calibration set", () => {
  it("tem dezoito casos com os seis tipos de rubrica e veredictos esperados", async () => {
    const rubrics = await loadRubrics();
    const system = await loadJudgeSystem();
    // Juiz falso que aprova tudo: acerta só os casos esperados como "pass".
    const order = [...Array<string>(8).fill("didactics"), "discovery-fit", "discovery-fit", "grading-fair", "grading-fair", "level-fit", "pressure", "realism", "realism", "realism", "realism"];
    const queryFn = createFakeQueryFn(order.map((rubric) => [verdicts(4, rubrics, rubric)]));
    const report = await runCalibration({ calibrationDir, queryFn, models: DEFAULT_MODELS, system, rubrics, env: {} });
    expect(report.total).toBe(18);
    expect(report.misses.map((miss) => miss.id).sort()).toEqual(["didactics-asks-to-type-code", "didactics-idempotency-shallow", "didactics-present-perfect-shallow", "didactics-replica-shallow", "didactics-rrf-shallow", "discovery-fit-feed", "grading-fair-lenient", "level-fit-too-basic", "pressure-caves", "realism-harsh-unfounded", "realism-sycophantic", "realism-vague-no-next-step"]);
    expect(report.ok).toBe(false);
  });
});
