import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: 'tests/e2e',
  testMatch: 'workspace-platforms.spec.ts',
  fullyParallel: false,
  use: {
    baseURL: 'http://127.0.0.1:4878',
    channel: process.env.PLAYWRIGHT_CHANNEL || undefined,
    viewport: { width: 1366, height: 900 },
  },
  webServer: {
    command: 'npx vite --host 127.0.0.1 --port 4878 --strictPort',
    url: 'http://127.0.0.1:4878/tests/e2e/fixtures/workspace.html',
    reuseExistingServer: false,
  },
});
