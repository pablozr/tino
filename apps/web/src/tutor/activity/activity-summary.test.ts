import { describe, expect, it } from "vitest";
import { activitySummary, stepDuration } from "./activity-summary.ts";

describe("activitySummary", () => {
  it("conta arquivos lidos e as demais ações, no singular e no plural", () => {
    expect(activitySummary({ ms: 4200, steps: [{ kind: "read" }, { kind: "read" }, { kind: "search" }] }, "pt")).toBe("Pensou por 4 s · leu 2 arquivos · 1 ação");
    expect(activitySummary({ ms: 2000, steps: [{ kind: "read" }, { kind: "write" }, { kind: "web" }] }, "pt")).toBe("Pensou por 2 s · leu 1 arquivo · 2 ações");
  });

  it("omite os zeros", () => {
    expect(activitySummary({ ms: 3000, steps: [] }, "pt")).toBe("Pensou por 3 s");
    expect(activitySummary({ ms: 3000, steps: [{ kind: "write" }] }, "pt")).toBe("Pensou por 3 s · 1 ação");
  });

  it("abaixo de um segundo diz menos de 1 s", () => {
    expect(activitySummary({ ms: 400, steps: [] }, "pt")).toBe("Pensou por menos de 1 s");
  });
});

describe("stepDuration", () => {
  it("usa vírgula decimal", () => {
    expect(stepDuration(1234, "pt")).toBe("1,2 s");
    expect(stepDuration(80, "pt")).toBe("0,1 s");
  });

  it("em inglês usa ponto decimal", () => {
    expect(stepDuration(1234, "en")).toBe("1.2 s");
    expect(stepDuration(80, "en")).toBe("0.1 s");
  });
});

describe("activitySummary em inglês", () => {
  it("conta arquivos lidos e ações no singular e no plural", () => {
    expect(activitySummary({ ms: 4200, steps: [{ kind: "read" }, { kind: "read" }, { kind: "search" }] }, "en")).toBe(
      "Thought for 4 s · read 2 files · 1 action",
    );
    expect(activitySummary({ ms: 2000, steps: [{ kind: "read" }, { kind: "write" }, { kind: "web" }] }, "en")).toBe(
      "Thought for 2 s · read 1 file · 2 actions",
    );
    expect(activitySummary({ ms: 400, steps: [] }, "en")).toBe("Thought for less than 1 s");
  });
});
