import { copyFileSync, mkdirSync, readdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { defineConfig } from "vite";

const root = join(import.meta.dirname, "..", "..");
const outDir = join(import.meta.dirname, "out", "server");

// O servidor vira um arquivo só; só os módulos nativos do Node ficam de fora. O Agent SDK entra no bundle e acha
// o `claude.exe` por `createRequire(import.meta.url)`, então o pacote de plataforma fica em `server/node_modules`.
export default defineConfig({
  root,
  ssr: { noExternal: true },
  build: {
    ssr: join(root, "packages", "server", "src", "main.ts"),
    outDir,
    emptyOutDir: true,
    target: "node24",
    rollupOptions: { output: { format: "es", entryFileNames: "main.mjs" } },
  },
  plugins: [
    {
      // Preserva os caminhos relativos do loader, incorporado ao `main.mjs` no bundle.
      name: "copy-prompts",
      closeBundle() {
        const agentsDir = join(root, "packages", "agent", "src", "agents");
        for (const file of readdirSync(agentsDir, { encoding: "utf8", recursive: true }).filter((name) => name.endsWith(".md"))) {
          const target = join(outDir, file);
          mkdirSync(dirname(target), { recursive: true });
          copyFileSync(join(agentsDir, file), target);
        }
      },
    },
  ],
});
