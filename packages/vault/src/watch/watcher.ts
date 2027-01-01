import { mkdirSync, watch } from "node:fs";
import type { FSWatcher } from "node:fs";
import type { VaultTopic } from "@tino/core";
import { topicForPath } from "../fs/paths.ts";
import { vaultPathInfo } from "../fs/vault-path.ts";

const BURST_MS = 200;
const REOPEN_MS = 1_000;
const MAX_REOPEN_MS = 60_000;

/** Avisa os tópicos que mudaram, juntando uma rajada de eventos num aviso só. Devolve a função que fecha o observador. */
export function createWatcher(root: string, listener: (topics: VaultTopic[]) => void, log: (message: string) => void = console.warn): () => void {
  vaultPathInfo(root, root, "directory");
  mkdirSync(root, { recursive: true });
  const pending = new Set<VaultTopic>();
  let timer: NodeJS.Timeout | null = null;
  let reopenTimer: NodeJS.Timeout | null = null;
  let reopenDelay = REOPEN_MS;
  let watcher: FSWatcher | null = null;

  function flush(): void {
    timer = null;
    const topics = [...pending];
    pending.clear();
    if (topics.length > 0) listener(topics);
  }

  function open(): void {
    vaultPathInfo(root, root, "directory");
    watcher = watch(root, { recursive: true }, (_event, filename) => {
      // Um evento prova que o observador está vivo: a próxima falha volta à espera curta.
      reopenDelay = REOPEN_MS;
      if (filename === null) return;
      const topic = topicForPath(filename);
      if (topic === null) return;
      pending.add(topic);
      if (timer !== null) clearTimeout(timer);
      timer = setTimeout(flush, BURST_MS);
    });
    // Pasta apagada ou sem permissão: o observador morre, mas o processo segue de pé.
    watcher.on("error", retry);
  }

  function retry(error: unknown): void {
    watcher?.close();
    watcher = null;
    log(`observador da pasta de dados parou, nova tentativa em ${reopenDelay / 1000}s: ${error instanceof Error ? error.message : String(error)}`);
    reopenTimer = setTimeout(() => {
      reopenTimer = null;
      try {
        open();
      } catch (failure) {
        retry(failure);
      }
    }, reopenDelay);
    reopenDelay = Math.min(reopenDelay * 2, MAX_REOPEN_MS);
  }

  open();

  return () => {
    if (timer !== null) clearTimeout(timer);
    if (reopenTimer !== null) clearTimeout(reopenTimer);
    timer = null;
    reopenTimer = null;
    pending.clear();
    watcher?.close();
    watcher = null;
  };
}
