import { defineConfig } from '@playwright/test';
export default defineConfig({ testDir: './tests', workers: 1, use: { browserName: 'chromium', channel: 'chrome', baseURL: 'http://127.0.0.1:4173', viewport: { width: 390, height: 844 } }, webServer: { command: 'npm run preview -- --port 4173', url: 'http://127.0.0.1:4173', reuseExistingServer: !process.env.CI }, reporter: 'list' });
