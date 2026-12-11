/**
 * Quem está na porta quando ela vem ocupada. Outro Tino com outro cofre não pode ser reaproveitado:
 * a casca mostraria os dados errados. Sem resposta ou sem `vaultHash` (versão antiga), fica como antes.
 */
export type PortOccupant = "other-vault" | "unknown";

export async function checkPortOccupant(deps: { fetch: typeof fetch; port: number; vaultHash: string; timeoutMs?: number }): Promise<PortOccupant> {
  try {
    const response = await deps.fetch(`http://127.0.0.1:${deps.port}/health`, { signal: AbortSignal.timeout(deps.timeoutMs ?? 2000) });
    const body: unknown = await response.json();
    if (typeof body !== "object" || body === null) return "unknown";
    const { app, vaultHash } = body as { app?: unknown; vaultHash?: unknown };
    return app === "tino" && typeof vaultHash === "string" && vaultHash !== deps.vaultHash ? "other-vault" : "unknown";
  } catch {
    return "unknown";
  }
}
