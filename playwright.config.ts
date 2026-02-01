import { defineConfig, devices } from "@playwright/test";

const port = Number(process.env.PLAYWRIGHT_PORT || 4173);

export default defineConfig({
  testDir: "./excalidraw-app/e2e",
  timeout: 60_000,
  expect: { timeout: 10_000 },
  use: {
    baseURL: `http://localhost:${port}`,
    headless: true,
    trace: "retain-on-failure",
  },
  webServer: {
    command: `VITE_APP_OPEN=false VITE_APP_ENABLE_ESLINT=false VITE_APP_PORT=${port} VITE_CLOUD_API_BASE_URL=http://localhost:9999/api yarn --cwd excalidraw-app vite -- --host`,
    port,
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
  },
  projects: [
    {
      name: "chromium",
      use: { ...devices["Desktop Chrome"] },
    },
  ],
});
