import { defineConfig, devices } from "@playwright/test";

const frontendUrl = process.env.LIVE_FRONTEND_URL || "http://localhost:5174";
const backendUrl = process.env.LIVE_BACKEND_URL || "http://localhost:8001";
const isLocalTarget =
  frontendUrl.includes("127.0.0.1") || frontendUrl.includes("localhost");

const frontendPort = new URL(frontendUrl).port || "5173";
const backendPort = new URL(backendUrl).port || "8000";

export default defineConfig({
  testDir: "./e2e",
  globalSetup: "./e2e/global-setup.ts",
  globalTeardown: "./e2e/global-teardown.ts",
  timeout: 90_000,
  expect: {
    timeout: 10_000,
  },
  fullyParallel: false,
  workers: 1,
  retries: process.env.CI ? 2 : 1,
  reporter: [["list"], ["html", { open: "never" }]],
  use: {
    baseURL: frontendUrl,
    trace: "on-first-retry",
    screenshot: "only-on-failure",
    video: "retain-on-failure",
  },
  projects: [
    {
      name: "chromium",
      use: { ...devices["Desktop Chrome"] },
    },
  ],
  ...(isLocalTarget
    ? {
        webServer: [
          {
            command:
              process.platform === "win32"
                ? `..\\backend\\.venv\\Scripts\\python.exe run_e2e_backend.py`
                : `sh -c 'if [ -x .venv/bin/python ]; then exec .venv/bin/python run_e2e_backend.py; else exec python3 run_e2e_backend.py; fi'`,
            cwd: "../backend",
            url: `${backendUrl}/docs`,
            reuseExistingServer: false,
            timeout: 60_000,
          },
          {
            command: `npm run dev -- --host 127.0.0.1 --port ${frontendPort}`,
            url: frontendUrl,
            reuseExistingServer: false,
            timeout: 60_000,
            env: {
              VITE_API_BASE_URL: backendUrl,
            },
          },
        ],
      }
    : {}),
});
