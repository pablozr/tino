import { existsSync, readFileSync } from "node:fs";
import { rename, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";

const RENAME_RETRIES = 100;
const RENAME_RETRY_MS = 5;

/**
 * Grava o comando inteiro num arquivo temporário da mesma pasta e troca pelo nome final com rename atômico.
 * O app lê e apaga o comando a cada 200 ms; escrever direto com writeFile criava um instante vazio/parcial em que
 * o laço podia ler "", apagar o arquivo e perder o "quit" (card 369). No Windows o rename espera o leitor fechar o
 * nome final (EPERM/EBUSY/EACCES) em vez de falhar na primeira tentativa.
 */
export async function writeSmokeCommand(testDir: string, command: "check" | "quit"): Promise<void> {
  const target = join(testDir, "update-smoke-command");
  const staging = join(testDir, `update-smoke-command.${process.pid}.${Date.now()}.tmp`);
  await writeFile(staging, command);
  for (let attempt = 1; ; attempt += 1) {
    try {
      await rename(staging, target);
      return;
    } catch (error) {
      const code = error instanceof Error && "code" in error ? String(error.code) : "";
      if (!["EPERM", "EBUSY", "EACCES"].includes(code) || attempt >= RENAME_RETRIES) {
        await rm(staging, { force: true });
        throw error;
      }
      await new Promise((resolve) => setTimeout(resolve, RENAME_RETRY_MS));
    }
  }
}

/** Diagnóstico do timeout de saída: se o comando ainda está lá e o que o app registrou até ali. */
export function quitTimeoutDetails(testDir: string, output: string): string {
  const commandLeft = existsSync(join(testDir, "update-smoke-command"));
  const eventsPath = join(testDir, "update-events.log");
  const events = existsSync(eventsPath) ? readFileSync(eventsPath, "utf8").trim() : "";
  return [
    "Tino did not close after quit.",
    `update-smoke-command still present: ${commandLeft}`,
    `Updater events:\n${events || "(empty)"}`,
    `Output tail:\n${output.slice(-3000)}`,
  ].join("\n");
}
