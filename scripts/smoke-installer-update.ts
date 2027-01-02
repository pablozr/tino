import { execFile, spawn } from "node:child_process";
import { createHash } from "node:crypto";
import { once } from "node:events";
import { createReadStream, existsSync, readdirSync } from "node:fs";
import { copyFile, mkdir, readFile, stat, writeFile } from "node:fs/promises";
import { createServer } from "node:http";
import { dirname, join } from "node:path";
import { Transform } from "node:stream";
import { setTimeout as delay } from "node:timers/promises";
import { promisify } from "node:util";
import { z } from "zod";
import { quitTimeoutDetails, writeSmokeCommand } from "./smoke-installer-command.ts";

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

function startApp() {
  const app = spawn(exe, [
    "--hidden",
    "--port", "47821",
    "--tutor", "fake",
    "--data-dir", dataDir,
    "--log-dir", join(testDir, "logs"),
    "--index-file", join(testDir, "index.sqlite"),
    "--engine-preference-dir", join(testDir, "preference"),
    `--user-data-dir=${join(testDir, "electron")}`,
  ], {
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

async function waitOutput(app: ReturnType<typeof startApp>, ready: () => boolean, label: string, timeoutMs = 90_000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (ready()) return;
    if (app.exitCode() !== null) throw new Error(`${label}: Tino exited with code ${app.exitCode()}.\n` + app.output().slice(-3000));
    await delay(200);
  }
  throw new Error(`${label}: timed out. Output:\n` + app.output().slice(-3000));
}

async function sendCommand(command: "check" | "quit") {
  await writeSmokeCommand(testDir, command);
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

  feedMode = "cut";
  const first = startApp();
  try {
    await Promise.race([createStudy(), first.exited.then(() => { throw new Error("Tino exited before saving the study."); })]);
    study.resolve();

    await waitOutput(first, () => feedEvidence.cut.requested && feedEvidence.cut.sent > 0 && feedEvidence.cut.sent < installerSize && /Falha na atualização:/.test(first.output()), "cut download");
    await delay(500);
    if (first.exitCode() !== null) throw new Error("Tino closed after the cut download.");
    if (feedEvidence.cut.sent <= 0 || feedEvidence.cut.sent >= installerSize) throw new Error(`Cut download did not stop midway: ${JSON.stringify(feedEvidence.cut)}.`);
    console.log(`PASS: cut download requested ${installer}, stopped after ${feedEvidence.cut.sent} of ${installerSize} bytes and kept Tino ${beforeVersion} open.`);

    feedMode = "corrupt";
    await sendCommand("check");
    await waitOutput(first, () => feedEvidence.corrupt.requested && feedEvidence.corrupt.sent === installerSize && /ERR_CHECKSUM_MISMATCH|sha512 checksum mismatch|sha512.*mismatch/i.test(first.output()), "corrupt download");
    await delay(500);
    if (first.exitCode() !== null) throw new Error("Tino closed after the corrupt download.");
    console.log(`PASS: corrupt installer with ${installerSize} bytes was rejected by sha512 and kept Tino ${beforeVersion} open.`);

    await sendCommand("quit");
    const quitCode = await Promise.race([
      first.exited,
      delay(45_000, "timeout", { ref: false }).then(() => "timeout" as const),
    ]);
    if (quitCode === "timeout") throw new Error(quitTimeoutDetails(testDir, first.output()));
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
    await Promise.race([installerDownloaded.promise, delay(5_000).then(() => { throw new Error("Installer response did not finish."); })]);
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
