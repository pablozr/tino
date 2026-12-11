import { execFileSync } from "node:child_process";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";

const script = join(import.meta.dirname, "release-notes.ts");

test("gera changelog da main e isola uma versão pela tag", (t) => {
  const cwd = mkdtempSync(join(tmpdir(), "tino-release-"));
  t.after(() => rmSync(cwd, { recursive: true, force: true }));
  const env = { ...process.env, GIT_AUTHOR_DATE: "2026-12-10T12:00:00Z", GIT_COMMITTER_DATE: "2026-12-10T12:00:00Z" };
  const git = (...args: string[]) => execFileSync("git", [
    "-c", "user.name=Tino Test", "-c", "user.email=tino@example.test", "-c", "commit.gpgsign=false",
    "-c", "tag.gpgsign=false", "-c", "core.hooksPath=absent", ...args,
  ], { cwd, env, encoding: "utf8" });
  const commit = (subject: string, body = "") => git("commit", "--allow-empty", "-qm", subject, "-m", body);
  const generate = (...args: string[]) => execFileSync(process.execPath, [script, ...args], { cwd, encoding: "utf8" });

  git("init", "-q", "--initial-branch=main");
  commit("histórico anterior à convenção");
  commit("feat(web): show today");
  git("tag", "v0.1.0");
  commit("fix(core): preserve progress", "BREAKING CHANGE: replace legacy progress");
  git("tag", "-a", "v0.1.1", "-m", "Release");
  commit("feat(web)!: add revisão", "Only the title belongs in the notes.");
  commit("perf: speed up search");
  commit("revert: restore keyboard shortcut");
  commit("chore: tidy fixtures");
  git("switch", "-qc", "side");
  commit("fix: exclude branch-only work");
  git("switch", "-q", "main");
  git("merge", "-q", "--no-ff", "side", "-m", "fix: exclude the merge commit");
  git("update-ref", "refs/remotes/origin/main", "HEAD");
  commit("fix: exclude work after remote main");

  const changelog = generate();
  assert.match(changelog, /^# Changelog\n/);
  assert.match(changelog, /## Unreleased[\s\S]*\*\*web:\*\* add revisão \(\*\*breaking\*\*\)[\s\S]*### Performance[\s\S]*### Reverts/);
  assert.match(changelog, /## v0\.1\.1 \(2026-12-10\)[\s\S]*preserve progress \(\*\*breaking\*\*\)[\s\S]*## v0\.1\.0 \(2026-12-10\)[\s\S]*show today/);
  assert.doesNotMatch(changelog, /histórico anterior|tidy fixtures|exclude |Only the title/);
  generate("--output", "CHANGELOG.md");
  assert.equal(readFileSync(join(cwd, "CHANGELOG.md"), "utf8"), changelog);
  assert.equal(generate("--notes", "--ref", "v0.1.1"), "## v0.1.1 (2026-12-10)\n\n### Fixes\n\n- **core:** preserve progress (**breaking**)\n");
});
