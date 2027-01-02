import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { test } from "node:test";

const config = createRequire(import.meta.url)("../.dependency-cruiser.cjs") as { options: { exclude: { path: string } } };
const excluded = new RegExp(config.options.exclude.path);

test("as camadas ignoram o app empacotado, e só ele", () => {
  assert.match("apps/desktop/out/installer/win-unpacked/resources/server/main.mjs", excluded);
  for (const source of ["apps/desktop/src/main.ts", "apps/desktop/src/out/file.ts", "apps/web/out/file.ts", "packages/core/src/index.ts"]) {
    assert.doesNotMatch(source, excluded);
  }
});
