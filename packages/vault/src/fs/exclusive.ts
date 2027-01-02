let tail: Promise<unknown> = Promise.resolve();

/**
 * Uma por vez neste processo: cópia, restauração e as gravações que não passam pela fila do servidor (conversa e
 * quarentena de arquivo quebrado). Não chame de dentro de outra `exclusive`, nem espere por aquela fila aqui dentro: trava.
 */
export function exclusive<T>(task: () => Promise<T>): Promise<T> {
  const run = tail.then(task);
  tail = run.catch(() => {});
  return run;
}
