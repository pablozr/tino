import { spawn } from "node:child_process";
import { createHash } from "node:crypto";
import { once } from "node:events";
import { createReadStream } from "node:fs";
import { copyFile, mkdir, readFile, stat, writeFile } from "node:fs/promises";
import { createServer } from "node:http";
import { dirname, join } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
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

let installerDownloaded = false;
const study = Promise.withResolvers<void>();
const feed = createServer(async (request, response) => {
  // electron-updater adds a noCache query parameter to the manifest request.
  const pathname = request.url?.split("?", 1)[0];
  const file = pathname ? files.get(pathname) : undefined;
  if (!file || request.method !== "GET") {
    response.writeHead(404).end();
    return;
  }
  // Tino exits to install as soon as the download completes. Finish the study first.
  await study.promise;
  if (response.destroyed) return;
  const stream = createReadStream(file.path);
  stream.once("error", () => response.destroy());
  response.once("close", () => stream.destroy());
  if (pathname === `/${installer}`) response.once("finish", () => { installerDownloaded = true; });
  response.writeHead(200, { "content-type": file.type, "content-length": file.size });
  stream.pipe(response);
});

try {
  await once(feed.listen(0, "127.0.0.1"), "listening");
  const address = feed.address();
  if (!address || typeof address === "string") throw new Error("Could not get the test feed address.");
  await writeFile(
    join(dirname(exe), "resources", "app-update.yml"),
    `provider: generic\nurl: http://127.0.0.1:${address.port}/\nupdaterCacheDirName: tino-installer-update-smoke\n`,
  );

  const profile = join(testDir, "profile");
  await mkdir(profile);
  const app = spawn(exe, [
    "--hidden",
    "--port", "47821",
    "--tutor", "fake",
    "--data-dir", dataDir,
    "--log-dir", join(testDir, "logs"),
    "--index-file", join(testDir, "index.sqlite"),
    "--engine-preference-dir", join(testDir, "preference"),
  ], {
    cwd: testDir,
    env: { ...process.env, APPDATA: profile, LOCALAPPDATA: profile, TINO_UPDATE_SMOKE: "1" },
    stdio: "inherit",
    windowsHide: true,
  });
  try {
    const exited = once(app, "exit", { signal: AbortSignal.timeout(180_000) });
    await Promise.race([createStudy(), exited.then(() => { throw new Error("Tino exited before saving the study."); })]);
    study.resolve();
    const [code] = await exited;
    if (code !== 0 || !installerDownloaded) {
      throw new Error(`Tino exited with code ${code}. Update download completed: ${installerDownloaded}.`);
    }
    const trace = await readFile(join(testDir, "update-events.log"), "utf8");
    console.log("Updater events:\n" + trace);
    z.tuple([
      z.literal(`available ${version}`),
      z.literal(`downloaded ${version}`),
      z.literal("quitting"),
      z.literal("installing"),
    ]).parse(trace.trimEnd().split("\n"));
    console.log(`PASS: detected Tino ${version} from the local feed.`);
    console.log(`PASS: downloaded ${installer} in the background before quitting.`);
    console.log("PASS: started installation on quit.");
  } finally {
    if (app.exitCode === null && app.signalCode === null) app.kill();
  }
} finally {
  feed.closeAllConnections();
  feed.close();
}
