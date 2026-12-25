import type { EngineUpdatesResponse } from "@tino/core";
import { z } from "zod";
import { findOnPath, runCli } from "./provider-login-status.ts";

type EngineUpdate = EngineUpdatesResponse["updates"][number];
type EngineId = EngineUpdate["engineId"];

const npmPackages: Record<EngineId, string> = { claude: "@anthropic-ai/claude-code", codex: "@openai/codex" };
const distTagsSchema = z.object({ latest: z.string().regex(/^\d+\.\d+\.\d+$/) });
const VERSION_TIMEOUT_MS = 10_000;
const UPDATE_TIMEOUT_MS = 5 * 60_000;

/** Versão publicada, lida no registro público do npm. Nada sobre a pessoa ou o computador vai no pedido. */
async function fetchLatest(engineId: EngineId): Promise<string> {
  const response = await fetch(`https://registry.npmjs.org/-/package/${npmPackages[engineId]}/dist-tags`, { signal: AbortSignal.timeout(VERSION_TIMEOUT_MS) });
  if (!response.ok) throw new Error(`npm: HTTP ${response.status}`);
  return distTagsSchema.parse(await response.json()).latest;
}

/** O atualizador das CLIs chama o npm ou o instalador delas, que dependem do ambiente. Só chaves e tokens ficam de fora. */
function cliEnv(): NodeJS.ProcessEnv {
  return Object.fromEntries(Object.entries(process.env).filter(([key]) =>
    !/^(ANTHROPIC_|OPENAI_|CLAUDECODE$|CLAUDE_CODE_)|(KEY|TOKEN|SECRET|PASSWORD)$/i.test(key)));
}

async function runEngine(engineId: EngineId, args: string[], timeout: number) {
  const executable = await findOnPath(engineId, process.env.PATH);
  return executable ? runCli(executable, args, { env: cliEnv(), timeout, maxBuffer: 4 * 1024 * 1024 }) : undefined;
}

function isNewer(latest: string, installed: string): boolean {
  return latest.localeCompare(installed, "en", { numeric: true }) > 0;
}

/** Procura versão nova das CLIs e, só quando a pessoa pede, roda o `update` oficial de cada uma. */
export function createCliUpdates(log: (message: string) => void, deps = { fetchLatest, runEngine }) {
  // Versões que o `update` terminou bem sem instalar (canal "stable", por exemplo): não vale oferecer de novo.
  const settled = new Map<EngineId, string>();
  const running = new Map<EngineId, Promise<boolean>>();

  async function installedVersion(engineId: EngineId): Promise<string | undefined> {
    const result = await deps.runEngine(engineId, ["--version"], VERSION_TIMEOUT_MS);
    return result?.code === 0 ? /\d+\.\d+\.\d+/.exec(result.stdout)?.[0] : undefined;
  }

  async function find(engineId: EngineId): Promise<EngineUpdate[]> {
    try {
      const installed = await installedVersion(engineId);
      if (!installed) return [];
      const latest = await deps.fetchLatest(engineId);
      return isNewer(latest, installed) && settled.get(engineId) !== latest ? [{ engineId, installed, latest }] : [];
    } catch (error) {
      log(`Busca de versão nova (${engineId}): ${error instanceof Error ? error.message : String(error)}`);
      return [];
    }
  }

  async function run(engineId: EngineId): Promise<boolean> {
    const [update] = await find(engineId);
    if (!update) return true;
    const result = await deps.runEngine(engineId, ["update"], UPDATE_TIMEOUT_MS);
    const installed = await installedVersion(engineId);
    if (installed && !isNewer(update.latest, installed)) return true;
    log(`Atualização de ${engineId}: código ${result?.code ?? "nenhum"}, versão ${installed ?? "desconhecida"}.`);
    if (result?.code !== 0 || !installed) return false;
    settled.set(engineId, update.latest);
    return true;
  }

  return {
    list: async (): Promise<EngineUpdate[]> => (await Promise.all([find("claude"), find("codex")])).flat(),
    /** `false`: a CLI não foi atualizada. Pedidos repetidos esperam a mesma atualização. */
    update(engineId: EngineId): Promise<boolean> {
      const current = running.get(engineId) ?? run(engineId).finally(() => running.delete(engineId));
      running.set(engineId, current);
      return current;
    },
  };
}
