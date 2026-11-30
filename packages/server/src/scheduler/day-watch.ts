import { toLocalDate } from "@tino/core";

/** Chama `ensure` quando a data local muda; checa a cada `intervalMs`. */
export function startDayWatch(deps: { now: () => Date; ensure: () => Promise<void>; log: (message: string) => void; intervalMs?: number }): { stop(): void } {
  let lastDate = toLocalDate(deps.now());
  const timer = setInterval(() => {
    const date = toLocalDate(deps.now());
    if (date === lastDate) return;
    lastDate = date;
    deps.ensure().catch((err: unknown) => deps.log(err instanceof Error ? (err.stack ?? err.message) : String(err)));
  }, deps.intervalMs ?? 5 * 60 * 1000);
  timer.unref();
  return { stop: () => clearInterval(timer) };
}
