import { execFile, spawn } from "node:child_process";
import { createHash } from "node:crypto";
import { once } from "node:events";
import { createReadStream, existsSync, readdirSync } from "node:fs";
import { copyFile, mkdir, readFile, stat, writeFile } from "node:fs/promises";
import { createServer } from "node:http";
import { createServer as createNetServer } from "node:net";
import { dirname, join } from "node:path";
import { Transform } from "node:stream";
import { setTimeout as delay } from "node:timers/promises";
import { promisify } from "node:util";
import { z } from "zod";

if (process.platform !== "win32" || process.env.GITHUB_ACTIONS !== "true" || process.env.RUNNER_ENVIRONMENT !== "github-hosted") {
  throw new Error("Run the installed update smoke only on a GitHub-hosted Windows runner.");
}

const [exe, feedDir, version, dataDir, testDir] = z.tuple([
  z.string().min(1), z.string().min(1), z.string().regex(/^\d+\.\d+\.\d+$/), z.string().min(1), z.string().min(1),
]).parse(process.argv.slice(2));

const installer = `Tino-Setup-${version}.exe`;
const files = new Map<string, { path: string; size: number; type: string }>();
for (const [name, type] of [["latest.yml", "text/yaml"], [installer, "application/octet-stream"], [`${installer}.blockmap`, "application/octet-stream"]] as const) {
  const path = join(feedDir, name);
  files.set(`/${name}`, { path, size: (await stat(path)).size, type });
}
const installerSize = files.get(`/${installer}`)!.size;
const CUT_BYTES = Math.min(8 * 1024 * 1024, Math.max(1, installerSize - 1));
const CORRUPT_OFFSET = Math.min(5_000_000, Math.max(0, installerSize - 64));
const CORRUPT_BYTES = Math.min(64, installerSize);

type FeedMode = "cut" | "corrupt" | "good";
let feedMode: FeedMode = "cut";
const feedEvidence = {
  cut: { requested: false, sent: 0 },
  corrupt: { requested: false, sent: 0 },
  good: { requested: false },
};
const profile = join(testDir, "profile");
await mkdir(profile, { recursive: true });
const installerDownloaded = Promise.withResolvers<void>();
let goodDownloaded = false;
const study = Promise.withResolvers<void>();

async function createStudy() {
  const base = "http://127.0.0.1:47821";
  const signal = AbortSignal.timeout(45_000);
  const health = z.object({
    app: z.literal("tino"),
    vaultHash: z.literal(createHash("sha256").update(dataDir).digest("hex").slice(0, 12)),
    index: z.object({ state: z.string() }),
  });
  while (true) {
    signal.throwIfAborted();
    const response = await fetch(base + "/health", { signal }).catch(() => null);
    if (response?.ok && health.parse(await response.json()).index.state === "ready") break;
    await delay(250);
  }
  const post = async (path: string, body: object) => {
    const response = await fetch(base + path, {
      method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body), signal,
    });
    if (!response.ok) throw new Error(`${path} returned ${response.status}`);
    return response.text();
  };
  await post("/api/courses/exemplo/trail/build", {});
  const chat = await post("/api/chat", { message: "Explique funções puras.", context: { courseId: "exemplo" } });
  const event = z.object({ type: z.string(), text: z.string().optional() });
  const events = chat.trim().split("\n").map((line) => event.parse(JSON.parse(line)));
  if (events.at(-1)?.type !== "done" || !events.some((e) => e.type === "text" && e.text?.includes("Modo de teste"))) {
    throw new Error("Expected a completed study conversation with the fake tutor.");
  }
  await copyFile(join(dataDir, "conversas", "cursos", "exemplo.jsonl"), join(testDir, "conversation.snapshot"));
  console.log("PASS: opened installed Tino, built a study trail and saved a fake tutor conversation.");
}

const feed = createServer(async (request, response) => {
  // electron-updater adds a noCache query parameter to the manifest request.
  const pathname = request.url?.split("?", 1)[0];
  const file = pathname ? files.get(pathname) : undefined;
  if (!file || request.method !== "GET") {
    response.writeHead(404).end();
    return;
  }
  // Finish the study before serving update files; failed downloads must not disturb the installed app.
  await study.promise;
  if (response.destroyed) return;
  if (pathname === `/${installer}`) {
    const mode = feedMode;
    if (mode === "cut") {
      feedEvidence.cut.requested = true;
      response.writeHead(200, { "content-type": file.type, "content-length": file.size });
      const stream = createReadStream(file.path, { start: 0, end: CUT_BYTES - 1 });
      stream.on("data", (chunk) => {
        const bytes = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
        feedEvidence.cut.sent += bytes.length;
        response.write(bytes);
      });
      stream.once("error", () => response.destroy());
      stream.once("end", () => setTimeout(() => { response.destroy(); response.socket?.destroy(); }, 300));
      response.once("close", () => stream.destroy());
      return;
    }
    if (mode === "corrupt") {
      feedEvidence.corrupt.requested = true;
      response.writeHead(200, { "content-type": file.type, "content-length": file.size });
      let position = 0;
      const corrupt = new Transform({
        transform(chunk: Buffer, _encoding, callback) {
          for (let index = 0; index < chunk.length; index += 1) {
            const offset = position + index;
            if (offset >= CORRUPT_OFFSET && offset < CORRUPT_OFFSET + CORRUPT_BYTES) chunk[index] = chunk[index]! ^ 0xff;
          }
          position += chunk.length;
          feedEvidence.corrupt.sent = position;
          callback(null, chunk);
        },
      });
      const stream = createReadStream(file.path);
      stream.once("error", (error) => corrupt.destroy(error));
      corrupt.once("error", () => response.destroy());
      response.once("close", () => { corrupt.destroy(); stream.destroy(); });
      stream.pipe(corrupt).pipe(response);
      return;
    }
    feedEvidence.good.requested = true;
  }
  const stream = createReadStream(file.path);
  stream.once("error", () => response.destroy());
  response.once("close", () => stream.destroy());
  if (pathname === `/${installer}`) {
    response.once("finish", () => {
      goodDownloaded = true;
      installerDownloaded.resolve();
    });
  }
  response.writeHead(200, { "content-type": file.type, "content-length": file.size });
  stream.pipe(response);
});

async function freePort(): Promise<number> {
  const server = createNetServer();
  await new Promise<void>((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", () => resolve());
  });
  const address = server.address();
  await new Promise<void>((resolve) => server.close(() => resolve()));
  if (!address || typeof address === "string") throw new Error("Could not reserve an inspector port.");
  return address.port;
}

function startApp(inspectPort?: number) {
  const args = [
    ...(inspectPort === undefined ? [] : [`--inspect=127.0.0.1:${inspectPort}`]),
    "--hidden",
    "--port", "47821",
    "--tutor", "fake",
    "--data-dir", dataDir,
    "--log-dir", join(testDir, "logs"),
    "--index-file", join(testDir, "index.sqlite"),
    "--engine-preference-dir", join(testDir, "preference"),
  ];
  const app = spawn(exe, args, {
    cwd: testDir,
    env: { ...process.env, APPDATA: profile, LOCALAPPDATA: profile, TINO_UPDATE_SMOKE: "1" },
    stdio: ["ignore", "pipe", "pipe"],
    windowsHide: true,
  });
  let output = "";
  let code: number | null = null;
  app.stdout.on("data", (chunk) => { output += String(chunk); process.stdout.write(chunk); });
  app.stderr.on("data", (chunk) => { output += String(chunk); process.stderr.write(chunk); });
  const exited = new Promise<number>((resolve, reject) => {
    app.once("exit", (status) => { code = status ?? 1; resolve(code); });
    app.once("error", reject);
  });
  void exited.catch(() => {});
  return {
    exited,
    exitCode: () => code ?? app.exitCode,
    output: () => output,
    kill: () => { if (app.exitCode === null && app.signalCode === null) app.kill(); },
  };
}

async function connectInspector(port: number, app: ReturnType<typeof startApp>) {
  let socket: WebSocket | undefined;
  for (let attempt = 0; attempt < 80 && !socket; attempt += 1) {
    if (app.exitCode() !== null) throw new Error("Tino exited before the inspector was ready.\n" + app.output().slice(-2000));
    const targets = await fetch(`http://127.0.0.1:${port}/json`).then((response) => response.json() as Promise<Array<{ webSocketDebuggerUrl?: string }>>).catch(() => null);
    const target = targets?.find((item) => item.webSocketDebuggerUrl);
    if (target?.webSocketDebuggerUrl) {
      socket = new WebSocket(target.webSocketDebuggerUrl);
      await new Promise<void>((resolve, reject) => {
        socket!.addEventListener("open", () => resolve(), { once: true });
        socket!.addEventListener("error", () => reject(new Error("Could not open the inspector WebSocket.")), { once: true });
      });
      break;
    }
    await delay(250);
  }
  if (!socket) throw new Error("Tino inspector did not start in time.\n" + app.output().slice(-2000));
  const open = socket;
  let nextId = 0;
  const pending = new Map<number, { resolve: (value: unknown) => void; reject: (error: Error) => void; timer: NodeJS.Timeout }>();
  open.addEventListener("message", (event) => {
    const reply = JSON.parse(String(event.data)) as { id?: number; result?: { result?: { value?: unknown }; exceptionDetails?: unknown }; error?: unknown };
    if (reply.id === undefined) return;
    const waiter = pending.get(reply.id);
    if (!waiter) return;
    pending.delete(reply.id);
    clearTimeout(waiter.timer);
    if (reply.error !== undefined || reply.result?.exceptionDetails !== undefined) waiter.reject(new Error("Inspector: " + JSON.stringify(reply).slice(0, 600)));
    else waiter.resolve(reply.result?.result?.value);
  });
  function evaluate(expression: string): Promise<unknown> {
    const id = ++nextId;
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        pending.delete(id);
        reject(new Error("Inspector timed out: " + expression.slice(0, 180)));
      }, 90_000);
      pending.set(id, { resolve, reject, timer });
      open.send(JSON.stringify({ id, method: "Runtime.evaluate", params: { expression, awaitPromise: true, returnByValue: true } }));
    });
  }
  await evaluate('globalThis.E = process.mainModule.require("electron"); true');
  const page = (script: string) => evaluate(`E.BrowserWindow.getAllWindows()[0].webContents.executeJavaScript(${JSON.stringify(script)}, true)`);
  let loaded = false;
  for (let attempt = 0; attempt < 120 && !loaded; attempt += 1) {
    if (app.exitCode() !== null) throw new Error("Tino exited before opening the update page.\n" + app.output().slice(-2000));
    loaded = await page('location.protocol === "app:" && !!window.tinoUpdate').then((value) => value === true).catch(() => false);
    if (!loaded) await delay(250);
  }
  if (!loaded) throw new Error("The window did not load the update page in time.\n" + app.output().slice(-2000));
  async function waitSettled(): Promise<string> {
    const deadline = Date.now() + 90_000;
    let last: unknown;
    while (Date.now() < deadline) {
      if (app.exitCode() !== null) throw new Error("Tino closed during an update check.\n" + app.output().slice(-2000));
      last = await page("window.tinoUpdate.getStatus()").catch(() => null);
      const state = (last as { state?: string } | null)?.state;
      if (state && state !== "idle" && state !== "downloading") return state;
      await delay(250);
    }
    throw new Error("Timed out waiting for the update check: " + JSON.stringify(last));
  }
  async function waitOutput(pattern: RegExp): Promise<void> {
    const deadline = Date.now() + 15_000;
    while (Date.now() < deadline) {
      if (pattern.test(app.output())) return;
      await delay(200);
    }
    throw new Error("Expected update error matching " + pattern + ". Output:\n" + app.output().slice(-3000));
  }
  return {
    checkForUpdates: () => page("window.tinoUpdate.checkForUpdates()") as Promise<{ state?: string } | undefined>,
    waitSettled,
    waitOutput,
    quit: async () => {
      await page('location.hash = "#/configuracoes"; true').catch(() => {});
      await delay(500);
      await evaluate("setTimeout(() => E.app.quit(), 500); true").catch(() => {});
      open.close();
      return await Promise.race([
        app.exited,
        delay(45_000, "timeout", { ref: false }).then(() => { throw new Error("Tino did not close after quit."); }),
      ]);
    },
    close: () => { if (open.readyState === WebSocket.OPEN) open.close(); },
  };
}

const execFileAsync = promisify(execFile);
async function installedVersion(): Promise<string> {
  const script = "$e = Get-ItemProperty -Path 'HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\*' | Where-Object { $_.DisplayName -eq 'Tino' -or $_.DisplayName -eq ('Tino ' + $_.DisplayVersion) }; if (@($e).Count -ne 1) { Write-Error 'Expected one Tino uninstall entry'; exit 2 }; $e.DisplayVersion";
  const { stdout } = await execFileAsync("powershell.exe", ["-NoProfile", "-NonInteractive", "-Command", script], { windowsHide: true, timeout: 20_000 });
  const value = stdout.trim();
  if (!/^\d+\.\d+\.\d+$/.test(value)) throw new Error("Could not read the installed Tino version from the registry: " + JSON.stringify(value));
  return value;
}

function cachedInstallers(): string[] {
  if (!existsSync(profile)) return [];
  return readdirSync(profile, { recursive: true }).map(String).filter((relative) =>
    relative.endsWith(installer) && !relative.split(/[\\/]/).some((part) => part.startsWith("temp-")));
}

try {
  const beforeVersion = await installedVersion();
  if (beforeVersion === version) throw new Error(`Expected installed Tino ${beforeVersion} to be older than ${version}.`);
  await once(feed.listen(0, "127.0.0.1"), "listening");
  const address = feed.address();
  if (!address || typeof address === "string") throw new Error("Could not get the test feed address.");
  await writeFile(
    join(dirname(exe), "resources", "app-update.yml"),
    `provider: generic\nurl: http://127.0.0.1:${address.port}/\nupdaterCacheDirName: tino-installer-update-smoke\n`,
  );

  const inspectPort = await freePort();
  feedMode = "cut";
  const first = startApp(inspectPort);
  const inspector = await connectInspector(inspectPort, first);
  try {
    await Promise.race([createStudy(), first.exited.then(() => { throw new Error("Tino exited before saving the study."); })]);
    study.resolve();

    const cutState = await inspector.waitSettled();
    if (cutState !== "error") throw new Error(`Cut download should end in error, got ${cutState}.`);
    if (!feedEvidence.cut.requested || feedEvidence.cut.sent <= 0 || feedEvidence.cut.sent >= installerSize) {
      throw new Error(`Cut download did not hit the installer midway: ${JSON.stringify(feedEvidence.cut)}.`);
    }
    if (first.exitCode() !== null) throw new Error("Tino closed after the cut download.");
    console.log(`PASS: cut download requested ${installer}, stopped after ${feedEvidence.cut.sent} of ${installerSize} bytes and kept Tino ${beforeVersion} open.`);

    feedMode = "corrupt";
    const corruptResult = await inspector.checkForUpdates();
    if (corruptResult?.state !== "error") throw new Error("Corrupt installer should return error, got " + JSON.stringify(corruptResult));
    if ((await inspector.waitSettled()) !== "error") throw new Error("Corrupt installer should stay in error.");
    await inspector.waitOutput(/ERR_CHECKSUM_MISMATCH|sha512 checksum mismatch|sha512.*mismatch/i);
    if (!feedEvidence.corrupt.requested || feedEvidence.corrupt.sent !== installerSize) {
      throw new Error(`Corrupt installer was not downloaded to the end with the same size: ${JSON.stringify(feedEvidence.corrupt)}.`);
    }
    if (first.exitCode() !== null) throw new Error("Tino closed after the corrupt download.");
    console.log(`PASS: corrupt installer with ${installerSize} bytes was rejected by sha512 and kept Tino ${beforeVersion} open.`);

    const quitCode = await inspector.quit();
    const traceBeforeGood = await readFile(join(testDir, "update-events.log"), "utf8").catch(() => "");
    if (quitCode !== 0) throw new Error(`Tino exited with code ${quitCode} after failed downloads.`);
    if (traceBeforeGood.includes(`downloaded ${version}`) || traceBeforeGood.includes("installing")) {
      throw new Error("A failed download was reported as ready or started installation:\n" + traceBeforeGood);
    }
    if (await installedVersion() !== beforeVersion) throw new Error(`Installed version changed after failed downloads: ${await installedVersion()}.`);
    const leftBehind = cachedInstallers();
    if (leftBehind.length > 0) throw new Error("Installer left ready in the updater cache after failures: " + leftBehind.join(", "));
    const snapshot = await readFile(join(testDir, "conversation.snapshot"));
    const conversation = await readFile(join(dataDir, "conversas", "cursos", "exemplo.jsonl"));
    if (!snapshot.equals(conversation)) throw new Error("Study conversation changed during failed downloads.");
    console.log(`PASS: closing after failed downloads installed nothing and kept Tino ${beforeVersion} and the study data (negative control).`);
  } finally {
    inspector.close();
    first.kill();
  }

  feedMode = "good";
  const second = startApp();
  try {
    const code = await Promise.race([
      second.exited,
      delay(180_000, "timeout", { ref: false }).then(() => "timeout"),
    ]);
    if (code !== 0 || !goodDownloaded) {
      throw new Error(`Recovery download failed: exit ${String(code)}, installer downloaded: ${goodDownloaded}.\n` + second.output().slice(-3000));
    }
    await installerDownloaded.promise;
    const trace = await readFile(join(testDir, "update-events.log"), "utf8");
    console.log("Updater events:\n" + trace);
    const lines = trace.trimEnd().split("\n");
    z.tuple([
      z.literal(`available ${version}`),
      z.literal(`downloaded ${version}`),
      z.literal("quitting"),
      z.literal("installing"),
    ]).parse(lines.slice(-4));
    console.log("Feed evidence:", JSON.stringify(feedEvidence));
    console.log(`PASS: detected Tino ${version} from the local feed on the next check.`);
    console.log(`PASS: recovery downloaded ${installer} on the next check without waiting four hours, before quitting.`);
    console.log("PASS: started installation on quit.");
  } finally {
    second.kill();
  }
} finally {
  feed.closeAllConnections();
  feed.close();
}
