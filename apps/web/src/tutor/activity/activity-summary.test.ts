import { describe, expect, it } from "vitest";
import { activitySummary, stepDuration } from "./activity-summary.ts";

describe("activitySummary", () => {
  it("conta arquivos lidos e as demais ações, no singular e no plural", () => {
    expect(activitySummary({ ms: 4200, steps: [{ kind: "read" }, { kind: "read" }, { kind: "search" }] })).toBe("Pensou por 4 s · leu 2 arquivos · 1 ação");
    expect(activitySummary({ ms: 2000, steps: [{ kind: "read" }, { kind: "write" }, { kind: "web" }] })).toBe("Pensou por 2 s · leu 1 arquivo · 2 ações");
  });

  it("omite os zeros", () => {
    expect(activitySummary({ ms: 3000, steps: [] })).toBe("Pensou por 3 s");
    expect(activitySummary({ ms: 3000, steps: [{ kind: "write" }] })).toBe("Pensou por 3 s · 1 ação");
  });

  it("abaixo de um segundo diz menos de 1 s", () => {
    expect(activitySummary({ ms: 400, steps: [] })).toBe("Pensou por menos de 1 s");
  });
});

describe("stepDuration", () => {
  it("usa vírgula decimal", () => {
    expect(stepDuration(1234)).toBe("1,2 s");
    expect(stepDuration(80)).toBe("0,1 s");
  });
});
