import { cpSync } from "node:fs";
import { join } from "node:path";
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
      // `loadPrompt` lê `<nome>.md` ao lado do módulo; no bundle esse módulo é o `main.mjs`.
      name: "copy-prompts",
      closeBundle() {
        cpSync(join(root, "packages", "agent", "src", "prompts"), outDir, { recursive: true, filter: (src) => !src.endsWith(".ts") });
      },
    },
  ],
});
