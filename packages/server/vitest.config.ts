import { defineConfig } from "vitest/config";

export default defineConfig({
  // Os testes gravam em disco de verdade; com a máquina ocupada, 5 s não bastam.
  test: { setupFiles: ["./src/testing/isolated-home.ts"], testTimeout: 20_000 },
});
