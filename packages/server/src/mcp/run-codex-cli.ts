import { execFile, spawn } from "node:child_process";
import { mkdtemp, realpath, rm, stat } from "node:fs/promises";
import { tmpdir } from "node:os";
import { isAbsolute, join, relative, sep } from "node:path";
import { createInterface } from "node:readline";
import { promisify } from "node:util";
import type { createCodexRuntime } from "@tino/agent";

type CodexCli = Parameters<typeof createCodexRuntime>[0]["runCli"];
const supportedVersion = "codex-cli 0.171.0";
const exec = promisify(execFile);

function inside(root: string, path: string): boolean {
  const rel = relative(root, path);
  return rel === "" || (!isAbsolute(rel) && rel !== ".." && !rel.startsWith(`..${sep}`));
}

export async function resolveCodexPilotHome(profile: string, vaultDir: string): Promise<string | null> {
  try {
    const [vault, directory] = await Promise.all([realpath(vaultDir), realpath(profile)]);
    return !inside(vault, directory) && (await stat(directory)).isDirectory() ? directory : null;
  } catch {
    return null;
  }
}

export function codexCli(executable: string, resolveHome: () => Promise<string | null>, vaultDir: string): CodexCli {
  return async ({ args, prompt, token, signal }, onLine) => {
    signal.throwIfAborted();
    const [vault, profileDir, temp] = await Promise.all([realpath(vaultDir), resolveHome(), realpath(tmpdir())]);
    if (!profileDir || inside(vault, temp)) return false;
    const cwd = await mkdtemp(join(temp, "tino-codex-"));
    try {
      // Sem herdar chaves de API, proxy, configurações do motor ou variáveis de outros provedores.
      const env: NodeJS.ProcessEnv = {
        CODEX_HOME: profileDir,
        PATH: process.env.PATH,
        SystemRoot: process.env.SystemRoot,
        WINDIR: process.env.WINDIR,
        TEMP: cwd,
        TMP: cwd,
        TMPDIR: cwd,
      };
      const version = await exec(executable, ["--version"], { cwd, env, signal, timeout: 5000, windowsHide: true });
      if (version.stdout.trim() !== supportedVersion) return false;
      signal.throwIfAborted();
      const child = spawn(executable, args, {
        cwd,
        env: { ...env, TINO_CODEX_MCP_TOKEN: token },
        windowsHide: true,
        stdio: "pipe",
        signal,
        killSignal: "SIGKILL",
      });
      // Os diagnósticos do filho podem conter dados do turno. Nunca gravar stderr ou argumentos.
      child.stderr.resume();
      child.stdin.on("error", () => {});
      const closed = new Promise<number | null>((resolve) => child.once("close", resolve));
      let childError = false;
      child.on("error", () => { childError = true; });
      const lines = createInterface({ input: child.stdout, crlfDelay: Infinity });
      try {
        child.stdin.end(prompt);
        for await (const line of lines) {
          if (line) onLine(line);
        }
        return (await closed) === 0 && !childError;
      } finally {
        if (child.exitCode === null && child.signalCode === null) child.kill("SIGKILL");
        lines.close();
        await closed;
      }
    } finally {
      await rm(cwd, { recursive: true, force: true });
    }
  };
}
