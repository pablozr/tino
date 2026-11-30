import { appendFile, mkdir } from "node:fs/promises";
import { join } from "node:path";
import type { RunRecord } from "@tino/core";

/** Anexa cada execução do agente a `agent-runs-AAAA-MM.jsonl` (mês do `startedAt`); falha de disco só vira log. */
export function createRunLogSink(dir: string, log: (message: string) => void): { write(record: RunRecord): Promise<void> } {
  return {
    async write(record) {
      try {
        await mkdir(dir, { recursive: true });
        await appendFile(join(dir, `agent-runs-${record.startedAt.slice(0, 7)}.jsonl`), `${JSON.stringify(record)}\n`, "utf8");
      } catch (err) {
        log(`não gravei o registro da execução: ${err instanceof Error ? err.message : String(err)}`);
      }
    },
  };
}
