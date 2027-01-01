import type { ChatStreamEvent } from "@tino/core";
import type { Response } from "express";
import { abortOnClose } from "./abort-on-close.ts";

/** Abre uma resposta NDJSON; `signal` aborta quando o cliente fecha antes do fim. */
export function openNdjson(res: Response): { send(ev: ChatStreamEvent): void; end(): void; signal: AbortSignal } {
  const signal = abortOnClose(res);
  res.status(200).type("application/x-ndjson").setHeader("cache-control", "no-store");
  res.flushHeaders();
  return {
    send: (ev) => {
      if (!res.writableEnded) res.write(`${JSON.stringify(ev)}\n`);
    },
    end: () => res.end(),
    signal,
  };
}
