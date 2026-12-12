import { healthResponseSchema } from "@tino/core";
import { send } from "../src/testing/test-server.ts";

/** Mede as duas etapas desde o início do processo, com um único prazo. */
export async function waitForSmokeReadiness(port: number, startedAt: number, timeoutMs = 5000) {
  const deadline = startedAt + timeoutMs;
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), Math.max(0, deadline - performance.now()));
  let connectionMs: number | undefined;

  try {
    while (performance.now() < deadline && !controller.signal.aborted) {
      await new Promise<void>((resolve) => setTimeout(resolve, Math.min(100, Math.max(0, deadline - performance.now()))));
      if (performance.now() >= deadline || controller.signal.aborted) break;
      try {
        const response = await send(port, {
          path: "/health",
          signal: controller.signal,
          onConnect: () => { connectionMs ??= Math.round(performance.now() - startedAt); },
        });
        const health = healthResponseSchema.safeParse(response.json);
        if (connectionMs !== undefined && response.status === 200 && health.success
          && health.data.index.state === "ready" && performance.now() < deadline) {
          return { connectionMs, indexReadyMs: Math.round(performance.now() - startedAt) };
        }
      } catch {
        // A porta pode ainda estar fechada. O prazo também interrompe pedidos em andamento.
      }
    }
  } finally {
    clearTimeout(timeout);
  }

  if (connectionMs === undefined) {
    throw new Error(`smoke falhou: o servidor não aceitou conexão em ${timeoutMs} ms`);
  }
  throw new Error(`smoke falhou: o índice não respondeu ready em ${timeoutMs} ms desde o início (conexão aceita em ${connectionMs} ms)`);
}
