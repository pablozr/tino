import { z } from "zod";

/**
 * Quem está na porta quando ela vem ocupada. Outro Tino com outro cofre não pode ser reaproveitado:
 * a casca mostraria os dados errados. Sem resposta ou sem `vaultHash` (versão antiga), fica como antes.
 */
type PortOccupant = "other-vault" | "unknown";

const tinoHealth = z.object({ app: z.literal("tino"), vaultHash: z.string() });

export async function checkPortOccupant(deps: { fetch: typeof fetch; port: number; vaultHash: string }): Promise<PortOccupant> {
  try {
    const response = await deps.fetch(`http://127.0.0.1:${deps.port}/health`, { signal: AbortSignal.timeout(2000) });
    const health = tinoHealth.safeParse(await response.json());
    return health.success && health.data.vaultHash !== deps.vaultHash ? "other-vault" : "unknown";
  } catch {
    return "unknown";
  }
}
