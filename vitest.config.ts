import { defineConfig } from "vitest/config";
export default defineConfig({ test: { testTimeout: 60000, pool: "threads", include: ["**/tests/**/*.test.ts", "**/*.test.ts"], exclude: ["**/node_modules/**"] } });
