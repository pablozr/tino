import type { TodayResponse } from "@tino/core";

type OpenRequest = NonNullable<TodayResponse["openRequest"]>;

const storageKey = "tino.pedido-dispensado";
const mark = ({ date, text }: OpenRequest) => `${date} ${text}`;
/** Com o armazenamento bloqueado, a marca vale até a janela fechar. */
let memory: string | null = null;

/** A pessoa não quer retomar este pedido. Um pedido novo volta a aparecer. */
export function dismissRequest(request: OpenRequest) {
  memory = mark(request);
  try {
    localStorage.setItem(storageKey, memory);
  } catch {
    // Vale a cópia em memória.
  }
}

export function isDismissed(request: OpenRequest): boolean {
  if (memory === mark(request)) return true;
  try {
    return localStorage.getItem(storageKey) === mark(request);
  } catch {
    return false;
  }
}
