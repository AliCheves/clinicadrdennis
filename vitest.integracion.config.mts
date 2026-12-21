import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

// Pruebas contra Supabase LOCAL (AGENTS.md, regla 5). Leen .env.local; la configuración se niega a
// correr contra una URL que no sea local.
export default defineConfig({
  resolve: {
    alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) },
  },
  test: {
    include: ["tests/integracion/**/*.test.ts"],
    setupFiles: ["tests/integracion/preparar.ts"],
    fileParallelism: false,
    testTimeout: 20_000,
  },
});
