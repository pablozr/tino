import assert from "node:assert/strict";
import { execFile, spawn } from "node:child_process";
import { once } from "node:events";
import { existsSync } from "node:fs";
import { mkdir, mkdtemp, readFile, readdir, rm, writeFile } from "node:fs/promises";
import { createServer } from "node:http";
import { createServer as createNetServer, type AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { promisify } from "node:util";
import { z } from "zod";
import { quitTimeoutDetails, writeSmokeCommand } from "./smoke-installer-command.ts";

if (process.platform !== "win32") throw new Error("O ensaio do zip portátil só roda no Windows.");

const repoRoot = resolve(import.meta.dirname, "..");
const desktopDir = join(repoRoot, "apps", "desktop");
const currentVersion = z.object({ version: z.string().regex(/^\d+\.\d+\.\d+$/) })
  .parse(JSON.parse(await readFile(join(desktopDir, "package.json"), "utf8"))).version;
const upgradeVersion = currentVersion.replace(/(\d+)$/, (patch) => String(Number(patch) + 1));
const zipPath = resolve(process.argv[2] ?? join(desktopDir, "out", "installer", `Tino-${currentVersion}-win.zip`));
assert.ok(existsSync(zipPath), `Zip portátil não encontrado: ${zipPath}`);
const releaseUrl = "https://github.com/pablozr/tino/releases/latest";
const updaterCache = "tino-portable-update-smoke";
let appDir = "";

async function freePort(): Promise<number> {
  const server = createNetServer();
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const port = (server.address() as AddressInfo).port;
  await new Promise<void>((accept, reject) => server.close((error) => error ? reject(error) : accept()));
  return port;
}

const updateConfigSchema = z.object({
  provider: z.literal("github"),
  owner: z.literal("pablozr"),
  repo: z.literal("tino"),
  private: z.literal("false"),
  updaterCacheDirName: z.literal("tino-updater"),
}).strict();
const manualStatusSchema = z.discriminatedUnion("state", [
  z.object({ state: z.literal("portable"), version: z.string(), releaseUrl: z.string() }).strict(),
  z.object({ state: z.literal("idle") }).strict(),
  z.object({ state: z.literal("offline") }).strict(),
  z.object({ state: z.literal("error") }).strict(),
]);

function parseConfig(text: string): z.infer<typeof updateConfigSchema> {
  const entries = text.split(/\r?\n/).filter((line) => line.trim() && !line.trimStart().startsWith("#"))
    .map((line) => {
      const separator = line.indexOf(":");
      assert.ok(separator > 0, `Linha inválida em app-update.yml: ${line}`);
      return [line.slice(0, separator).trim(), line.slice(separator + 1).trim()] as const;
    });
  return updateConfigSchema.parse(Object.fromEntries(entries));
}

async function fillFeed(port: number) {
  await writeFile(
    join(appDir, "resources", "app-update.yml"),
    `provider: generic\nurl: http://127.0.0.1:${port}/\nupdaterCacheDirName: ${updaterCache}\n`,
  );
}

function renderLatest(version: string) {
  const sha512 = "A".repeat(88);
  return `version: ${version}\nfiles:\n  - url: Tino-Setup-${version}.exe\n    sha512: ${sha512}\n    size: 1\n`
    + `path: Tino-Setup-${version}.exe\nsha512: ${sha512}\nreleaseDate: '2026-12-16T00:00:00.000Z'\n`;
}

type FeedMode = "new" | "same";
let feedMode: FeedMode = "new";
const requests: string[] = [];
const feed = createServer((request, response) => {
  const pathname = request.url?.split("?", 1)[0] ?? "";
  requests.push(pathname);
  if (request.method !== "GET" || pathname !== "/latest.yml") {
    response.writeHead(404).end();
    return;
  }
  response.writeHead(200, { "content-type": "text/yaml" })
    .end(renderLatest(feedMode === "new" ? upgradeVersion : currentVersion));
});

function startApp(dir: string, port: number) {
  const profile = join(dir, "profile");
  const child = spawn(join(appDir, "Tino.exe"), [
    "--hidden",
    "--port", String(port),
    "--tutor", "fake",
    "--data-dir", join(dir, "vault"),
    "--log-dir", join(dir, "logs"),
    "--index-file", join(dir, "index.sqlite"),
    "--engine-preference-dir", join(dir, "preferences"),
  ], {
    cwd: dir,
    env: {
      ...process.env,
      APPDATA: profile,
      LOCALAPPDATA: profile,
      // O gatilho de ensaio do app exige o runner hospedado; o ensaio local usa a mesma pasta temporária.
      GITHUB_ACTIONS: "true",
      RUNNER_ENVIRONMENT: "github-hosted",
      TINO_UPDATE_SMOKE: "1",
    },
    stdio: ["ignore", "pipe", "pipe"],
    windowsHide: true,
  });
  let output = "";
  let code: number | null = null;
  child.stdout.on("data", (chunk) => { output += String(chunk); });
  child.stderr.on("data", (chunk) => { output += String(chunk); });
  const exited = new Promise<number>((resolveExit, reject) => {
    child.once("exit", (status) => { code = status ?? 1; resolveExit(code); });
    child.once("error", reject);
  });
  void exited.catch(() => {});
  return {
    exited,
    exitCode: () => code ?? child.exitCode,
    output: () => output,
    kill: () => { if (child.exitCode === null && child.signalCode === null) child.kill(); },
  };
}

async function readTrace(dir: string): Promise<string[]> {
  const text = await readFile(join(dir, "update-events.log"), "utf8").catch(() => "");
  return text.split(/\r?\n/).filter(Boolean);
}

async function waitTrace(app: ReturnType<typeof startApp>, dir: string, ready: (lines: string[]) => boolean, label: string) {
  const deadline = Date.now() + 60_000;
  while (Date.now() < deadline) {
    const lines = await readTrace(dir);
    if (ready(lines)) return lines;
    if (app.exitCode() !== null) throw new Error(`${label}: o Tino fechou com código ${app.exitCode()}.\n${app.output().slice(-3000)}`);
    await delay(150);
  }
  throw new Error(`${label}: tempo esgotado.\n${app.output().slice(-3000)}`);
}

async function waitOutput(app: ReturnType<typeof startApp>, ready: (output: string) => boolean, label: string) {
  const deadline = Date.now() + 30_000;
  while (Date.now() < deadline) {
    if (ready(app.output())) return;
    if (app.exitCode() !== null) throw new Error(`${label}: o Tino fechou com código ${app.exitCode()}.\n${app.output().slice(-3000)}`);
    await delay(150);
  }
  throw new Error(`${label}: tempo esgotado.\n${app.output().slice(-3000)}`);
}

async function sendCommand(dir: string, command: "check" | "quit") {
  await writeSmokeCommand(dir, command);
}

async function checkManually(app: ReturnType<typeof startApp>, dir: string) {
  await sendCommand(dir, "check");
  const lines = await waitTrace(app, dir, (current) => current.some((line) => line.startsWith("check ")), "consulta manual");
  const line = lines.find((item) => item.startsWith("check "))!;
  return manualStatusSchema.parse(JSON.parse(line.slice("check ".length)));
}

async function quit(app: ReturnType<typeof startApp>, dir: string, label: string) {
  await sendCommand(dir, "quit");
  const result = await Promise.race([
    app.exited,
    delay(45_000, "timeout", { ref: false }).then(() => "timeout"),
  ]);
  if (result === "timeout") throw new Error(`${label}: ${quitTimeoutDetails(dir, app.output())}`);
  if (result !== 0) throw new Error(`${label}: o Tino não fechou com código 0 (${String(result)}).\n${app.output().slice(-3000)}`);
}

async function scenario(root: string, name: string) {
  const dir = join(root, name);
  await Promise.all(["vault", "logs", "preferences", "profile"].map((folder) => mkdir(join(dir, folder), { recursive: true })));
  return dir;
}

const execFileAsync = promisify(execFile);
const fixture = await mkdtemp(join(tmpdir(), "tino-portable-update-"));

try {
  appDir = join(fixture, "app");
  await mkdir(appDir);
  // O tar.exe do Windows extrai o zip sem o limite de caminho do Windows PowerShell 5.1 usado pelo runner.
  const tar = join(process.env.SystemRoot ?? "C:/Windows", "System32", "tar.exe");
  await execFileAsync(tar, ["-xf", zipPath, "-C", appDir], { windowsHide: true, timeout: 180_000 });
  assert.ok(existsSync(join(appDir, "Tino.exe")),
    `O zip não contém Tino.exe na raiz: ${JSON.stringify(await readdir(appDir))}.`);

  const shippedConfig = parseConfig(await readFile(join(appDir, "resources", "app-update.yml"), "utf8"));
  assert.deepEqual(shippedConfig, {
    provider: "github",
    owner: "pablozr",
    repo: "tino",
    private: "false",
    updaterCacheDirName: "tino-updater",
  });
  console.log("PASS: o zip traz resources/app-update.yml com o feed GitHub do Tino.");

  await once(feed.listen(0, "127.0.0.1"), "listening");
  const feedPort = (feed.address() as AddressInfo).port;

  // 1. Versão nova: mostra a versão e o link, não baixa nem instala.
  feedMode = "new";
  requests.length = 0;
  await fillFeed(feedPort);
  const newerDir = await scenario(fixture, "newer");
  const newer = startApp(newerDir, await freePort());
  try {
    await waitTrace(newer, newerDir, (lines) => lines.includes(`portable ${upgradeVersion} ${releaseUrl}`), "versão nova");
    assert.deepEqual(await checkManually(newer, newerDir), { state: "portable", version: upgradeVersion, releaseUrl });
    await delay(500);
    assert.equal(newer.exitCode(), null, "O Tino portátil não pode fechar sozinho ao encontrar versão nova.");
    const lines = await readTrace(newerDir);
    assert.ok(!lines.some((line) => line.startsWith("downloaded ") || line === "installing" || line === "quitting"),
      "O portátil não pode baixar nem iniciar instalação:\n" + lines.join("\n"));
    assert.ok(requests.length >= 2 && requests.every((pathname) => pathname === "/latest.yml"),
      "O feed do portátil só pode receber a consulta do manifesto: " + JSON.stringify(requests));
    const profileFiles = await readdir(join(newerDir, "profile"), { recursive: true }).catch(() => []);
    assert.ok(!profileFiles.some((file) => /Tino-Setup-.*\.exe$/i.test(String(file))),
      "O portátil não pode guardar instalador na pasta temporária.");
    await quit(newer, newerDir, "versão nova");
    const finalLines = await readTrace(newerDir);
    assert.equal(finalLines.filter((line) => line === "quitting").length, 1);
    assert.ok(!finalLines.includes("installing"));
    console.log(`PASS: zip portátil viu a versão ${upgradeVersion} com o link da release, consultou de novo e não baixou nem instalou nada.`);
  } finally {
    newer.kill();
  }

  // 2. Sem versão nova: fica em dia.
  feedMode = "same";
  requests.length = 0;
  await fillFeed(feedPort);
  const sameDir = await scenario(fixture, "same");
  const same = startApp(sameDir, await freePort());
  try {
    await waitTrace(same, sameDir, (lines) => lines.includes("state idle"), "versão em dia");
    assert.deepEqual(await checkManually(same, sameDir), { state: "idle" });
    await delay(500);
    assert.equal(same.exitCode(), null, "O Tino portátil não pode fechar quando está em dia.");
    const lines = await readTrace(sameDir);
    assert.ok(!lines.some((line) => line.startsWith("portable ") || line.startsWith("downloaded ") || line === "installing"),
      "Sem versão nova o portátil precisa ficar em dia:\n" + lines.join("\n"));
    assert.ok(requests.length >= 2 && requests.every((pathname) => pathname === "/latest.yml"),
      "O feed do portátil só pode receber a consulta do manifesto: " + JSON.stringify(requests));
    await quit(same, sameDir, "versão em dia");
    assert.equal((await readTrace(sameDir)).filter((line) => line === "quitting").length, 1);
    console.log("PASS: zip portátil na versão atual respondeu em dia e não baixou nada.");
  } finally {
    same.kill();
  }

  // 3. Sem internet (feed inalcançável): erro claro, sem fechar nem instalar.
  requests.length = 0;
  await fillFeed(await freePort());
  const offlineDir = await scenario(fixture, "offline");
  const offline = startApp(offlineDir, await freePort());
  try {
    await waitTrace(offline, offlineDir, (lines) => lines.includes("state offline"), "sem internet");
    await waitOutput(offline, (output) => output.includes("Falha na atualização:"), "erro claro");
    assert.deepEqual(await checkManually(offline, offlineDir), { state: "offline" });
    await delay(500);
    assert.equal(offline.exitCode(), null, "O Tino portátil não pode fechar quando a consulta falha.");
    const lines = await readTrace(offlineDir);
    assert.ok(!lines.some((line) => line.startsWith("portable ") || line.startsWith("downloaded ") || line === "installing"),
      "Sem internet o portátil não pode anunciar nem instalar:\n" + lines.join("\n"));
    await quit(offline, offlineDir, "sem internet");
    assert.match(offline.output(), /Falha na atualização:/);
    console.log("PASS: zip portátil sem internet mostrou erro claro, continuou aberto e não instalou nada.");
  } finally {
    offline.kill();
  }
} finally {
  feed.closeAllConnections();
  feed.close();
  await rm(fixture, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
}
