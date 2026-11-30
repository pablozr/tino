import { describe, expect, it } from "vitest";
import { DEFAULT_MODELS } from "./models.config.ts";
import { buildToolOptions } from "./agent-options.ts";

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
