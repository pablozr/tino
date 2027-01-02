import type { ChatStreamEvent } from "@tino/core";
import type { Response } from "express";

/** Abre uma resposta NDJSON. Depois que o cliente fecha, `send` e `end` não fazem nada: quem escreve segue trabalhando. */
export function openNdjson(res: Response): { send(ev: ChatStreamEvent): void; end(): void } {
  res.status(200).type("application/x-ndjson").setHeader("cache-control", "no-store");
  res.flushHeaders();
  return {
    send: (ev) => {
      if (!res.writableEnded && !res.destroyed) res.write(`${JSON.stringify(ev)}\n`);
    },
    end: () => res.end(),
  };
}
