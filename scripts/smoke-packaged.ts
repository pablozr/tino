import { execFile, spawn } from "node:child_process";
import { once } from "node:events";
import { access, mkdir, mkdtempDisposable, readFile } from "node:fs/promises";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { promisify } from "node:util";

const executable = resolve(process.argv[2] ?? "apps/desktop/out/installer/win-unpacked/Tino.exe");

async function smoke() {
  await access(executable).catch(() => { throw new Error("Tino.exe não encontrado: " + executable); });
  await using fixture = await mkdtempDisposable(join(tmpdir(), "tino-packaged-smoke-"));
  const appData = join(fixture.path, "appdata");
  await Promise.all([mkdir(appData), mkdir(join(fixture.path, "vault"))]);

  const listener = createServer();
  listener.listen(0, "127.0.0.1");
  await once(listener, "listening");
  const address = listener.address();
  await new Promise<void>((accept, reject) => listener.close((error) => error ? reject(error) : accept()));
  if (!address || typeof address === "string") throw new Error("Porta local de teste indisponível.");

  const child = spawn(executable, [
    "--hidden", "--port", String(address.port), "--packaged-smoke=" + fixture.path,
  ], {
    cwd: fixture.path,
    env: { ...process.env, APPDATA: appData, LOCALAPPDATA: appData, ELECTRON_RUN_AS_NODE: undefined },
    stdio: "ignore",
    windowsHide: true,
  });
  const exited = once(child, "exit");
  const readOutput = (name: string) => readFile(join(fixture.path, name), "utf8").catch(() => "");
  try {
    const code = await Promise.race([exited.then(([status]) => status), delay(45_000, "timeout", { ref: false })]);
    const [ready, failure, serverLog] = await Promise.all([
      readOutput("server-ready"), readOutput("server-failed"), readOutput("server.log"),
    ]);
    if (code !== 0 || ready !== "ready") {
      const reason = failure || "Servidor empacotado não confirmou /health (saída " + code + ").";
      throw new Error([reason, serverLog.trim()].filter(Boolean).join("\n"));
    }
    const running = await fetch("http://127.0.0.1:" + address.port + "/health", { signal: AbortSignal.timeout(1_000) })
      .then(() => true, () => false);
    if (running) throw new Error("O servidor empacotado continuou ativo depois que o app fechou.");
    console.log("Smoke empacotado ok: /health respondeu e o app encerrou o servidor.");
  } finally {
    if (child.pid && child.exitCode === null && child.signalCode === null) {
      const taskkill = join(process.env.SystemRoot ?? "C:/Windows", "System32", "taskkill.exe");
      await promisify(execFile)(taskkill, ["/pid", String(child.pid), "/t", "/f"], { windowsHide: true, timeout: 5_000 });
      await exited;
    }
  }
}

try {
  await smoke();
} catch (error) {
  console.error("Falha no smoke empacotado: " + (error instanceof Error ? error.message : String(error)));
  process.exitCode = 1;
}