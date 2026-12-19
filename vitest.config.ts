import { defineConfig, configDefaults } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',
    globalSetup: './tests/globalSetup.ts',
    setupFiles: ['./tests/setup.ts'],
    // Playwright specs live under tests/e2e and run via `playwright test`, not vitest.
    exclude: [...configDefaults.exclude, 'tests/e2e/**'],
    // Prefer .ts over stale compiled .js siblings under server/
    server: {
      deps: {
        inline: [/apps\/api\//],
      },
    },
    coverage: {
      provider: 'v8',
      include: ['apps/api/utils/**/*.ts', 'apps/api/services/**/*.ts'],
      exclude: [
        '**/*.test.ts',
        '**/*.js',
        'apps/api/services/miracleExport.ts',
        'apps/api/services/whatsappWebSession.ts',
      ],
      thresholds: {
        statements: 87,
        branches: 73,
        functions: 87,
        lines: 87,
      },
      reporter: ['text', 'json-summary'],
    },
  },
  resolve: {
    extensions: ['.ts', '.tsx', '.js', '.jsx', '.json'],
  },
});
