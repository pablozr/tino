import assert from "node:assert/strict";
import { execFile, spawn } from "node:child_process";
import { once } from "node:events";
import { existsSync } from "node:fs";
import { access, cp, mkdir, mkdtempDisposable, readFile, writeFile } from "node:fs/promises";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { promisify } from "node:util";
import { z } from "zod";

const executable = resolve(process.argv[2] ?? "apps/desktop/out/installer/win-unpacked/Tino.exe");
const warningSchema = z.object({
  options: z.object({
    type: z.literal("warning"), title: z.string(), message: z.string(), detail: z.string(),
    buttons: z.tuple([z.string(), z.string()]), defaultId: z.number(), cancelId: z.number(),
  }),
  response: z.number(),
});
const reloadedSchema = z.object({ pid: z.number(), startedAt: z.string() });
const hungRendererSchema = z.object({
  oldPid: z.number().int(), pid: z.number().int(), serverPid: z.number().int(), startedAt: z.string(),
});
const unresponsiveSchema = z.object({ pt: hungRendererSchema, en: hungRendererSchema });

async function seedOfflineVault(root: string) {
  const vault = join(root, "vault");
  const repoVault = join(import.meta.dirname, "..", "packages", "server", "scripts", "fixtures", "vault");
  if (existsSync(join(repoVault, "cursos"))) {
    await cp(repoVault, vault, { recursive: true });
    return;
  }
  // No ensaio de perfil do instalador o script roda numa pasta preparada com apenas cursos/ e node_modules/zod.
  const stagedCursos = join(import.meta.dirname, "cursos");
  if (!existsSync(stagedCursos)) throw new Error("Fixture de estudos não encontrada para o smoke offline.");
  await cp(stagedCursos, join(vault, "cursos"), { recursive: true });
  await writeFile(join(vault, "perfil.md"), "---\nupdatedAt: 2026-11-01\n---\n\nPessoa de exemplo, estuda à noite.\n");
  await writeFile(join(vault, "plano.md"), "---\ncurrentCourse: exemplo\ndailyMinutes: 25\n---\n\nPlano de exemplo.\n");
  await writeFile(join(vault, "progresso.json"), JSON.stringify({
    version: 1,
    lessons: { "exemplo/01-primeira": { completedAt: "2026-11-02T20:00:00.000Z" } },
  }, null, 2) + "\n");
}

async function prepareToday(dir: string, port: number, child: ReturnType<typeof spawn>) {
  const healthSchema = z.object({ pid: z.number(), startedAt: z.string(), index: z.object({ state: z.string() }) });
  const signal = AbortSignal.timeout(35_000);
  while (!(await readFile(join(dir, "server-ready"), "utf8").catch(() => ""))) {
    if (child.exitCode !== null) throw new Error("O app encerrou antes de preparar Hoje.");
    signal.throwIfAborted();
    await delay(100);
  }
  const base = "http://127.0.0.1:" + port;
  const health = async () => healthSchema.parse(await (await fetch(base + "/health", { signal })).json());
  const first = await health();
  console.log("Servidor local pronto", base, first.pid);
  let current = first;
  while (current.index.state !== "ready") {
    await delay(100);
    current = await health();
  }
  const response = await fetch(base + "/api/today/ensure", {
    signal, method: "POST", headers: { "content-type": "application/json" }, body: "{}",
  });
  if (!response.ok) throw new Error("Falha ao preparar Hoje: " + response.status);
  const after = await health();
  if (first.pid !== after.pid || first.startedAt !== after.startedAt) throw new Error("Servidor reiniciado ao preparar Hoje.");
  console.log("Sessão de hoje pronta no mesmo processo", after.pid);
  await writeFile(join(dir, "today-ready"), "ok");
  return { pid: after.pid, startedAt: after.startedAt };
}

function processAlive(pid: number): boolean {
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
}

async function smoke() {
  await access(executable).catch(() => { throw new Error("Tino.exe não encontrado: " + executable); });
  await using fixture = await mkdtempDisposable(join(tmpdir(), "tino-packaged-smoke-"));
  const appData = join(fixture.path, "appdata");
  await Promise.all([mkdir(appData), mkdir(join(fixture.path, "vault"))]);

  const offline = process.argv[3] === "--offline";
  const renderer = process.argv[3] === "--renderer";
  if (offline || renderer) {
    await seedOfflineVault(fixture.path);
    await mkdir(join(fixture.path, "preferences"), { recursive: true });
    await writeFile(join(fixture.path, "preferences", "language.json"), JSON.stringify({ language: "pt" }) + "\n");
  }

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
    env: {
      ...process.env,
      APPDATA: appData,
      LOCALAPPDATA: appData,
      ELECTRON_RUN_AS_NODE: undefined,
      TINO_OFFLINE_SMOKE: offline ? "1" : undefined,
      TINO_RENDERER_SMOKE: renderer ? "1" : undefined,
      ...(offline || renderer ? { TINO_LANGUAGE_CHOICE: "1" } : {}),
    },
    stdio: "ignore",
    windowsHide: true,
  });
  const exited = once(child, "exit");
  const readOutput = (name: string) => readFile(join(fixture.path, name), "utf8").catch(() => "");
  try {
    const server = offline || renderer ? await prepareToday(fixture.path, address.port, child) : undefined;
    const limit = renderer ? 150_000 : 45_000;
    const code = await Promise.race([exited.then(([status]) => status), delay(limit, "timeout", { ref: false })]);
    const [ready, failure, serverLog, offlineOk, reloadedRaw, unresponsiveRaw, warningsRaw] = await Promise.all([
      readOutput("server-ready"), readOutput("server-failed"), readOutput("server.log"), readOutput("offline-ok"),
      readOutput("renderer-reloaded"), readOutput("renderer-unresponsive-reloaded"), readOutput("renderer-warnings.jsonl"),
    ]);
    if (code !== 0 || ready !== "ready" || (offline && offlineOk !== "ok")) {
      const reason = failure || "Servidor empacotado não confirmou /health (saída " + code + ").";
      throw new Error([reason, serverLog.trim()].filter(Boolean).join("\n"));
    }
    if (renderer) {
      assert.ok(server);
      const reloaded = reloadedSchema.parse(JSON.parse(reloadedRaw));
      if (reloaded.pid !== server.pid || reloaded.startedAt !== server.startedAt) {
        throw new Error("Recarregar a tela não manteve o mesmo servidor.");
      }
      const hung = unresponsiveSchema.parse(JSON.parse(unresponsiveRaw));
      for (const [language, record] of Object.entries(hung)) {
        if (record.pid === record.oldPid) throw new Error(`Recarregar a tela travada não trocou o renderer (${language}).`);
        if (record.serverPid !== server.pid || record.startedAt !== server.startedAt) {
          throw new Error(`Recarregar a tela travada não manteve o mesmo servidor (${language}).`);
        }
      }
      const warnings = warningsRaw.trim().split("\n").filter(Boolean).map((line) => warningSchema.parse(JSON.parse(line)));
      assert.deepEqual(warnings, [
        { options: {
          type: "warning", title: "Tino", message: "A tela do Tino parou de funcionar.",
          detail: "Você pode recarregar a tela ou fechar o Tino. Alterações não salvas podem ser perdidas.",
          buttons: ["Recarregar", "Fechar"], defaultId: 0, cancelId: 1,
        }, response: 0 },
        { options: {
          type: "warning", title: "Tino", message: "A tela do Tino não está respondendo.",
          detail: "Você pode recarregar a tela ou fechar o Tino. Alterações não salvas podem ser perdidas.",
          buttons: ["Recarregar", "Fechar"], defaultId: 0, cancelId: 1,
        }, response: 0 },
        { options: {
          type: "warning", title: "Tino", message: "The Tino screen isn't responding.",
          detail: "You can reload the screen or close Tino. Unsaved changes may be lost.",
          buttons: ["Reload", "Close"], defaultId: 0, cancelId: 1,
        }, response: 0 },
        { options: {
          type: "warning", title: "Tino", message: "The Tino screen stopped working.",
          detail: "You can reload the screen or close Tino. Unsaved changes may be lost.",
          buttons: ["Reload", "Close"], defaultId: 0, cancelId: 1,
        }, response: 1 },
      ]);
      const diagnostics = serverLog.split(/\r?\n/).map((line) =>
        /^\S+ renderer (unresponsive|abnormal-exit|killed|crashed|oom|launch-failed|integrity-failure|memory-eviction)$/.exec(line)?.[1]).filter(Boolean);
      assert.deepEqual(diagnostics, ["crashed", "unresponsive", "unresponsive", "crashed"]);
      if (processAlive(server.pid)) throw new Error("O processo do servidor continuou ativo depois que o app fechou.");
      const tasklist = join(process.env.SystemRoot ?? "C:/Windows", "System32", "tasklist.exe");
      let leftover = "";
      for (let attempt = 0; attempt < 25; attempt++) {
        const { stdout } = await promisify(execFile)(tasklist, ["/FI", "IMAGENAME eq Tino.exe", "/FO", "CSV", "/NH"], {
          windowsHide: true, timeout: 5_000,
        });
        leftover = stdout.split(/\r?\n/).filter((line) => /^"Tino\.exe",/i.test(line)).join("\n");
        if (!leftover) break;
        await delay(200);
      }
      if (leftover) throw new Error("Processo do Tino continuou ativo depois que o app fechou:\n" + leftover);
    }
    const running = await fetch("http://127.0.0.1:" + address.port + "/health", { signal: AbortSignal.timeout(1_000) })
      .then(() => true, () => false);
    if (running) throw new Error("O servidor empacotado continuou ativo depois que o app fechou.");
    if (offline) console.log("PASS: Hoje, aula local e aviso de conexão na Conversa sem internet, em português e inglês.");
    if (renderer) console.log("PASS: aviso de tela caída e travada em português e inglês, Recarregar manteve o mesmo servidor, o travamento trocou o renderer e Fechar encerrou o Tino sem processos.");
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
