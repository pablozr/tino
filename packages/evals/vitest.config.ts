import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    // Estes testes montam vaults, workspaces e cópias do repositório em disco. Com vários `npm test` ou
    // `npm run verify` ao mesmo tempo (revisões em paralelo) cada um fica de 5 a 25 vezes mais lento
    // só por contenção de disco; o padrão de 5 s estourava sem haver defeito. Vale só para este pacote.
    testTimeout: 30_000,
  },
});
