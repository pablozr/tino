import type { HookInput } from "@anthropic-ai/claude-agent-sdk";
import { describe, expect, it } from "vitest";
import { DEFAULT_MODELS } from "../../config/models.config.ts";
import { buildStructuredOptions } from "./agent-options.ts";

/** Faz o papel do Claude Code: pergunta ao gancho antes de cada chamada e conta a ele o que voltou. */
function session(web: { searches: number; pages: number }) {
  const { hooks } = buildStructuredOptions({ model: DEFAULT_MODELS.author, env: {}, cwd: ".", jsonSchema: {}, maxTurns: 5, maxBudgetUsd: 1, web });
  const fire = async (event: "PreToolUse" | "PostToolUse" | "PostToolUseFailure", tool_name: string, tool_input: unknown, extra: object = {}) => {
    const input = { hook_event_name: event, tool_name, tool_input, tool_use_id: "t", session_id: "s", transcript_path: "", cwd: ".", ...extra } as HookInput;
    return hooks?.[event]?.[0]?.hooks[0]?.(input, "t", { signal: new AbortController().signal });
  };
  const ask = async (tool: string, input: unknown) => {
    const answer = (await fire("PreToolUse", tool, input)) as { hookSpecificOutput?: { permissionDecision?: string; permissionDecisionReason?: string } } | undefined;
    return answer?.hookSpecificOutput?.permissionDecision === "deny" ? answer.hookSpecificOutput.permissionDecisionReason : "liberada";
  };
  return {
    search: () => ask("WebSearch", { query: "x" }),
    open: (url: string) => ask("WebFetch", { url, prompt: "x" }),
    answered: (url: string, code: number) => fire("PostToolUse", "WebFetch", { url }, { tool_response: { code } }),
    failed: (url: string) => fire("PostToolUseFailure", "WebFetch", { url }, { error: "certificado" }),
  };
}

describe("limite da web", () => {
  it("nega a busca e a página que passam do limite, cada uma na sua conta", async () => {
    const web = session({ searches: 1, pages: 2 });
    expect(await web.search()).toBe("liberada");
    expect(await web.search()).toContain("Limite de 1 buscas");
    expect(await web.open("https://a.com/1")).toBe("liberada");
    expect(await web.open("https://b.com/1")).toBe("liberada");
    expect(await web.open("https://c.com/1")).toContain("Limite de 2 páginas");
  });

  it("não pede outra página ao site que falhou, com erro da ferramenta ou com código HTTP de erro", async () => {
    const web = session({ searches: 1, pages: 9 });
    await web.failed("https://www.a.com/1");
    await web.answered("https://b.com/1", 404);
    await web.answered("https://c.com/1", 200);
    expect(await web.open("https://a.com/2")).toContain("a.com já falhou");
    expect(await web.open("https://b.com/2")).toContain("b.com já falhou");
    expect(await web.open("https://c.com/2")).toBe("liberada");
  });

  it("recusa PDF sem gastar uma página", async () => {
    const web = session({ searches: 1, pages: 1 });
    expect(await web.open("https://a.com/Lei.PDF?x=1")).toContain("PDF não é lido");
    expect(await web.open("https://a.com/lei")).toBe("liberada");
  });

  it("cada sessão tem a sua conta, e sem limites não há gancho", async () => {
    const first = session({ searches: 1, pages: 1 });
    await first.search();
    expect(await session({ searches: 1, pages: 1 }).search()).toBe("liberada");
    expect(buildStructuredOptions({ model: DEFAULT_MODELS.author, env: {}, cwd: ".", jsonSchema: {}, maxTurns: 5, maxBudgetUsd: 1, web: true }).hooks).toBeUndefined();
  });
});
