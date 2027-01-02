const readMethods = new Set(["GET", "HEAD", "OPTIONS"]);

/**
 * Antes de cada pedido à API. O Chromium demora a levar o localStorage ao disco: antes de um pedido que escreve,
 * o que a tela acabou de guardar é gravado já, para sobreviver a um encerramento à força.
 */
export function beforeApiRequest(deps: { writing: Set<number>; isQuitting: () => boolean; flushStorage: () => void }) {
  return (details: { id: number; method: string }, callback: (response: { cancel: boolean }) => void): void => {
    if (!readMethods.has(details.method)) {
      deps.writing.add(details.id);
      deps.flushStorage();
    }
    callback({ cancel: deps.isQuitting() });
  };
}
