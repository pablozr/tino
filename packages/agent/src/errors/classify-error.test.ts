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
    [{ message: "OAuth token has expired" }, "auth"],
    [{ message: "Your session expired. Sign in again." }, "auth"],
    [{ message: "429 rate limit" }, "limit"],
    [{ message: "algo estranho" }, "unknown"],
    [{}, "unknown"],
  ] as const)("%o -> %s", (input, kind) => {
    expect(classifyError(input)).toBe(kind);
  });

  it.each([
    [{ assistantError: "server_error" }, "O Tino não conseguiu se comunicar com o Claude. Confira se a internet está funcionando e tente de novo."],
    [{ subtype: "error_max_structured_output_retries" }, "O Tino não conseguiu usar a resposta do orientador. Tente de novo. Se continuar, reformule seu pedido."],
    [{ timedOut: true }, "A resposta do orientador demorou mais do que o Tino podia esperar. Tente de novo. Se continuar, divida o pedido em partes menores."],
    [{}, "Ocorreu um erro inesperado ao pedir a resposta do orientador. Tente de novo. Se continuar, feche e reabra o Tino."],
  ] as const)("explica o erro %o e orienta o próximo passo", (input, message) => {
    expect(tutorErrorMessage(classifyError(input))).toBe(message);
  });

  it.each([
    { assistantError: "rate_limit" },
    { assistantError: "billing_error" },
    { assistantError: "overloaded" },
    { subtype: "error_max_turns" },
    { subtype: "error_max_budget_usd" },
  ] as const)("orienta o próximo passo para o limite %o", (input) => {
    expect(tutorErrorMessage(classifyError(input))).toBe(
      "O pedido parou por um limite ou por um problema de cobrança. Se o pedido for longo, divida-o em partes. Se atingiu o limite de uso, tente mais tarde. Se houver problema de cobrança, confira sua assinatura do Claude.",
    );
  });

  it("orienta a entrar no Claude Code com a conta da assinatura e tentar de novo", () => {
    const message = tutorErrorMessage(classifyError({ assistantError: "authentication_failed" }));
    expect(message).not.toMatch(/sk-|ANTHROPIC/);
    expect(message).toMatch(/terminal.*`claude auth login`.*navegador.*conta da sua assinatura.*volte ao Tino.*tente de novo/);
  });
});
