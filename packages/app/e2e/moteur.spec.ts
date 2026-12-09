// Le moteur tourne dans un Web Worker ; la barre d'état dit où il en est
// (contrat du lot L0, paragraphe 3 ; PRD, section 10).
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { expect, test } from '@playwright/test';
import type { Browser, BrowserContext, Page } from '@playwright/test';

// Version attendue : celle du paquet du moteur, lue dans son package.json (packages/engine).
const enginePackage: unknown = JSON.parse(
  readFileSync(path.resolve(import.meta.dirname, '../../engine/package.json'), 'utf8'),
);
const ENGINE_VERSION =
  typeof enginePackage === 'object' && enginePackage !== null && 'version' in enginePackage
    ? String(enginePackage.version)
    : '';

function requireBaseURL(baseURL: string | undefined): string {
  if (baseURL === undefined) {
    throw new Error('baseURL doit être définie dans playwright.config.ts');
  }
  return baseURL;
}

async function openApp(page: Page): Promise<void> {
  await page.goto('./');
  await expect(page.getByTestId('view-plateau')).toBeVisible();
}

// Adresses des scripts de Worker lancés par la page, une fois le moteur prêt.
async function engineWorkerUrls(page: Page): Promise<string[]> {
  await openApp(page);
  await expect(page.getByTestId('engine-status')).toHaveAttribute('data-state', 'ready');
  return page.workers().map((worker) => worker.url());
}

// Contexte neuf, sans service worker : les requêtes de la page passent toutes par le réseau,
// ce qui permet de retenir ou de faire échouer le chargement du Worker.
async function newContextWithoutServiceWorker(
  browser: Browser,
  baseURL: string,
  viewport: { width: number; height: number } | null,
): Promise<BrowserContext> {
  return browser.newContext({ baseURL, viewport, deviceScaleFactor: 1, serviceWorkers: 'block' });
}

test.describe('état du moteur', () => {
  test('la version du moteur attendue est lisible dans packages/engine/package.json', () => {
    expect(ENGINE_VERSION).toMatch(/^\d+\.\d+\.\d+$/);
  });

  test("le moteur passe à l'état « ready » et affiche sa version", async ({ page }) => {
    await openApp(page);
    const status = page.getByTestId('engine-status');
    await expect(status).toBeVisible();
    await expect(status).toHaveAttribute('data-state', 'ready');
    await expect(status).toContainText(ENGINE_VERSION);
  });

  test('le moteur reste prêt quand on change de vue', async ({ page }) => {
    await openApp(page);
    const status = page.getByTestId('engine-status');
    await expect(status).toHaveAttribute('data-state', 'ready');
    for (const id of ['console', 'racks', 'exercices', 'memo', 'plateau']) {
      await page.getByTestId(`nav-${id}`).click();
      await expect(page.getByTestId(`view-${id}`)).toBeVisible();
      await expect(status).toHaveAttribute('data-state', 'ready');
      await expect(status).toContainText(ENGINE_VERSION);
    }
  });

  test("le moteur repasse à l'état « ready » après un rechargement", async ({ page }) => {
    await openApp(page);
    await expect(page.getByTestId('engine-status')).toHaveAttribute('data-state', 'ready');
    await page.reload();
    await expect(page.getByTestId('engine-status')).toHaveAttribute('data-state', 'ready');
    await expect(page.getByTestId('engine-status')).toContainText(ENGINE_VERSION);
  });
});

test.describe('Web Worker du moteur', () => {
  test('la page lance un Web Worker, servi sous le dossier de déploiement', async ({
    page,
    baseURL,
  }) => {
    const urls = await engineWorkerUrls(page);
    expect(urls.length).toBeGreaterThanOrEqual(1);
    for (const url of urls) {
      expect(url.startsWith(requireBaseURL(baseURL)), url).toBe(true);
    }
  });

  test("tant que le Worker n'a pas répondu, l'état est « starting » et l'interface reste utilisable", async ({
    page,
    browser,
    baseURL,
    viewport,
  }) => {
    const base = requireBaseURL(baseURL);
    const workerUrls = await engineWorkerUrls(page);
    expect(workerUrls.length).toBeGreaterThanOrEqual(1);

    const context = await newContextWithoutServiceWorker(browser, base, viewport);
    try {
      const heldPage = await context.newPage();
      // Le script du Worker est retenu jusqu'à l'ouverture de la vanne.
      let release: () => void = () => {};
      const gate = new Promise<void>((resolve) => {
        release = resolve;
      });
      let held = 0;
      await heldPage.route(
        (url) => workerUrls.includes(url.href),
        async (route) => {
          held += 1;
          await gate;
          await route.continue();
        },
      );

      await heldPage.goto('./');
      await expect(heldPage.getByTestId('view-plateau')).toBeVisible();
      await expect.poll(() => held).toBeGreaterThanOrEqual(1);
      const status = heldPage.getByTestId('engine-status');
      await expect(status).toHaveAttribute('data-state', 'starting');

      // Le moteur ne fige pas l'affichage : la navigation répond pendant qu'il démarre.
      await heldPage.getByTestId('nav-memo').click();
      await expect(heldPage.getByTestId('view-memo')).toBeVisible();
      await expect(status).toHaveAttribute('data-state', 'starting');

      release();
      await expect(status).toHaveAttribute('data-state', 'ready');
      await expect(status).toContainText(ENGINE_VERSION);
    } finally {
      await context.close();
    }
  });

  test("si le Worker ne peut pas être chargé, l'état passe à « error »", async ({
    page,
    browser,
    baseURL,
    viewport,
  }) => {
    const base = requireBaseURL(baseURL);
    const workerUrls = await engineWorkerUrls(page);
    expect(workerUrls.length).toBeGreaterThanOrEqual(1);

    const context = await newContextWithoutServiceWorker(browser, base, viewport);
    try {
      const brokenPage = await context.newPage();
      await brokenPage.route(
        (url) => workerUrls.includes(url.href),
        (route) => route.abort('failed'),
      );

      await brokenPage.goto('./');
      await expect(brokenPage.getByTestId('view-plateau')).toBeVisible();
      await expect(brokenPage.getByTestId('engine-status')).toHaveAttribute('data-state', 'error');
      // L'interface reste en place malgré l'échec du moteur.
      await expect(brokenPage.getByTestId('app-title')).toBeVisible();
      await expect(brokenPage.locator('[data-testid^="nav-"]')).toHaveCount(5);
    } finally {
      await context.close();
    }
  });
});
