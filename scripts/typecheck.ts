import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { lstatSync, mkdirSync, readdirSync, realpathSync, unlinkSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { isAbsolute, join, relative, resolve, sep } from "node:path";

const project = resolve(process.argv[2] ?? "tsconfig.json");
const require = createRequire(resolve("package.json"));
const tsc = require.resolve("typescript/bin/tsc");
const args = [tsc, "-p", project];
const cacheLifetimeMs = 7 * 24 * 60 * 60 * 1000;

// Fresh CI checkouts keep the original full typecheck.
if (!process.env.CI) {
  try {
    const worktree = realpathSync(join(import.meta.dirname, ".."));
    const cacheRoot = join(realpathSync(tmpdir()), "Tino");
    mkdirSync(cacheRoot, { recursive: true });
    if (relative(cacheRoot, realpathSync(cacheRoot))) {
      throw new Error("Typecheck cache root must not redirect outside its path.");
    }
    const cache = join(cacheRoot, "typecheck");
    mkdirSync(cache, { recursive: true });
    if (relative(cache, realpathSync(cache))) {
      throw new Error("Typecheck cache must not redirect outside its path.");
    }
    const outside = relative(worktree, realpathSync(cache));
    if (outside === ".." || outside.startsWith(`..${sep}`) || isAbsolute(outside)) {
      const key = createHash("sha256").update(realpathSync(project)).digest("hex");
      const cutoff = Date.now() - cacheLifetimeMs;
      for (const name of readdirSync(cache)) {
        if (!/^[a-f0-9]{64}\.tsbuildinfo$/.test(name)) continue;
        const file = join(cache, name);
        const info = lstatSync(file, { throwIfNoEntry: false });
        if (info?.isFile() && info.mtimeMs < cutoff) unlinkSync(file);
      }
      args.push("--incremental", "--tsBuildInfoFile", join(cache, `${key}.tsbuildinfo`));
    }
  } catch (error) {
    console.warn("Typecheck cache unavailable; checking types without it.", error);
  }
}

const result = spawnSync(process.execPath, args, { stdio: "inherit" });
if (result.error) throw result.error;
process.exitCode = result.status ?? 1;
