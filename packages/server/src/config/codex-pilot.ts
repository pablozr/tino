import { mkdir, realpath, stat } from "node:fs/promises";
import { dirname, join } from "node:path";
import { isInside, resolveLocalPath } from "./local-path.ts";

/** Perfil isolado do piloto Codex ao lado do arquivo de preferência de motor. */
export function codexPilotProfile(enginePreferenceFile: string): string {
  return join(dirname(enginePreferenceFile), "codex-pilot");
}

/** Comando de uma linha para o PowerShell de login no perfil do piloto. */
export function codexPilotLoginCommand(profile: string): string {
  return `$env:CODEX_HOME = '${profile.replace(/'/g, "''")}'; codex login`;
}

/** Cria a pasta do perfil fora do cofre, resolvendo links, e devolve o caminho real; `null` se não for segura. */
export async function ensureCodexPilotHome(profile: string, vaultDir: string): Promise<string | null> {
  try {
    const [vault, target] = await Promise.all([resolveLocalPath(vaultDir), resolveLocalPath(profile)]);
    if (isInside(vault, target)) return null;
    await mkdir(target, { recursive: true, mode: 0o700 });
    const directory = await realpath(target);
    return !isInside(vault, directory) && (await stat(directory)).isDirectory() ? directory : null;
  } catch {
    return null;
  }
}
