import { defineConfig } from "vite";
import { resolve } from "node:path";

export default defineConfig({
  base: "./",
  build: {
    rollupOptions: {
      input: {
        game: resolve(__dirname, "index.html"),
        board: resolve(__dirname, "board.html"),
      },
    },
  },
  test: { globals: true, environment: "node", include: ["tests/**/*.test.ts"] },
});
