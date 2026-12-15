import { appendFileSync, existsSync, mkdirSync, renameSync, statSync } from "node:fs";
import { dirname } from "node:path";
import { z } from "zod";

export const SERVER_STATES = ["starting", "ready", "reused", "port-busy", "crashed", "stopped"] as const;
const stateSchema = z.enum(SERVER_STATES);

/** Grava uma linha com hora no log de diagnóstico, girando em cinco arquivos de até 1 MB. */
export function appendDiagnosticLine(file: string, message: string): boolean {
  const line = `${new Date().toISOString()} ${message}\n`;
  try {
    mkdirSync(dirname(file), { recursive: true });
    const size = statSync(file, { throwIfNoEntry: false })?.size ?? 0;
    if (size + Buffer.byteLength(line) > 1_000_000) {
      // O atual e quatro anteriores. O rename substitui o mais antigo.
      for (let n = 4; n >= 1; n--) {
        const previous = n === 1 ? file : `${file}.${n - 1}`;
        if (existsSync(previous)) renameSync(previous, `${file}.${n}`);
      }
    }
    appendFileSync(file, line, { mode: 0o600 });
    return true;
  } catch {
    return false;
  }
}

/** Poucas transições por execução. Grava antes de app.exit, sem copiar mensagens, argumentos ou caminhos. */
export function logServerState(file: string, state: (typeof SERVER_STATES)[number]): void {
  const parsed = stateSchema.safeParse(state);
  if (!parsed.success) return;
  // Um problema no diagnóstico não pode impedir o estudo nem expor o caminho do usuário.
  if (!appendDiagnosticLine(file, parsed.data)) console.warn("Não foi possível gravar o diagnóstico do Tino.");
}
