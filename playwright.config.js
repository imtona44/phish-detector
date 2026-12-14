import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: 'test/e2e',
  timeout: 30_000,
  workers: 1,
  webServer: { command: 'node test/e2e/server.js', port: 8765, reuseExistingServer: true },
});
