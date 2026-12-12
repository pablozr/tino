import { spawn } from "node:child_process";
import { once } from "node:events";
import { createReadStream } from "node:fs";
import { mkdir, readFile, stat, writeFile } from "node:fs/promises";
import { createServer } from "node:http";
import { dirname, join } from "node:path";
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

let installerDownloaded = false;
const feed = createServer((request, response) => {
  // electron-updater adds a noCache query parameter to the manifest request.
  const pathname = request.url?.split("?", 1)[0];
  const file = pathname ? files.get(pathname) : undefined;
  if (!file || request.method !== "GET") {
    response.writeHead(404).end();
    return;
  }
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
    const [code] = await once(app, "exit", { signal: AbortSignal.timeout(180_000) });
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
