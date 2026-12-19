import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = dirname(fileURLToPath(import.meta.url));

/**
 * Default build talks to the in-browser mock.
 * Ship the pilot only with VITE_API=live so the mock (and its keys) drop out of the bundle.
 */
export default defineConfig({
  root,
  plugins: [react()],
  resolve: {
    alias: { "@": resolve(root, "src") },
  },
  server: {
    port: 5173,
    proxy: {
      "/api": {
        target: process.env.TTH_API ?? "http://127.0.0.1:8787",
        changeOrigin: true,
      },
    },
  },
  build: {
    outDir: "dist",
    emptyOutDir: true,
  },
});
