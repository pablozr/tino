import { describe, expect, it } from "vitest";
import { DEFAULT_MODELS } from "../../config/models.config.ts";
import { buildStructuredOptions, buildToolOptions } from "./agent-options.ts";

const base = { model: DEFAULT_MODELS.chat, env: {}, cwd: ".", toolServer: { type: "sdk", name: "tino" } as never, toolNames: ["read_study_state", "write_plan"], maxTurns: 5 };

describe("buildToolOptions", () => {
  it("com web libera só WebSearch e WebFetch além das ferramentas tino, e nega o resto", () => {
    const options = buildToolOptions({ ...base, web: true });
    expect(options.tools).toEqual(["WebSearch", "WebFetch"]);
    expect(options.allowedTools).toEqual(["mcp__tino__read_study_state", "mcp__tino__write_plan", "WebSearch", "WebFetch"]);
    expect(options.permissionMode).toBe("dontAsk");
    expect(options.effort).toBeUndefined();
  });

  it("sem web não há nenhuma ferramenta nativa", () => {
    const options = buildToolOptions({ ...base, web: false });
    expect(options.tools).toEqual([]);
    expect(options.allowedTools).toEqual(["mcp__tino__read_study_state", "mcp__tino__write_plan"]);
    expect(options.permissionMode).toBe("dontAsk");
  });
});

describe("buildStructuredOptions", () => {
  const structured = { model: DEFAULT_MODELS.research, env: {}, cwd: ".", jsonSchema: {}, maxTurns: 5, maxBudgetUsd: 1 };

  it("com web libera só WebSearch e WebFetch", () => {
    const options = buildStructuredOptions({ ...structured, web: true });
    expect(options.tools).toEqual(["WebSearch", "WebFetch"]);
    expect(options.allowedTools).toEqual(["WebSearch", "WebFetch"]);
    expect(options.permissionMode).toBe("dontAsk");
    expect(options.persistSession).toBe(false);
  });

  it("sem web não há ferramenta nenhuma", () => {
    const options = buildStructuredOptions({ ...structured, web: false });
    expect(options.tools).toEqual([]);
    expect(options.allowedTools).toBeUndefined();
  });
});
