import { execFileSync } from "node:child_process";
import { existsSync } from "node:fs";
import { join } from "node:path";

// O CI instala com ELECTRON_SKIP_BINARY_DOWNLOAD=1; para abrir a casca baixamos o binário uma vez.
const electronDir = join(import.meta.dirname, "..", "node_modules", "electron");
if (!existsSync(join(electronDir, "path.txt"))) {
  execFileSync(process.execPath, [join(electronDir, "install.js")], { stdio: "inherit" });
}
