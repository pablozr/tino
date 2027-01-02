import { expect, it, vi } from "vitest";
import { beforeApiRequest } from "./write-requests";

function setup(quitting = false) {
  const steps: string[] = [];
  const writing = new Set<number>();
  const handle = beforeApiRequest({
    writing,
    isQuitting: () => quitting,
    flushStorage: () => { steps.push("grava no disco"); },
  });
  const callback = vi.fn(() => { steps.push("libera o pedido"); });
  return { steps, writing, handle, callback };
}

// Sem isto, o Chromium deixa o texto guardado pela tela só na memória por alguns segundos, e encerrar o app à força o perde.
it("grava no disco o que a tela guardou antes de liberar um pedido que escreve", () => {
  const { steps, writing, handle, callback } = setup();
  handle({ id: 7, method: "POST" }, callback);
  expect(steps).toEqual(["grava no disco", "libera o pedido"]);
  expect(callback).toHaveBeenCalledWith({ cancel: false });
  expect([...writing]).toEqual([7]);
});

it.each(["GET", "HEAD", "OPTIONS"])("libera %s sem gravar nem contar como escrita", (method) => {
  const { steps, writing, handle, callback } = setup();
  handle({ id: 7, method }, callback);
  expect(steps).toEqual(["libera o pedido"]);
  expect(writing.size).toBe(0);
});

it("durante a saída recusa o pedido", () => {
  const { handle, callback } = setup(true);
  handle({ id: 7, method: "POST" }, callback);
  expect(callback).toHaveBeenCalledWith({ cancel: true });
});
