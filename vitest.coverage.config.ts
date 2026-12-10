import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    projects: ["packages/*", "apps/*"],
    coverage: {
      provider: "v8",
      include: ["{apps,packages}/*/src/**/*.{ts,tsx}"],
      exclude: ["**/*.d.ts", "**/*.test-data.ts", "**/src/testing/**"],
      reporter: ["text-summary", "json-summary", "html"],
    },
  },
});
