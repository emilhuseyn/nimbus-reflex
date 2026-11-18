import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "e2e",
  timeout: 180_000,
  use: { baseURL: "http://localhost:5192", viewport: { width: 1600, height: 900 } },
  webServer: { command: "npx vite --port 5192 --strictPort", url: "http://localhost:5192", reuseExistingServer: false },
});
