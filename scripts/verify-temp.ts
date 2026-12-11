import { spawn } from "node:child_process";
import { mkdtempDisposable, readdir } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

const task = process.argv[2];
if (task !== "test" && task !== "smoke") throw new Error("Expected test or smoke.");
const npm = process.env["npm_execpath"];
if (!npm) throw new Error("Run this check via npm run verify.");

await using workspace = await mkdtempDisposable(join(tmpdir(), "tino-verify-"));
const temp = workspace.path;
const child = spawn(process.execPath, [npm, "run", task], {
  env: {
    ...process.env, TMPDIR: temp, TMP: temp, TEMP: temp,
    LOCALAPPDATA: join(temp, "local"),
    TINO_ENGINE_PREFERENCE_DIR: join(temp, "preference"),
  },
  stdio: "inherit",
});
const exitCode = await new Promise<number>((resolve, reject) => {
  child.once("error", reject);
  child.once("close", (code) => resolve(code ?? 1));
});

const entries = await readdir(temp, { withFileTypes: true });
const leftovers = entries.filter((entry) => entry.isDirectory() && entry.name.startsWith("tino-"));
if (leftovers.length > 0) {
  const names = leftovers.map((entry) => entry.name).sort();
  console.error(`verify-temp (${task}): ${names.length} leftover tino-* directories: ${names.join(", ")}`);
} else {
  console.log(`verify-temp (${task}): 0 leftover tino-* directories`);
}
process.exitCode = exitCode === 0 && leftovers.length > 0 ? 1 : exitCode;
