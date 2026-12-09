// Tests unitaires (Vitest) : moteur et contenu. Les parcours de l'interface sont testés par Playwright.
import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',
    include: ['packages/*/src/**/*.test.ts', 'packages/*/tests/**/*.test.ts'],
    exclude: ['**/node_modules/**', '**/dist/**', 'packages/app/e2e/**'],
  },
});
