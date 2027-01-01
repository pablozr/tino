import { existsSync, mkdirSync, watch } from "node:fs";
import type { FSWatcher } from "node:fs";
import { isAbsolute } from "node:path";
import { vaultTopicSchema, type VaultTopic } from "@tino/core";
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
  let closed = false;

  function flush(): void {
    timer = null;
    const topics = [...pending];
    pending.clear();
    if (topics.length > 0) listener(topics);
  }

  function announce(topics: readonly VaultTopic[]): void {
    for (const topic of topics) pending.add(topic);
    if (timer !== null) clearTimeout(timer);
    timer = setTimeout(flush, BURST_MS);
  }

  function open(): void {
    vaultPathInfo(root, root, "directory");
    watcher = watch(root, { recursive: true }, (_event, filename) => {
      if (closed) return;
      // No Windows, apagar a pasta não gera "error": o evento se repete sem parar com o caminho absoluto da raiz.
      if ((filename !== null && isAbsolute(filename)) || !existsSync(root)) {
        retry(new Error("a pasta de dados foi apagada ou movida"));
        return;
      }
      // Um evento prova que o observador está vivo: a próxima falha volta à espera curta.
      reopenDelay = REOPEN_MS;
      if (filename === null) return;
      const topic = topicForPath(filename);
      if (topic === null) return;
      announce([topic]);
    });
    // Pasta apagada ou sem permissão: o observador morre, mas o processo segue de pé.
    watcher.on("error", retry);
  }

  function retry(error: unknown): void {
    // O observador já fechado ainda pode entregar eventos da mesma leva.
    if (closed || reopenTimer !== null) return;
    watcher?.close();
    watcher = null;
    log(`observador da pasta de dados parou, nova tentativa em ${reopenDelay / 1000}s: ${error instanceof Error ? error.message : String(error)}`);
    reopenTimer = setTimeout(() => {
      reopenTimer = null;
      try {
        open();
        // O que mudou enquanto o observador estava fechado não gerou evento: quem ouve relê tudo.
        announce(vaultTopicSchema.options);
      } catch (failure) {
        retry(failure);
      }
    }, reopenDelay);
    reopenDelay = Math.min(reopenDelay * 2, MAX_REOPEN_MS);
  }

  open();

  return () => {
    closed = true;
    if (timer !== null) clearTimeout(timer);
    if (reopenTimer !== null) clearTimeout(reopenTimer);
    timer = null;
    reopenTimer = null;
    pending.clear();
    watcher?.close();
    watcher = null;
  };
}
