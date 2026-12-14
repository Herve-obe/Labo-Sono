// Version locale de Labo Sono : un seul fichier HTML, ouvert par double-clic (contrat du lot L1,
// partie 4, « Version locale » ; D-020, D-026).
//
// « pnpm build:local produit un seul fichier packages/app/local/dist/labo-sono.html, sans aucun
// autre fichier à côté : scripts, styles, polices et Worker y sont intégrés. Il s'ouvre en
// file://, ne fait aucune requête réseau et n'enregistre pas de service worker. »
//
// Ces parcours ouvrent le fichier construit : « pnpm e2e construit la version locale avant les
// parcours qui l'ouvrent ».
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import {
  capture,
  expectAllCasesPass,
  openBench,
  pngSize,
  projectSize,
  settle,
} from './support/bench';
import {
  expectBenchTalksToWorker,
  expectEngineErrorIsShown,
  expectFalsifiedConversionIsShown,
  expectFalsifiedStateIsShown,
} from './support/proof';

// Ce fichier est dans packages/app/e2e.
const LOCAL_DIR = path.resolve(import.meta.dirname, '../local/dist');
const LOCAL_FILE = path.join(LOCAL_DIR, 'labo-sono.html');
const LOCAL_URL = pathToFileURL(LOCAL_FILE).href;

const LOCAL_STATUS_TEXT = 'Version locale : fonctionne sans Internet';
const DOWNLOAD_LINK_TEXT = 'Télécharger la version locale';
const DOWNLOAD_PATH = 'telecharger/labo-sono.html';

const VIEWS = ['plateau', 'console', 'racks', 'exercices', 'memo'] as const;

function expectLocalBuild(): void {
  expect(
    existsSync(LOCAL_FILE),
    `fichier absent : ${LOCAL_FILE}. « pnpm build:local » doit tourner avant ces parcours.`,
  ).toBe(true);
}

// Tous les fichiers d'un dossier, sous-dossiers compris, en chemins relatifs.
function listFiles(dir: string, prefix = ''): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) =>
    entry.isDirectory()
      ? listFiles(path.join(dir, entry.name), `${prefix}${entry.name}/`)
      : [`${prefix}${entry.name}`],
  );
}

async function openLocal(page: Page): Promise<void> {
  expectLocalBuild();
  await page.goto(LOCAL_URL);
  await expect(page.getByTestId('view-plateau')).toBeVisible();
}

test.describe('fichier unique', () => {
  test('le dossier de sortie ne contient que labo-sono.html', () => {
    expectLocalBuild();
    expect(listFiles(LOCAL_DIR)).toEqual(['labo-sono.html']);
  });

  test('le fichier est une page HTML complète, en français, sous le titre Labo Sono', () => {
    expectLocalBuild();
    const html = readFileSync(LOCAL_FILE, 'utf8');
    expect(statSync(LOCAL_FILE).size).toBeGreaterThan(10_000);
    expect(html).toMatch(/^<!doctype html>/i);
    expect(html).toMatch(/<html[^>]*\blang="fr"/);
    expect(html).toMatch(/<title>Labo Sono<\/title>/);
  });
});

test.describe('ouverture en file://', () => {
  test("la page s'ouvre, en français, sous le titre Labo Sono", async ({ page }) => {
    await openLocal(page);
    expect(page.url().startsWith('file://')).toBe(true);
    await expect(page).toHaveTitle('Labo Sono');
    await expect(page.locator('html')).toHaveAttribute('lang', 'fr');
  });

  test('le moteur répond : « engine-status » passe à « ready »', async ({ page }) => {
    await openLocal(page);
    await expect(page.getByTestId('engine-status')).toHaveAttribute('data-state', 'ready');
    // Le moteur tourne dans un Worker, ici aussi.
    expect(page.workers().length).toBeGreaterThan(0);
  });

  test('les cinq vues s’ouvrent', async ({ page }) => {
    await openLocal(page);
    for (const id of [...VIEWS.slice(1), VIEWS[0]]) {
      await page.getByTestId(`nav-${id}`).click();
      await expect(page.getByTestId(`view-${id}`)).toBeVisible();
      await expect(page.locator('[data-testid^="view-"]')).toHaveCount(1);
    }
    await expect(page.getByTestId('engine-status')).toHaveAttribute('data-state', 'ready');
  });

  test('« offline-status » est à « local » et annonce « Version locale : fonctionne sans Internet »', async ({
    page,
  }) => {
    await openLocal(page);
    const status = page.getByTestId('offline-status');
    await expect(status).toBeVisible();
    await expect(status).toHaveAttribute('data-state', 'local');
    await expect(status).toHaveText(LOCAL_STATUS_TEXT);
  });

  test('l’état « local » ne change pas après le démarrage du moteur ni après un rechargement', async ({
    page,
  }) => {
    await openLocal(page);
    await expect(page.getByTestId('engine-status')).toHaveAttribute('data-state', 'ready');
    await expect(page.getByTestId('offline-status')).toHaveAttribute('data-state', 'local');
    await page.reload();
    await expect(page.getByTestId('engine-status')).toHaveAttribute('data-state', 'ready');
    await expect(page.getByTestId('offline-status')).toHaveAttribute('data-state', 'local');
  });

  test('la page ne cite aucun script, style, icône ni manifeste rangé dans un autre fichier', async ({
    page,
  }) => {
    await openLocal(page);
    await expect(page.getByTestId('engine-status')).toHaveAttribute('data-state', 'ready');
    // Adresses portées par les balises qui chargent un fichier. Seules « data: » et « blob: »
    // désignent un contenu intégré à la page.
    const addresses = await page.evaluate(() => {
      const found: string[] = [];
      document
        .querySelectorAll('script[src], link[href], img[src], source[src], iframe[src]')
        .forEach((element) => {
          found.push(element.getAttribute('src') ?? element.getAttribute('href') ?? '');
        });
      return found;
    });
    expect(
      addresses.filter((address) => !address.startsWith('data:') && !address.startsWith('blob:')),
    ).toEqual([]);
  });

  test('le thème se choisit et s’applique', async ({ page }) => {
    await openLocal(page);
    for (const theme of ['dark', 'light']) {
      await page.getByTestId('theme-select').selectOption(theme);
      await expect(page.locator('html')).toHaveAttribute('data-theme', theme);
    }
  });

  test('les polices embarquées se chargent', async ({ page }) => {
    await openLocal(page);
    await page.evaluate(async () => {
      await document.fonts.ready;
    });
    const fonts = await page.evaluate(() => {
      const list: { family: string; status: string }[] = [];
      document.fonts.forEach((font) => {
        list.push({ family: font.family, status: font.status });
      });
      return list;
    });
    expect(fonts.some((font) => font.status === 'loaded' && font.family.includes('Barlow'))).toBe(
      true,
    );
    const failed = fonts.filter((font) => font.status === 'error').map((font) => font.family);
    expect(failed).toEqual([]);
  });

  test("l'ouverture ne produit aucune erreur dans la console", async ({ page }) => {
    const errors: string[] = [];
    page.on('console', (message) => {
      if (message.type() === 'error') {
        errors.push(message.text());
      }
    });
    page.on('pageerror', (error) => errors.push(error.message));
    await openLocal(page);
    await expect(page.getByTestId('engine-status')).toHaveAttribute('data-state', 'ready');
    await expect(page.getByTestId('offline-status')).toHaveAttribute('data-state', 'local');
    expect(errors).toEqual([]);
  });

  test("le fichier s'ouvre aussi quand le poste n'a pas de réseau", async ({ page, context }) => {
    expectLocalBuild();
    await context.setOffline(true);
    await page.goto(LOCAL_URL);
    await expect(page.getByTestId('view-plateau')).toBeVisible();
    await expect(page.getByTestId('engine-status')).toHaveAttribute('data-state', 'ready');
    await expect(page.getByTestId('offline-status')).toHaveAttribute('data-state', 'local');
  });
});

test.describe('réseau', () => {
  // Parcours complet : ouverture, cinq vues, thèmes, banc d'essai.
  async function fullJourney(page: Page): Promise<void> {
    await openLocal(page);
    await expect(page.getByTestId('engine-status')).toHaveAttribute('data-state', 'ready');
    for (const id of [...VIEWS.slice(1), VIEWS[0]]) {
      await page.getByTestId(`nav-${id}`).click();
      await expect(page.getByTestId(`view-${id}`)).toBeVisible();
    }
    for (const theme of ['dark', 'light', 'auto']) {
      await page.getByTestId('theme-select').selectOption(theme);
      await expect(page.getByTestId('theme-select')).toHaveValue(theme);
    }
    await openBench(page);
    await expectAllCasesPass(page);
    await page.evaluate(async () => {
      await document.fonts.ready;
    });
  }

  // Contrat : « Aucune requête hors file: et blob: ». Les adresses « data: » (polices et images
  // intégrées au fichier) ne sont pas des requêtes réseau : Playwright les signale pourtant, comme
  // dans le parcours « hygiene » du lot L0, qui les écarte de la même façon.
  test('aucune requête ne sort du fichier : seulement file:, blob: et data:', async ({
    page,
    context,
  }) => {
    const urls: string[] = [];
    context.on('request', (request) => urls.push(request.url()));
    await fullJourney(page);

    expect(urls.length).toBeGreaterThan(0);
    const outside = urls.filter(
      (url) => !url.startsWith('file:') && !url.startsWith('blob:') && !url.startsWith('data:'),
    );
    expect(outside).toEqual([]);
  });

  test('le seul fichier lu sur le disque est labo-sono.html', async ({ page, context }) => {
    const urls: string[] = [];
    context.on('request', (request) => urls.push(request.url()));
    await fullJourney(page);

    const files = urls
      .filter((url) => url.startsWith('file:'))
      .map((url) => url.replace(/[?#].*$/, ''));
    expect(files.length).toBeGreaterThan(0);
    expect([...new Set(files)]).toEqual([LOCAL_URL]);
  });

  test('aucune requête échouée', async ({ page, context }) => {
    const failures: string[] = [];
    context.on('requestfailed', (request) => failures.push(request.url().slice(0, 120)));
    await fullJourney(page);
    expect(failures).toEqual([]);
  });

  test('aucun service worker enregistré', async ({ page, context }) => {
    await fullJourney(page);
    expect(context.serviceWorkers()).toEqual([]);
    const registrations = await page.evaluate(async () => {
      if (!('serviceWorker' in navigator)) {
        return 0;
      }
      try {
        return (await navigator.serviceWorker.getRegistrations()).length;
      } catch {
        // En file://, le navigateur peut refuser l'accès aux enregistrements : il n'y en a donc pas.
        return 0;
      }
    });
    expect(registrations).toBe(0);
    expect(await page.evaluate(() => navigator.serviceWorker?.controller ?? null)).toBeNull();
  });
});

test.describe("banc d'essai dans la version locale", () => {
  test('les 50 cas passent aussi dans le fichier ouvert en file://', async ({ page }) => {
    await openLocal(page);
    await openBench(page);
    await expectAllCasesPass(page);
    await expect(page.getByTestId('offline-status')).toHaveAttribute('data-state', 'local');
  });
});

// Contrat, partie 8, point 44 : « Les parcours prouvent que la valeur "Calculé" vient du moteur.
// [...] La preuve vaut pour la PWA et pour la version locale. » Mêmes parcours que pour la PWA
// (banc-essai.spec.ts et banc-essai-preuve.spec.ts), sur le fichier ouvert en file://, où le Worker
// est démarré depuis un Blob.
test.describe('preuve du calcul dans la version locale', () => {
  test('les 50 cas partent vers le Worker : 34 « evaluate », 16 « bench-conversion », autant de réponses', async ({
    page,
  }) => {
    await expectBenchTalksToWorker(page, openLocal);
    await expect(page.getByTestId('offline-status')).toHaveAttribute('data-state', 'local');
  });

  test('une réponse « state » décalée de +0,25 dB : cas 29 non retrouvé, valeur faussée affichée', async ({
    page,
  }) => {
    await expectFalsifiedStateIsShown(page, openLocal);
  });

  test('une réponse de conversion décalée de +0,25 dB : cas 3 non retrouvé, valeur faussée affichée', async ({
    page,
  }) => {
    await expectFalsifiedConversionIsShown(page, openLocal);
  });

  test('une réponse « error » à la place d’un état : cas 30 en échec, non calculé, message affiché', async ({
    page,
  }) => {
    await expectEngineErrorIsShown(page, openLocal, 30);
  });

  test('une réponse « error » à la place d’une conversion : cas 4 en échec, non calculé, message affiché', async ({
    page,
  }) => {
    await expectEngineErrorIsShown(page, openLocal, 4);
  });
});

test.describe('lien de téléchargement', () => {
  async function openPwa(page: Page): Promise<void> {
    await page.goto('./');
    await expect(page.getByTestId('view-plateau')).toBeVisible();
  }

  test('la PWA propose le lien « Télécharger la version locale »', async ({ page }) => {
    await openPwa(page);
    const link = page.getByTestId('download-local');
    await expect(link).toBeVisible();
    await expect(link).toHaveText(DOWNLOAD_LINK_TEXT);
    await expect(page.getByRole('link', { name: DOWNLOAD_LINK_TEXT })).toHaveCount(1);
    expect(await link.evaluate((element) => element.tagName)).toBe('A');
  });

  test('le lien porte l’attribut « download » et une adresse relative', async ({
    page,
    baseURL,
  }) => {
    await openPwa(page);
    const link = page.getByTestId('download-local');
    await expect(link).toHaveAttribute('download', /.*/);
    // Adresse relative : elle suit le dossier de déploiement (site principal ou aperçu de branche).
    expect(await link.getAttribute('href')).toBe(DOWNLOAD_PATH);
    expect(await link.evaluate((element) => (element as HTMLAnchorElement).href)).toBe(
      new URL(DOWNLOAD_PATH, baseURL).href,
    );
  });

  test('le lien reste présent dans les cinq vues et s’atteint au clavier', async ({ page }) => {
    await openPwa(page);
    for (const id of VIEWS) {
      await page.getByTestId(`nav-${id}`).click();
      await expect(page.getByTestId('download-local')).toBeVisible();
    }
    await page.getByTestId('download-local').focus();
    expect(
      await page.evaluate(() => document.activeElement?.getAttribute('data-testid') ?? null),
    ).toBe('download-local');
  });

  test('le fichier servi à telecharger/labo-sono.html est celui de la construction', async ({
    request,
  }) => {
    expectLocalBuild();
    const response = await request.get(DOWNLOAD_PATH);
    expect(response.status()).toBe(200);
    expect(response.headers()['content-type'] ?? '').toContain('text/html');
    expect((await response.body()).equals(readFileSync(LOCAL_FILE))).toBe(true);
  });

  test('un clic sur le lien télécharge ce même fichier, sous le nom labo-sono.html', async ({
    page,
  }) => {
    expectLocalBuild();
    await openPwa(page);
    // Service worker actif : le téléchargement ne doit pas être détourné par le cache.
    await expect(page.getByTestId('offline-status')).toHaveAttribute('data-state', 'ready', {
      timeout: 30_000,
    });
    const [download] = await Promise.all([
      page.waitForEvent('download'),
      page.getByTestId('download-local').click(),
    ]);
    expect(download.suggestedFilename()).toBe('labo-sono.html');
    const saved = await download.path();
    expect(readFileSync(saved).equals(readFileSync(LOCAL_FILE))).toBe(true);
    // Le clic ne quitte pas l'application.
    await expect(page.getByTestId('view-plateau')).toBeVisible();
  });

  test("le fichier n'entre pas dans le cache du service worker", async ({ page }) => {
    await openPwa(page);
    await expect(page.getByTestId('offline-status')).toHaveAttribute('data-state', 'ready', {
      timeout: 30_000,
    });
    const cached = await page.evaluate(async () => {
      const urls: string[] = [];
      for (const name of await caches.keys()) {
        const cache = await caches.open(name);
        for (const entry of await cache.keys()) {
          urls.push(entry.url);
        }
      }
      return urls;
    });
    expect(cached.length).toBeGreaterThan(0);
    expect(
      cached.filter((url) => url.includes('telecharger') || url.includes('labo-sono.html')),
    ).toEqual([]);
  });

  test('la PWA ne change pas : « offline-status » y garde ses états du lot L0', async ({
    page,
  }) => {
    await openPwa(page);
    const status = page.getByTestId('offline-status');
    await expect(status).toHaveAttribute('data-state', 'ready', { timeout: 30_000 });
    await expect(status).toHaveText('Disponible hors ligne');
  });

  test('la version locale ne propose pas le lien', async ({ page }) => {
    await openLocal(page);
    await expect(page.getByTestId('engine-status')).toHaveAttribute('data-state', 'ready');
    await expect(page.getByTestId('offline-status')).toHaveAttribute('data-state', 'local');
    await expect(page.getByTestId('download-local')).toHaveCount(0);
    await expect(page.getByText(DOWNLOAD_LINK_TEXT)).toHaveCount(0);
  });
});

test.describe('capture du lot L1 : version locale', () => {
  test('vue Plateau de la version locale, thème clair', async ({ page }, testInfo) => {
    await openLocal(page);
    await page.getByTestId('theme-select').selectOption('light');
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
    await expect(page.getByTestId('engine-status')).toHaveAttribute('data-state', 'ready');
    await expect(page.getByTestId('offline-status')).toHaveAttribute('data-state', 'local');
    await settle(page);
    const image = await capture(page, testInfo, 'version-locale-plateau-clair');
    expect(pngSize(image)).toEqual(projectSize(testInfo));
  });
});
