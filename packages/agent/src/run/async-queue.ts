/** Fila assíncrona de um consumidor: `push` enfileira, `close` encerra a iteração depois do que já foi enfileirado. */
export function createAsyncQueue<T>() {
  const items: T[] = [];
  let closed = false;
  let wake: (() => void) | null = null;

  const signal = () => {
    wake?.();
    wake = null;
  };

  return {
    push(item: T) {
      if (closed) return;
      items.push(item);
      signal();
    },
    close() {
      closed = true;
      signal();
    },
    async *[Symbol.asyncIterator](): AsyncGenerator<T> {
      for (;;) {
        const next = items.shift();
        if (next !== undefined) yield next;
        else if (closed) return;
        else await new Promise<void>((resolve) => (wake = resolve));
      }
    },
  };
}
