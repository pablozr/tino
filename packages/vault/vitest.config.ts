import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    // As suites fazem I/O real. Concorrencia entre arquivos disputa o mesmo disco.
    fileParallelism: false,
    // Como em packages/evals: com a maquina ocupada, o padrao de 5 s estourava sem defeito.
    testTimeout: 30_000,
    hookTimeout: 30_000,
  },
});
