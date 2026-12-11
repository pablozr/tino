import type { EnginesResponse } from "@tino/core";
import { execFile } from "node:child_process";
import { constants } from "node:fs";
import { access, stat } from "node:fs/promises";
import { delimiter, isAbsolute, join } from "node:path";

type LoginStatus = Extract<EnginesResponse["engines"][number], { id: "codex" }>["loginStatus"];

export async function findCodexOnPath(path: string | undefined): Promise<string | null> {
  const windows = process.platform === "win32";
  const names = windows ? ["codex.exe", "codex.cmd", "codex.bat", "codex.com"] : ["codex"];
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

export async function readCodexLoginStatus(executable: string, timeout = 2_000): Promise<LoginStatus> {
  // Preserve os locais de instalação e do perfil. Não encaminhe chaves ou tokens pelo ambiente.
  const allowed = /^(PATH|PATHEXT|SYSTEMROOT|USERPROFILE|HOME|LOCALAPPDATA|APPDATA|TEMP|TMP|CODEX_HOME)$/i;
  const env = Object.fromEntries(Object.entries(process.env).filter(([key]) => allowed.test(key)));
  const batch = process.platform === "win32" && /\.(cmd|bat)$/i.test(executable);
  let command = executable;
  let args = ["login", "status"];
  if (batch) {
    const systemRoot = Object.entries(env).find(([key]) => key.toUpperCase() === "SYSTEMROOT")?.[1];
    if (!systemRoot || !isAbsolute(systemRoot) || /["%!\r\n^&|<>]/.test(executable)) return "unknown";
    command = join(systemRoot, "System32", "cmd.exe");
    // O shim do npm no Windows precisa do cmd. Nenhum dado da requisição entra no comando.
    args = ["/d", "/v:off", "/s", "/c", `""${executable}" login status"`];
  }

  return new Promise<LoginStatus>((resolve) => {
    const child = execFile(command, args, {
      env,
      timeout,
      maxBuffer: 4_096,
      windowsHide: true,
      windowsVerbatimArguments: batch,
    }, (error, stdout, stderr) => {
      // A CLI também usa exit 1 para erros de leitura. Só confirme estados conhecidos.
      const lines = [stdout.trim(), stderr.trim()].filter(Boolean);
      if (lines.length === 1) {
        if (!error && lines[0] === "Logged in using ChatGPT") return resolve("logged_in");
        if (error?.code === 1 && lines[0] === "Not logged in") return resolve("not_logged_in");
      }
      resolve("unknown");
    });
    child.stdin?.end();
  });
}
