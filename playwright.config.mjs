import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: './browser-tests',
  testMatch: '**/*.spec.mjs',
  use: { browserName: 'chromium', headless: true },
  reporter: 'list'
});
