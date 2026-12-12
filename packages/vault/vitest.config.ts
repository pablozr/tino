import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    // As suites fazem I/O real. Concorrencia entre arquivos disputa o mesmo disco.
    fileParallelism: false,
  },
});
