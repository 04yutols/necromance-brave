import { defineConfig } from '@playwright/test';
const external=process.env.NECROMANCE_TEST_BASE_URL;
if(external&&!/^http:\/\/(127\.0\.0\.1|10\.\d+\.\d+\.\d+|192\.168\.\d+\.\d+|172\.(1[6-9]|2\d|3[01])\.\d+\.\d+):\d+$/.test(external))throw new Error('External test site must be an explicitly supplied local/private HTTP origin');
const port = process.env.PLAYWRIGHT_PORT || '4183';
export default defineConfig({
  testDir: './tests',
  workers: 1,
  expect: { timeout: 15000 },
  use: {
    browserName: 'chromium',
    channel: process.env.PLAYWRIGHT_CHANNEL === 'chromium' ? undefined : 'chrome',
    baseURL: external ?? `http://127.0.0.1:${port}`,
    viewport: { width: 390, height: 844 }
  },
  webServer: external ? undefined : {
    command: `npm run preview -- --port ${port}`,
    url: `http://127.0.0.1:${port}`,
    reuseExistingServer: !process.env.CI
  },
  reporter: 'list'
});

