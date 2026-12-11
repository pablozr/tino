import assert from "node:assert/strict";
import { mkdirSync, mkdtempDisposableSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { checkDocsLinks } from "./check-docs-links.ts";

test("checks local Markdown links and anchors without following external URLs", () => {
  using fixture = mkdtempDisposableSync(join(tmpdir(), "tino-doc-links-"));
  mkdirSync(join(fixture.path, "docs", "nested"), { recursive: true });
  writeFileSync(join(fixture.path, "README.md"), [
    "# Início",
    "[same file](#in%C3%ADcio)",
    "[duplicate heading](<docs/Guia (novo).md#revisão-1>)",
    "[from a reference][guide]",
    "![local image](docs/image.svg)",
    "[external](https://example.invalid/missing#missing)",
    "[external](//example.invalid/missing)",
    "[email](mailto:someone@example.invalid)",
    "[guide]: docs/nested/README.md#explicit",
    "",
    "~~~md",
    "[inside fenced code](missing.md)",
    "~~~",
    "",
    "`[inside inline code](missing.md)`",
  ].join("\n"));
  writeFileSync(join(fixture.path, "docs", "Guia (novo).md"), "## *Revisão*\n\n## Revisão\n");
  writeFileSync(join(fixture.path, "docs", "nested", "README.md"), '<a id="explicit"></a>\n\n[back](/README.md#início)\n');
  writeFileSync(join(fixture.path, "docs", "image.svg"), "<svg/>");
  assert.deepEqual(checkDocsLinks(fixture.path), []);
});

test("reports the source line for a missing path or an unmatched anchor", () => {
  using fixture = mkdtempDisposableSync(join(tmpdir(), "tino-doc-links-"));
  mkdirSync(join(fixture.path, "docs"));
  writeFileSync(join(fixture.path, "README.md"), [
    "# Start",
    "[missing file](docs/missing.md)",
    "[wrong case](docs/guide.md)",
    "[missing heading](docs/Guide.md#not-here)",
    "[missing local heading](#also-missing)",
  ].join("\n"));
  writeFileSync(join(fixture.path, "docs", "Guide.md"), "## Present");
  assert.deepEqual(checkDocsLinks(fixture.path), [
    "README.md:2: missing local target: docs/missing.md",
    "README.md:3: missing local target: docs/guide.md",
    "README.md:4: missing Markdown anchor: docs/Guide.md#not-here",
    "README.md:5: missing Markdown anchor: #also-missing",
  ]);
});
