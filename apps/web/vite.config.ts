import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";
import lock from "../../package-lock.json";

// O npm version da release atualiza o workspace no lock. Só a versão entra no navegador.
export default defineConfig({
  define: { "import.meta.env.TINO_VERSION": JSON.stringify(lock.packages["apps/desktop"].version) },
  base: "./",
  plugins: [react()],
  // Os testes ignoram o CSS, menos o da lateral, que tem teste de espaçamento.
  test: { css: { include: [/Sidebar\.module\.css$/] } },
});
