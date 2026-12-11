import { describe, expect, it } from "vitest";
import { classifyError, tutorErrorMessage } from "./classify-error.ts";

describe("classifyError", () => {
  it.each([
    [{ timedOut: true, assistantError: "rate_limit" }, "timeout"],
    [{ assistantError: "authentication_failed" }, "auth"],
    [{ assistantError: "billing_error" }, "limit"],
    [{ assistantError: "server_error" }, "network"],
    [{ subtype: "error_max_turns" }, "limit"],
    [{ subtype: "error_max_budget_usd" }, "limit"],
    [{ subtype: "error_max_structured_output_retries" }, "invalid"],
    [{ message: "fetch failed: ENOTFOUND api.anthropic.com" }, "network"],
    [{ message: "Not logged in · Please run /login" }, "auth"],
    [{ message: "429 rate limit" }, "limit"],
    [{ message: "algo estranho" }, "unknown"],
    [{}, "unknown"],
  ] as const)("%o -> %s", (input, kind) => {
    expect(classifyError(input)).toBe(kind);
  });

  it("tem mensagem em português para cada tipo", () => {
    for (const kind of ["limit", "auth", "network", "invalid", "timeout", "unknown"] as const) {
      expect(tutorErrorMessage(kind).length).toBeGreaterThan(10);
    }
    expect(tutorErrorMessage("auth")).not.toMatch(/sk-|ANTHROPIC/);
  });

  it("orienta a entrar no Claude Code com a conta da assinatura e tentar de novo", () => {
    const message = tutorErrorMessage(classifyError({ assistantError: "authentication_failed" }));
    expect(message).toMatch(/terminal.*`claude auth login`.*navegador.*conta da sua assinatura.*volte ao Tino.*tente de novo/);
  });
});
