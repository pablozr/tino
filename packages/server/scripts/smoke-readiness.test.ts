import { DEFAULT_MODELS } from "@tino/agent";
import type { HealthResponse } from "@tino/core";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { send } from "../src/testing/test-server.ts";
import { SMOKE_HANG_TIMEOUT_MS, waitForSmokeReadiness, waitForSmokeShutdown } from "./smoke-readiness.ts";

vi.mock("../src/testing/test-server.ts", () => ({ send: vi.fn() }));
const requestHealth = vi.mocked(send);

beforeEach(() => {
  vi.useFakeTimers();
  requestHealth.mockReset();
});
afterEach(() => vi.useRealTimers());

const health: HealthResponse = {
  app: "tino",
  ok: true,
  pid: 123,
  vaultHash: "0123456789ab",
  startedAt: "2026-12-11",
  env: { apiKeyWasSet: false, authTokenWasSet: false },
  tutor: { lastApiKeySource: null },
  index: { state: "ready", documents: 1, lastSyncAt: null, error: null },
  models: DEFAULT_MODELS,
};

it("distingue uma conexão ainda indisponível de um índice atrasado", async () => {
  requestHealth.mockRejectedValue(new Error("ECONNREFUSED"));
  const result = expect(waitForSmokeReadiness(47899, performance.now(), { timeoutMs: 5000 })).rejects.toThrow(
    "o servidor não aceitou conexão dentro do vigia de travamento de 5000 ms",
  );
  await vi.advanceTimersByTimeAsync(5000);
  await result;
});

it("reproduz o timeout do índice conectado e interrompe a consulta pendente", async () => {
  const startedAt = performance.now();
  const abort = vi.fn();
  requestHealth.mockImplementation(async (_port, { onConnect, signal }) => {
    onConnect?.();
    if (performance.now() - startedAt < 4800) {
      return { status: 200, headers: {}, text: "", json: { ...health, index: { ...health.index, state: "syncing" } } };
    }
    return new Promise((_resolve, reject) => {
      signal?.addEventListener("abort", () => {
        abort();
        reject(signal.reason);
      }, { once: true });
    });
  });

  const result = expect(waitForSmokeReadiness(47899, startedAt, { timeoutMs: 5000 })).rejects.toThrow(
    "o índice não respondeu ready dentro do vigia de travamento de 5000 ms (conexão aceita em 100 ms)",
  );
  await vi.advanceTimersByTimeAsync(5000);
  await result;
  expect(abort).toHaveBeenCalledOnce();
});

it("só conclui após uma resposta ready válida e mede as duas etapas", async () => {
  const startedAt = performance.now();
  requestHealth.mockImplementation(async (_port, { onConnect }) => {
    const elapsed = performance.now() - startedAt;
    if (elapsed < 200) throw new Error("ECONNREFUSED");
    onConnect?.();
    const json = elapsed < 500 ? { index: { state: "ready" } } : health;
    return { status: 200, headers: {}, text: "", json };
  });

  const result = waitForSmokeReadiness(47899, startedAt);
  await vi.advanceTimersByTimeAsync(500);
  await expect(result).resolves.toEqual({ connectionMs: 200, indexReadyMs: 500 });
});

it("falha na hora se o servidor encerrar antes de ficar pronto, sem esperar o vigia", async () => {
  requestHealth.mockRejectedValue(new Error("ECONNREFUSED"));
  const exited = Promise.withResolvers<number | null>();
  const result = expect(waitForSmokeReadiness(47899, performance.now(), { exited: exited.promise })).rejects.toThrow(
    "o servidor encerrou antes de ficar pronto (saída: 2)",
  );
  exited.resolve(2);
  await vi.advanceTimersByTimeAsync(100);
  await result;
});

it("o vigia é longo para travamento real e continua derrubando o índice que nunca fica ready", async () => {
  expect(SMOKE_HANG_TIMEOUT_MS).toBeGreaterThanOrEqual(30_000);
  requestHealth.mockImplementation(async (_port, { onConnect }) => {
    onConnect?.();
    return { status: 200, headers: {}, text: "", json: { ...health, index: { ...health.index, state: "syncing" } } };
  });
  const startedAt = performance.now();
  const result = expect(waitForSmokeReadiness(47899, startedAt)).rejects.toThrow(
    `o índice não respondeu ready dentro do vigia de travamento de ${SMOKE_HANG_TIMEOUT_MS} ms`,
  );
  await vi.advanceTimersByTimeAsync(SMOKE_HANG_TIMEOUT_MS);
  await result;
});

it("depois de fechar o stdin espera o evento de saída e só usa o vigia para um travamento real", async () => {
  const exited = Promise.withResolvers<number | null>();
  const ok = waitForSmokeShutdown(exited.promise);
  exited.resolve(0);
  await expect(ok).resolves.toBe(0);

  const hanging = waitForSmokeShutdown(new Promise<number | null>(() => {}));
  await vi.advanceTimersByTimeAsync(SMOKE_HANG_TIMEOUT_MS - 1);
  let settled = false;
  void hanging.then(() => { settled = true; });
  await Promise.resolve();
  expect(settled).toBe(false);
  await vi.advanceTimersByTimeAsync(1);
  await expect(hanging).resolves.toBe("timeout");
});
