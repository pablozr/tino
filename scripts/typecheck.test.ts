import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempDisposableSync, symlinkSync, utimesSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";

const oldCache = `${"a".repeat(64)}.tsbuildinfo`;
const newCache = `${"b".repeat(64)}.tsbuildinfo`;
const oldDate = new Date(Date.now() - 8 * 24 * 60 * 60 * 1000);
const script = join(import.meta.dirname, "typecheck.ts");

function prepareProject(root: string) {
  const project = join(root, "project");
  const compiler = join(project, "node_modules", "typescript", "bin");
  mkdirSync(compiler, { recursive: true });
  writeFileSync(join(compiler, "tsc"), 'console.log(JSON.stringify(process.argv.slice(2)));');
  writeFileSync(join(project, "tsconfig.json"), "{}");
  return project;
}

function runTypecheck(project: string, temp: string, ci: string) {
  const result = spawnSync(process.execPath, [script], {
    cwd: project,
    env: { ...process.env, CI: ci, TEMP: temp, TMP: temp, TMPDIR: temp },
    encoding: "utf8",
  });
  assert.equal(result.status, 0, result.error?.message ?? result.stderr);
  return result.stdout;
}

function writeOldFile(path: string) {
  writeFileSync(path, "");
  utimesSync(path, oldDate, oldDate);
}

test("local typecheck removes only old regular Tino cache files", () => {
  using fixture = mkdtempDisposableSync(join(tmpdir(), "tino-typecheck-"));
  const project = prepareProject(fixture.path);
  const cache = join(fixture.path, "Tino", "typecheck");
  mkdirSync(cache, { recursive: true });

  const old = join(cache, oldCache);
  const fresh = join(cache, newCache);
  const unrelated = join(cache, "another-project.tsbuildinfo");
  const outside = join(fixture.path, oldCache);
  const directory = join(cache, `${"c".repeat(64)}.tsbuildinfo`);
  mkdirSync(directory);
  utimesSync(directory, oldDate, oldDate);
  writeOldFile(old);
  writeOldFile(unrelated);
  writeOldFile(outside);
  writeFileSync(fresh, "");

  assert.match(runTypecheck(project, fixture.path, ""), /--incremental/);
  assert.equal(existsSync(old), false);
  for (const path of [fresh, unrelated, outside, directory]) {
    assert.equal(existsSync(path), true, path);
  }
});

test("CI leaves even an expired cache untouched", () => {
  using fixture = mkdtempDisposableSync(join(tmpdir(), "tino-typecheck-"));
  const project = prepareProject(fixture.path);
  const cache = join(fixture.path, "Tino", "typecheck");
  mkdirSync(cache, { recursive: true });
  const old = join(cache, oldCache);
  writeOldFile(old);

  assert.doesNotMatch(runTypecheck(project, fixture.path, "true"), /--incremental/);
  assert.equal(existsSync(old), true);
});

test("local typecheck does not follow a redirected cache directory", () => {
  using fixture = mkdtempDisposableSync(join(tmpdir(), "tino-typecheck-"));
  const project = prepareProject(fixture.path);
  const target = join(fixture.path, "outside-cache");
  const cacheRoot = join(fixture.path, "Tino");
  mkdirSync(target);
  mkdirSync(cacheRoot);
  symlinkSync(target, join(cacheRoot, "typecheck"), "junction");
  const old = join(target, oldCache);
  writeOldFile(old);

  assert.doesNotMatch(runTypecheck(project, fixture.path, ""), /--incremental/);
  assert.equal(existsSync(old), true);
});
