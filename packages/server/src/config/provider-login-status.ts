import type { EnginesResponse } from "@tino/core";
import { execFile } from "node:child_process";
import { constants } from "node:fs";
import { access, stat } from "node:fs/promises";
import { delimiter, isAbsolute, join } from "node:path";
import { z } from "zod";

type LoginStatus = EnginesResponse["engines"][number]["loginStatus"];
type CommandResult = { code: number; stdout: string; stderr: string };
const STATUS_TTL_MS = 5_000;

export async function findOnPath(provider: "claude" | "codex", path: string | undefined, nativeOnly = false): Promise<string | null> {
  const windows = process.platform === "win32";
  const names = !windows ? [provider] : nativeOnly
    ? [`${provider}.exe`]
    : [`${provider}.exe`, `${provider}.cmd`, `${provider}.bat`, `${provider}.com`];
  for (const entry of (path ?? "").split(delimiter)) {
    const directory = windows ? entry.replace(/^"(.*)"$/, "$1") : entry;
    // Ignore entradas relativas e caminhos UNC no PATH.
    if (!isAbsolute(directory) || (windows && !/^[a-z]:[\\/]/i.test(directory))) continue;
    for (const name of names) {
      const candidate = join(directory, name);
      try {
        if (!(await stat(candidate)).isFile()) continue;
        await access(candidate, constants.X_OK);
        return candidate;
      } catch {
        // Candidato ausente ou inacessível. Continue procurando no PATH.
      }
    }
  }
  return null;
}

export function createProviderStatusReader(
  provider: "claude" | "codex",
  getPath: () => string | undefined,
  resolveCodexHome?: () => Promise<string | null>,
) {
  let expiresAt = 0;
  let snapshot: Promise<{ installed: boolean; loginStatus: LoginStatus }> | undefined;
  // `fresh`: "Conferir login" pede uma leitura nova, sem esperar o fim do cache (card 249).
  return (fresh = false) => {
    if (!snapshot || Date.now() >= expiresAt || (fresh && expiresAt !== Infinity)) {
      expiresAt = Infinity;
      snapshot = (async () => {
        const executable = await findOnPath(provider, getPath());
        if (!executable) return { installed: false, loginStatus: "unknown" } as const;
        if (provider === "claude") return { installed: true, loginStatus: await readClaudeLoginStatus(executable) };
        const codexHome = await resolveCodexHome?.();
        const loginStatus = codexHome === null ? "unknown" : await readCodexLoginStatus(executable, undefined, codexHome);
        return { installed: true, loginStatus };
      })().finally(() => {
        expiresAt = Date.now() + STATUS_TTL_MS;
      });
    }
    return snapshot;
  };
}

export async function readCodexLoginStatus(executable: string, timeout = 2_000, codexHome?: string): Promise<LoginStatus> {
  const result = await runStatus(executable, ["login", "status"], "CODEX_HOME", timeout, codexHome);
  if (!result) return "unknown";
  // A CLI também usa exit 1 para erros de leitura. Só confirme estados conhecidos.
  const lines = [result.stdout.trim(), result.stderr.trim()].filter(Boolean);
  if (lines.length === 1) {
    if (result.code === 0 && lines[0] === "Logged in using ChatGPT") return "logged_in";
    if (result.code === 1 && lines[0] === "Not logged in") return "not_logged_in";
  }
  return "unknown";
}

const claudeStatusSchema = z.object({ loggedIn: z.boolean(), authMethod: z.string() });

export async function readClaudeLoginStatus(executable: string, timeout = 2_000): Promise<LoginStatus> {
  const result = await runStatus(executable, ["auth", "status"], "CLAUDE_CONFIG_DIR", timeout);
  if (!result) return "unknown";
  try {
    const status = claudeStatusSchema.safeParse(JSON.parse(result.stdout));
    if (status.success && result.code === 0 && status.data.loggedIn && status.data.authMethod === "claude.ai") return "logged_in";
    if (status.success && result.code === 1 && !status.data.loggedIn && status.data.authMethod === "none") return "not_logged_in";
  } catch {
    // Uma saída que não seja o JSON de status não confirma a sessão.
  }
  return "unknown";
}

async function runStatus(
  executable: string,
  statusArgs: ["auth" | "login", "status"],
  configVar: "CODEX_HOME" | "CLAUDE_CONFIG_DIR",
  timeout: number,
  configDir?: string,
): Promise<CommandResult | undefined> {
  // Preserve os locais de instalação e do perfil. Não encaminhe chaves ou tokens pelo ambiente.
  const allowed = /^(PATH|PATHEXT|SYSTEMROOT|USERPROFILE|HOME|LOCALAPPDATA|APPDATA|TEMP|TMP)$/i;
  const env = Object.fromEntries(Object.keys(process.env)
    .filter((key) => allowed.test(key) || (configDir === undefined && key.toUpperCase() === configVar))
    .map((key) => [key, process.env[key]]));
  if (configDir !== undefined) env[configVar] = configDir;
  return runCli(executable, statusArgs, { env, timeout, maxBuffer: 4_096 });
}

/** Roda a CLI com argumentos fixos do código. Sem resposta a tempo, encerra a árvore e devolve `undefined`. */
export async function runCli(
  executable: string,
  cliArgs: string[],
  { env, timeout, maxBuffer }: { env: NodeJS.ProcessEnv; timeout: number; maxBuffer: number },
): Promise<CommandResult | undefined> {
  const windows = process.platform === "win32";
  const systemRoot = windows ? Object.entries(env).find(([key]) => key.toUpperCase() === "SYSTEMROOT")?.[1] : undefined;
  const systemBin = systemRoot && /^[a-z]:[\\/]/i.test(systemRoot) ? join(systemRoot, "System32") : undefined;
  if (windows && !systemBin) return undefined;
  const batch = windows && /\.(cmd|bat)$/i.test(executable);
  let command = executable;
  let args = cliArgs;
  if (batch && systemBin) {
    if (/["%!\r\n^&|<>]/.test(executable)) return undefined;
    command = join(systemBin, "cmd.exe");
    // O shim do npm no Windows precisa do cmd. Nenhum dado da requisição entra no comando.
    args = ["/d", "/v:off", "/s", "/c", `""${executable}" ${cliArgs.join(" ")}"`];
  }

  return new Promise<CommandResult | undefined>((resolve) => {
    let timedOut = false;
    const child = execFile(command, args, {
      env,
      timeout: windows ? 0 : timeout,
      maxBuffer,
      windowsHide: true,
      windowsVerbatimArguments: batch,
    }, (error, stdout, stderr) => {
      clearTimeout(deadline);
      if (timedOut) return;
      const code = error ? error.code : 0;
      resolve(typeof code === "number" && !error?.killed ? { code, stdout, stderr } : undefined);
    });
    const deadline = systemBin ? setTimeout(() => {
      timedOut = true;
      if (!child.pid || child.exitCode !== null) return resolve(undefined);
      // Encerre a árvore enquanto o cmd ainda é pai do shim Node.
      execFile(join(systemBin, "taskkill.exe"), ["/pid", String(child.pid), "/t", "/f"], {
        env, timeout: 3_000, windowsHide: true,
      }, (error) => {
        if (error && child.exitCode === null) child.kill();
        resolve(undefined);
      });
    }, timeout) : undefined;
    child.stdin?.end();
  });
}
