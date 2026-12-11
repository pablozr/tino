import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const root = join(import.meta.dirname, "..");
const tracked = execFileSync("git", ["ls-files", "--cached", "--deduplicate", "-z"], { cwd: root, encoding: "utf8" });
const textSource = /(?:\.(?:[cm]?[jt]sx?|css|html|svg|jsonl?|ya?ml|toml|lock|md|ps1|rs|example)|(?:^|\/)\.(?:gitattributes|gitignore|gitkeep))$/i;
const decoder = new TextDecoder("utf-8", { fatal: true });
const files = tracked.split("\0").filter((file) => textSource.test(file));
const invalid: string[] = [];

for (const file of files) {
  const bytes = readFileSync(join(root, file));
  try {
    decoder.decode(bytes);
  } catch {
    invalid.push(file);
  }
}

if (invalid.length > 0) {
  console.error(invalid.map((file) => `Invalid UTF-8: ${file}`).join("\n"));
  process.exitCode = 1;
} else {
  console.log(`UTF-8 OK: ${files.length} tracked text files`);
}
