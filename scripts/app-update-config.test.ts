import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";

const desktop = join(import.meta.dirname, "..", "apps", "desktop");

function fields(yaml: string) {
  return Object.fromEntries(yaml.split(/\r?\n/).map((line) => line.trim())
    .filter((line) => /^[a-zA-Z]+:/.test(line)).map((line) => {
      const separator = line.indexOf(":");
      return [line.slice(0, separator).trim(), line.slice(separator + 1).trim()];
    }));
}

// Card 374: o electron-builder só gera app-update.yml no NSIS; o zip leva a cópia versionada com o mesmo feed.
test("o app-update.yml do zip acompanha o publish do electron-builder", () => {
  const builder = readFileSync(join(desktop, "electron-builder.yml"), "utf8");
  const publish = builder.match(/^publish:\r?\n((?:[ \t]+.+\r?\n?)+)/m)?.[1] ?? "";
  const expected = { ...fields(publish), updaterCacheDirName: "tino-updater" };
  assert.deepEqual(fields(readFileSync(join(desktop, "app-update.yml"), "utf8")), expected);
  assert.match(builder, /^extraResources:[\s\S]*?^  - from: app-update\.yml\r?\n    to: app-update\.yml\r?$/m);
});

test("o dist:zip roda o ensaio do pacote portátil no fim", () => {
  const packageJson = JSON.parse(readFileSync(join(desktop, "package.json"), "utf8")) as { scripts: Record<string, string> };
  assert.match(packageJson.scripts["dist:zip"]!, /&& node \.\.\/\.\.\/scripts\/smoke-portable-update\.ts$/);
});
