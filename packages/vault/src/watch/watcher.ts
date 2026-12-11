import { mkdirSync, watch } from "node:fs";
import type { VaultTopic } from "@tino/core";
import { topicForPath } from "../fs/paths.ts";
import { vaultPathInfo } from "../fs/vault-path.ts";

const BURST_MS = 200;

/** Avisa os tópicos que mudaram, juntando uma rajada de eventos num aviso só. Devolve a função que fecha o observador. */
export function createWatcher(root: string, listener: (topics: VaultTopic[]) => void): () => void {
  vaultPathInfo(root, root, "directory");
  mkdirSync(root, { recursive: true });
  vaultPathInfo(root, root, "directory");
  const pending = new Set<VaultTopic>();
  let timer: NodeJS.Timeout | null = null;

  function flush(): void {
    timer = null;
    const topics = [...pending];
    pending.clear();
    if (topics.length > 0) listener(topics);
  }

  const watcher = watch(root, { recursive: true }, (_event, filename) => {
    if (filename === null) return;
    const topic = topicForPath(filename);
    if (topic === null) return;
    pending.add(topic);
    if (timer !== null) clearTimeout(timer);
    timer = setTimeout(flush, BURST_MS);
  });
  // Pasta apagada ou sem permissão: o observador morre, mas o processo segue de pé.
  watcher.on("error", () => watcher.close());

  return () => {
    if (timer !== null) clearTimeout(timer);
    timer = null;
    pending.clear();
    watcher.close();
  };
}
