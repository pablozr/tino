import type { Response } from "express";

/** Sinal que dispara quando o cliente fecha a conexão antes do fim da resposta. */
export function abortOnClose(res: Response): AbortSignal {
  const controller = new AbortController();
  res.on("close", () => {
    if (!res.writableFinished) controller.abort();
  });
  return controller.signal;
}
