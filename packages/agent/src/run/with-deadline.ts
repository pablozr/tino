import type { AbortSignalLike } from "@tino/core";

/** Chama `stop` quando o prazo vence ou o sinal aborta; `timedOut()` diz qual dos dois foi. */
export function startDeadline(opts: { ms: number; signal: AbortSignalLike; stop: () => void }) {
  let expired = false;
  const onAbort = () => opts.stop();
  const timer = setTimeout(() => {
    expired = true;
    opts.stop();
  }, opts.ms);
  if (opts.signal.aborted) opts.stop();
  else opts.signal.addEventListener("abort", onAbort, { once: true });
  return {
    timedOut: () => expired,
    clear() {
      clearTimeout(timer);
      opts.signal.removeEventListener("abort", onAbort);
    },
  };
}
