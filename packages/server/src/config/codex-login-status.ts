import type { EnginesResponse } from "@tino/core";
import { execFile } from "node:child_process";
import { constants } from "node:fs";
import { access, stat } from "node:fs/promises";
import { delimiter, isAbsolute, join } from "node:path";

type LoginStatus = Extract<EnginesResponse["engines"][number], { id: "codex" }>["loginStatus"];
const STATUS_TTL_MS = 5_000;

export async function findCodexOnPath(path: string | undefined, nativeOnly = false): Promise<string | null> {
  const windows = process.platform === "win32";
  const names = windows ? (nativeOnly ? ["codex.exe"] : ["codex.exe", "codex.cmd", "codex.bat", "codex.com"]) : ["codex"];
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

export function createCodexStatusReader(getPath: () => string | undefined) {
  let expiresAt = 0;
  let snapshot: Promise<{ installed: boolean; loginStatus: LoginStatus }> | undefined;
  return () => {
    if (!snapshot || Date.now() >= expiresAt) {
      expiresAt = Infinity;
      snapshot = (async () => {
        const executable = await findCodexOnPath(getPath());
        const loginStatus = executable ? await readCodexLoginStatus(executable) : "unknown";
        return { installed: executable !== null, loginStatus };
      })().finally(() => {
        expiresAt = Date.now() + STATUS_TTL_MS;
      });
    }
    return snapshot;
  };
}

export async function readCodexLoginStatus(executable: string, timeout = 2_000): Promise<LoginStatus> {
  // Preserve os locais de instalação e do perfil. Não encaminhe chaves ou tokens pelo ambiente.
  const allowed = /^(PATH|PATHEXT|SYSTEMROOT|USERPROFILE|HOME|LOCALAPPDATA|APPDATA|TEMP|TMP|CODEX_HOME)$/i;
  const env = Object.fromEntries(Object.entries(process.env).filter(([key]) => allowed.test(key)));
  const windows = process.platform === "win32";
  const systemRoot = windows ? Object.entries(env).find(([key]) => key.toUpperCase() === "SYSTEMROOT")?.[1] : undefined;
  const systemBin = systemRoot && /^[a-z]:[\\/]/i.test(systemRoot) ? join(systemRoot, "System32") : undefined;
  if (windows && !systemBin) return "unknown";
  const batch = windows && /\.(cmd|bat)$/i.test(executable);
  let command = executable;
  let args = ["login", "status"];
  if (batch && systemBin) {
    if (/["%!\r\n^&|<>]/.test(executable)) return "unknown";
    command = join(systemBin, "cmd.exe");
    // O shim do npm no Windows precisa do cmd. Nenhum dado da requisição entra no comando.
    args = ["/d", "/v:off", "/s", "/c", `""${executable}" login status"`];
  }

  return new Promise<LoginStatus>((resolve) => {
    let timedOut = false;
    const child = execFile(command, args, {
      env,
      timeout: windows ? 0 : timeout,
      maxBuffer: 4_096,
      windowsHide: true,
      windowsVerbatimArguments: batch,
    }, (error, stdout, stderr) => {
      clearTimeout(deadline);
      if (timedOut) return;
      // A CLI também usa exit 1 para erros de leitura. Só confirme estados conhecidos.
      const lines = [stdout.trim(), stderr.trim()].filter(Boolean);
      if (lines.length === 1) {
        if (!error && lines[0] === "Logged in using ChatGPT") return resolve("logged_in");
        if (error?.code === 1 && lines[0] === "Not logged in") return resolve("not_logged_in");
      }
      resolve("unknown");
    });
    const deadline = systemBin ? setTimeout(() => {
      timedOut = true;
      if (!child.pid || child.exitCode !== null) return resolve("unknown");
      // Encerre a árvore enquanto o cmd ainda é pai do shim Node.
      execFile(join(systemBin, "taskkill.exe"), ["/pid", String(child.pid), "/t", "/f"], {
        env, timeout: 3_000, windowsHide: true,
      }, (error) => {
        if (error && child.exitCode === null) child.kill();
        resolve("unknown");
      });
    }, timeout) : undefined;
    child.stdin?.end();
  });
}
