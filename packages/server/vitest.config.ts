import { defineConfig } from "vitest/config";

export default defineConfig({
  test: { setupFiles: ["./src/testing/isolated-home.ts"] },
});
