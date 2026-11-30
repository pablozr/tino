import { afterEach, describe, expect, it, vi } from "vitest";
import { startDayWatch } from "./day-watch.ts";

afterEach(() => vi.useRealTimers());

describe("startDayWatch", () => {
  it("só chama ensure quando a data local muda", async () => {
    vi.useFakeTimers();
    let current = new Date(2026, 10, 30, 23, 0, 0);
    const ensure = vi.fn(async () => {});
    const watch = startDayWatch({ now: () => current, ensure, log: () => {}, intervalMs: 1000 });

    await vi.advanceTimersByTimeAsync(3000);
    expect(ensure).not.toHaveBeenCalled();

    current = new Date(2026, 11, 1, 0, 5, 0);
    await vi.advanceTimersByTimeAsync(3000);
    expect(ensure).toHaveBeenCalledTimes(1);

    watch.stop();
    current = new Date(2026, 11, 2, 0, 5, 0);
    await vi.advanceTimersByTimeAsync(3000);
    expect(ensure).toHaveBeenCalledTimes(1);
  });

  it("registra a falha de ensure sem derrubar o processo", async () => {
    vi.useFakeTimers();
    let current = new Date(2026, 10, 30, 12, 0, 0);
    const log = vi.fn();
    const watch = startDayWatch({ now: () => current, ensure: async () => Promise.reject(new Error("falhou")), log, intervalMs: 1000 });
    current = new Date(2026, 11, 1, 8, 0, 0);
    await vi.advanceTimersByTimeAsync(1000);
    expect(log).toHaveBeenCalledOnce();
    watch.stop();
  });
});
