import { describe, expect, it } from "vitest";
import { cleanAgentEnv } from "./clean-env.ts";

describe("cleanAgentEnv", () => {
  it("remove ANTHROPIC_*, CLAUDE_CODE_*, LANGFUSE_* e valores indefinidos, e identifica o app", () => {
    const result = cleanAgentEnv({
      PATH: "/bin",
      ANTHROPIC_API_KEY: "sk-test-fake",
      ANTHROPIC_BASE_URL: "http://x",
      CLAUDE_CODE_OAUTH_TOKEN: "t",
      LANGFUSE_PUBLIC_KEY: "public-test",
      langfuse_secret_key: "secret-test",
      EMPTY: undefined,
    });
    expect(Object.keys(result.env).sort()).toEqual(["CLAUDE_AGENT_SDK_CLIENT_APP", "PATH"]);
    expect(result.env["CLAUDE_AGENT_SDK_CLIENT_APP"]).toBe("tino/0.1");
  });

  it("informa só booleanos e nunca devolve o valor da chave", () => {
    const result = cleanAgentEnv({ ANTHROPIC_API_KEY: "sk-test-fake", ANTHROPIC_AUTH_TOKEN: "" });
    expect(result.hadApiKey).toBe(true);
    expect(result.hadAuthToken).toBe(false);
    expect(JSON.stringify(result)).not.toContain("sk-test-fake");
  });
});
