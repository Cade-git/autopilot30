import path from "node:path";
import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: { alias: { "@": path.resolve(import.meta.dirname) } },
  test: { include: ["tests/**/*.test.ts"], setupFiles: ["tests/setup/library.ts"], testTimeout: 20_000, hookTimeout: 40_000 },
});
