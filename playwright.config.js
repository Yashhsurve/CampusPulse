import fs from 'node:fs';
import { defineConfig } from '@playwright/test';

const winChrome = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const resolvedExe = process.env.CHROME_PATH || (fs.existsSync(winChrome) ? winChrome : undefined);

export default defineConfig({
  testDir: './tests/e2e',
  timeout: 30_000,
  retries: 0,
  use: {
    baseURL: 'http://127.0.0.1:3000',
    headless: true,
    launchOptions: resolvedExe ? { executablePath: resolvedExe } : {}
  },
  webServer: {
    command: 'npm start',
    url: 'http://127.0.0.1:3000/api/health',
    reuseExistingServer: !process.env.CI,
    timeout: 15_000
  }
});
