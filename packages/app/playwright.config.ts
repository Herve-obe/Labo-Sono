// Parcours d'acceptation de l'interface (Playwright).
// Le site est construit puis servi sous /Labo-Sono/, comme le site déployé (contrat du lot L0).
import { defineConfig, devices } from '@playwright/test';

const BASE_URL = 'http://localhost:4173/Labo-Sono/';

// Fichiers dont les tests fixent eux-mêmes la taille de la fenêtre (résolution minimale, mise en page
// à 1280 × 720, capture à 1024 × 700) : ils ne tournent que dans le projet 1280x720, pour ne pas
// écrire deux fois la même capture.
const FIXED_SIZE_SPECS = ['**/taille-fenetre.spec.ts'];

export default defineConfig({
  testDir: './e2e',
  outputDir: './test-results',
  fullyParallel: true,
  // Un test ne se désactive ni ne s'isole jamais (CLAUDE.md).
  forbidOnly: true,
  retries: 0,
  reporter: process.env.CI ? [['list'], ['github']] : [['list']],
  timeout: 30_000,
  expect: { timeout: 10_000 },
  use: {
    baseURL: BASE_URL,
    trace: 'off',
    // Le service worker fait partie de ce qui est testé : il ne doit pas être bloqué.
    serviceWorkers: 'allow',
    locale: 'fr-FR',
    timezoneId: 'Europe/Paris',
    colorScheme: 'light',
  },
  projects: [
    {
      name: '1280x720',
      use: {
        ...devices['Desktop Chrome'],
        viewport: { width: 1280, height: 720 },
        deviceScaleFactor: 1,
      },
    },
    {
      name: '1920x1080',
      testIgnore: FIXED_SIZE_SPECS,
      use: {
        ...devices['Desktop Chrome'],
        viewport: { width: 1920, height: 1080 },
        deviceScaleFactor: 1,
      },
    },
  ],
  webServer: {
    // Lancé dans packages/app : « pnpm build » construit la version locale, puis la PWA, puis
    // copie la version locale dans dist/telecharger/ ; le site est ensuite servi sur le port 4173.
    command: 'pnpm build && pnpm preview',
    url: BASE_URL,
    env: { LABO_BASE: '/Labo-Sono/' },
    reuseExistingServer: !process.env.CI,
    timeout: 180_000,
    stdout: 'ignore',
    stderr: 'pipe',
  },
});
