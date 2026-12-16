import { healthResponseSchema } from "@tino/core";
import { send } from "../src/testing/test-server.ts";

/** Vigia só para travamento real: o caminho normal termina quando o health fica pronto ou o processo sai. */
export const SMOKE_HANG_TIMEOUT_MS = 30_000;
const POLL_MS = 100;

/**
 * Mede as duas etapas desde o início do processo. Espera a condição de verdade (health válido com índice ready),
 * falha na hora se o servidor encerrar antes de ficar pronto e só usa o prazo longo como vigia de travamento.
 */
export async function waitForSmokeReadiness(
  port: number,
  startedAt: number,
  options: { exited?: Promise<number | null>; timeoutMs?: number } = {},
) {
  const timeoutMs = options.timeoutMs ?? SMOKE_HANG_TIMEOUT_MS;
  const deadline = startedAt + timeoutMs;
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), Math.max(0, deadline - performance.now()));
  let connectionMs: number | undefined;
  let exitCode: number | null | undefined;
  void options.exited?.then((code) => {
    exitCode = code;
    controller.abort();
  });

  try {
    while (!controller.signal.aborted && performance.now() < deadline && exitCode === undefined) {
      await new Promise<void>((resolve) => setTimeout(resolve, Math.min(POLL_MS, Math.max(0, deadline - performance.now()))));
      if (controller.signal.aborted || performance.now() >= deadline || exitCode !== undefined) break;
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
        // A porta pode ainda estar fechada, ou o processo encerrou e abortou a consulta.
      }
    }
  } finally {
    clearTimeout(timeout);
  }

  if (exitCode !== undefined) {
    throw new Error(`smoke falhou: o servidor encerrou antes de ficar pronto (saída: ${String(exitCode)})`);
  }
  if (connectionMs === undefined) {
    throw new Error(`smoke falhou: o servidor não aceitou conexão dentro do vigia de travamento de ${timeoutMs} ms`);
  }
  throw new Error(`smoke falhou: o índice não respondeu ready dentro do vigia de travamento de ${timeoutMs} ms (conexão aceita em ${connectionMs} ms)`);
}

/** Depois de fechar o stdin, espera o evento de saída do processo; o vigia só derruba um travamento real. */
export async function waitForSmokeShutdown(
  exited: Promise<number | null>,
  timeoutMs = SMOKE_HANG_TIMEOUT_MS,
): Promise<number | null | "timeout"> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      exited,
      new Promise<"timeout">((resolve) => {
        timer = setTimeout(() => resolve("timeout"), timeoutMs);
      }),
    ]);
  } finally {
    if (timer !== undefined) clearTimeout(timer);
  }
}
