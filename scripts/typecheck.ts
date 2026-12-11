import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdirSync, realpathSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { isAbsolute, join, relative, resolve, sep } from "node:path";

const project = resolve(process.argv[2] ?? "tsconfig.json");
const require = createRequire(resolve("package.json"));
const tsc = require.resolve("typescript/bin/tsc");
const args = [tsc, "-p", project];

// Fresh CI checkouts keep the original full typecheck.
if (!process.env.CI) {
  try {
    const worktree = realpathSync(join(import.meta.dirname, ".."));
    const cache = join(tmpdir(), "Tino", "typecheck");
    mkdirSync(cache, { recursive: true });
    const outside = relative(worktree, realpathSync(cache));
    if (outside === ".." || outside.startsWith(`..${sep}`) || isAbsolute(outside)) {
      const key = createHash("sha256").update(realpathSync(project)).digest("hex");
      args.push("--incremental", "--tsBuildInfoFile", join(cache, `${key}.tsbuildinfo`));
    }
  } catch (error) {
    console.warn("Typecheck cache unavailable; checking types without it.", error);
  }
}

const result = spawnSync(process.execPath, args, { stdio: "inherit" });
if (result.error) throw result.error;
process.exitCode = result.status ?? 1;
