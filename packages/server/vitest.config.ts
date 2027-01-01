import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    setupFiles: ["./src/testing/isolated-home.ts"],
    // Como em packages/evals: as suites montam vaults em disco, e com a maquina ocupada o padrao de 5 s estourava sem defeito.
    testTimeout: 30_000,
    hookTimeout: 30_000,
  },
});
