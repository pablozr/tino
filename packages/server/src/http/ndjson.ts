import type { ChatStreamEvent } from "@tino/core";
import type { Response } from "express";

/** Abre uma resposta NDJSON; `signal` aborta quando o cliente fecha antes do fim. */
export function openNdjson(res: Response): { send(ev: ChatStreamEvent): void; end(): void; signal: AbortSignal } {
  const controller = new AbortController();
  res.on("close", () => {
    if (!res.writableFinished) controller.abort();
  });
  res.status(200).type("application/x-ndjson").setHeader("cache-control", "no-store");
  res.flushHeaders();
  return {
    send: (ev) => {
      if (!res.writableEnded) res.write(`${JSON.stringify(ev)}\n`);
    },
    end: () => res.end(),
    signal: controller.signal,
  };
}
