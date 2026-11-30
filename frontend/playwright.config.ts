import { defineConfig, devices } from '@playwright/test';

const frontendUrl = process.env.LIVE_FRONTEND_URL || 'http://localhost:5173';
const backendUrl = process.env.LIVE_BACKEND_URL || 'http://localhost:8000';
const isLocalTarget = frontendUrl.includes('127.0.0.1') || frontendUrl.includes('localhost');

const frontendPort = new URL(frontendUrl).port || '5173';
const backendPort = new URL(backendUrl).port || '8000';

export default defineConfig({
  testDir: './e2e',
  timeout: 90_000,
  expect: {
    timeout: 10_000,
  },
  fullyParallel: false,
  workers: 1,
  retries: process.env.CI ? 2 : 1,
  reporter: [['list'], ['html', { open: 'never' }]],
  use: {
    baseURL: frontendUrl,
    trace: 'on-first-retry',
    screenshot: 'only-on-failure',
    video: 'retain-on-failure',
  },
  projects: [
    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'] },
    },
  ],
  ...(isLocalTarget
    ? {
        webServer: [
          {
            command:
              process.platform === 'win32'
                ? `..\\backend\\.venv\\Scripts\\python.exe -m uvicorn app.main:app --host 127.0.0.1 --port ${backendPort}`
                : `sh -c 'if [ -x .venv/bin/python ]; then exec .venv/bin/python -m uvicorn app.main:app --host 127.0.0.1 --port ${backendPort}; else exec python3 -m uvicorn app.main:app --host 127.0.0.1 --port ${backendPort}; fi'`,
            cwd: '../backend',
            url: `${backendUrl}/docs`,
            reuseExistingServer: !process.env.CI,
            timeout: 60_000,
          },
          {
            command: `npm run dev -- --host 127.0.0.1 --port ${frontendPort}`,
            url: frontendUrl,
            reuseExistingServer: !process.env.CI,
            timeout: 60_000,
            env: {
              VITE_API_BASE_URL: backendUrl,
            },
          },
        ],
      }
    : {}),
});
