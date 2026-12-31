import { defineConfig, devices } from '@playwright/test';

// Tests the demo. With VITE_API_URL it tests the site together with that server, which needs the demo login of
// .env.example and has to allow the origin http://127.0.0.1:5333.
const url = 'http://127.0.0.1:5333/Hotel-La-Villa/';

export default defineConfig({
  testDir: 'tests/e2e',
  fullyParallel: true,
  workers: 2,
  forbidOnly: !!process.env.CI,
  reporter: 'list',
  timeout: 20000,
  use: { baseURL: url, actionTimeout: 5000, trace: 'retain-on-failure' },
  projects: [
    { name: 'computer', use: { ...devices['Desktop Chrome'] } },
    { name: 'phone', use: { ...devices['Desktop Chrome'], viewport: { width: 360, height: 740 }, hasTouch: true } },
  ],
  webServer: {
    command: 'npm run build && npm run preview -- --host 127.0.0.1 --port 5333 --strictPort',
    url,
    env: { VITE_API_URL: process.env.VITE_API_URL ?? '' }, // empty also beats a .env file
    reuseExistingServer: false,
    stdout: 'pipe',
  },
});
