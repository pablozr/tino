/** Remove as variáveis que fariam o SDK cobrar por API key em vez de usar a assinatura. */
export function cleanAgentEnv(env: Record<string, string | undefined>): {
  env: Record<string, string>;
  hadApiKey: boolean;
  hadAuthToken: boolean;
} {
  const clean: Record<string, string> = {};
  for (const [key, value] of Object.entries(env)) {
    if (value === undefined || key.startsWith("ANTHROPIC_") || key.startsWith("CLAUDE_CODE_")) continue;
    clean[key] = value;
  }
  clean["CLAUDE_AGENT_SDK_CLIENT_APP"] = "tino/0.1";
  return { env: clean, hadApiKey: Boolean(env["ANTHROPIC_API_KEY"]), hadAuthToken: Boolean(env["ANTHROPIC_AUTH_TOKEN"]) };
}
