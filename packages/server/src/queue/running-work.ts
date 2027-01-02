/**
 * Trabalhos longos em andamento, um por chave. Vivem aqui, e não na conexão: o cliente que some não cancela nada;
 * só `stop` (o aluno pediu) e `stopAll` (o servidor vai desligar) abortam o sinal.
 */
export function createRunningWork<Info>() {
  const running = new Map<string, { info: Info; controller: AbortController; finished: Promise<void> }>();

  async function stop(key: string): Promise<void> {
    const work = running.get(key);
    work?.controller.abort();
    await work?.finished;
  }

  return {
    /** O que roda nesta chave; um trabalho já mandado parar não conta. */
    get(key: string): Info | null {
      const work = running.get(key);
      return work && !work.controller.signal.aborted ? work.info : null;
    },
    list(): Info[] {
      return [...running.values()].filter((work) => !work.controller.signal.aborted).map((work) => work.info);
    },
    /** Devolve `false`, sem rodar a tarefa, se a chave está ocupada. Se o anterior está parando, espera ele sair. */
    async run(key: string, info: Info, task: (signal: AbortSignal) => Promise<void>): Promise<boolean> {
      for (let previous = running.get(key); previous; previous = running.get(key)) {
        if (!previous.controller.signal.aborted) return false;
        await previous.finished;
      }
      const controller = new AbortController();
      const { promise: finished, resolve } = Promise.withResolvers<void>();
      running.set(key, { info, controller, finished });
      try {
        await task(controller.signal);
      } finally {
        running.delete(key);
        resolve();
      }
      return true;
    },
    /** Termina depois que o trabalho gravou o que tinha. Sem trabalho, não faz nada. */
    stop,
    async stopAll(): Promise<void> {
      await Promise.all([...running.keys()].map(stop));
    },
  };
}

export type RunningWork<Info> = ReturnType<typeof createRunningWork<Info>>;
