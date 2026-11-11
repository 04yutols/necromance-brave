import { defineConfig } from '@playwright/test';
const port = process.env.PLAYWRIGHT_PORT || '4183';
export default defineConfig({
  testDir: './tests',
  workers: 1,
  expect: { timeout: 15000 },
  use: {
    browserName: 'chromium',
    channel: process.env.PLAYWRIGHT_CHANNEL === 'chromium' ? undefined : 'chrome',
    baseURL: `http://127.0.0.1:${port}`,
    viewport: { width: 390, height: 844 }
  },
  webServer: {
    command: `npm run preview -- --port ${port}`,
    url: `http://127.0.0.1:${port}`,
    reuseExistingServer: !process.env.CI
  },
  reporter: 'list'
});

