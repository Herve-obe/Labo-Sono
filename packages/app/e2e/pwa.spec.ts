// Application web progressive : manifeste, icônes, service worker, fonctionnement hors ligne
// (contrat du lot L0, paragraphe 3 ; critère d'acceptation du lot L0 dans le PRD, section 11 :
// « l'application s'installe et s'ouvre hors ligne »).
import { expect, test } from '@playwright/test';
import type { ConsoleMessage, Page } from '@playwright/test';

interface ManifestIcon {
  src: string;
  sizes: string;
  type?: string;
  purpose?: string;
}

interface Manifest {
  name?: unknown;
  short_name?: unknown;
  lang?: unknown;
  display?: unknown;
  description?: unknown;
  start_url?: unknown;
  scope?: unknown;
  theme_color?: unknown;
  background_color?: unknown;
  icons?: ManifestIcon[];
}

// Polices embarquées exigées par le contrat : famille et graisses.
const FONTS = [
  { family: 'Barlow', weights: [400, 500, 600] },
  { family: 'Barlow Condensed', weights: [500, 600, 700] },
  { family: 'JetBrains Mono', weights: [400, 500] },
];

function requireBaseURL(baseURL: string | undefined): string {
  if (baseURL === undefined) {
    throw new Error('baseURL doit être définie dans playwright.config.ts');
  }
  return baseURL;
}

// Largeur et hauteur d'une image PNG, lues dans son en-tête : 8 octets de signature, puis le bloc
// IHDR dont la largeur occupe les octets 16 à 19 et la hauteur les octets 20 à 23 (gros-boutiste).
function pngSize(file: Buffer): { width: number; height: number } {
  expect(file.subarray(0, 8).toString('hex')).toBe('89504e470d0a1a0a');
  return { width: file.readUInt32BE(16), height: file.readUInt32BE(20) };
}

async function openApp(page: Page): Promise<void> {
  await page.goto('./');
  await expect(page.getByTestId('view-plateau')).toBeVisible();
}

// Première visite menée à son terme : moteur prêt, service worker aux commandes, cache rempli.
async function openAppReadyForOffline(page: Page): Promise<void> {
  await openApp(page);
  await expect(page.getByTestId('engine-status')).toHaveAttribute('data-state', 'ready');
  await expect(page.getByTestId('offline-status')).toHaveAttribute('data-state', 'ready', {
    timeout: 30_000,
  });
}

// Adresse absolue du manifeste, lue dans la balise <link rel="manifest">.
async function manifestUrl(page: Page): Promise<string> {
  const link = page.locator('link[rel="manifest"]');
  await expect(link).toHaveCount(1);
  return link.evaluate((element) => (element as HTMLLinkElement).href);
}

async function fetchManifest(page: Page): Promise<{ url: string; manifest: Manifest }> {
  const url = await manifestUrl(page);
  const response = await page.request.get(url);
  expect(response.status(), url).toBe(200);
  return { url, manifest: (await response.json()) as Manifest };
}

function findIcon(manifest: Manifest, sizes: string, purpose: 'any' | 'maskable'): ManifestIcon {
  // Sans champ « purpose », une icône vaut « any » (norme du manifeste d'application web).
  const icon = (manifest.icons ?? []).find(
    (candidate) => candidate.sizes === sizes && (candidate.purpose ?? 'any') === purpose,
  );
  if (icon === undefined) {
    throw new Error(`icône ${sizes} « ${purpose} » absente du manifeste`);
  }
  return icon;
}

// Adresses absolues de tout ce que le navigateur doit pouvoir retrouver hors ligne en plus des
// fichiers chargés par la page : manifeste, icônes du manifeste, icônes déclarées dans la page.
async function installableAssetUrls(page: Page): Promise<string[]> {
  const { url, manifest } = await fetchManifest(page);
  const iconUrls = (manifest.icons ?? []).map((icon) => new URL(icon.src, url).href);
  const linkUrls = await page
    .locator('link[rel~="icon"], link[rel="apple-touch-icon"]')
    .evaluateAll((elements) => elements.map((element) => (element as HTMLLinkElement).href));
  return [...new Set([url, ...iconUrls, ...linkUrls])];
}

test.describe('manifeste', () => {
  test('la page déclare un manifeste servi sous le dossier de déploiement', async ({
    page,
    baseURL,
  }) => {
    await openApp(page);
    const url = await manifestUrl(page);
    expect(url.startsWith(requireBaseURL(baseURL)), url).toBe(true);

    const response = await page.request.get(url);
    expect(response.status()).toBe(200);
    const manifest: unknown = await response.json();
    expect(typeof manifest).toBe('object');
    expect(manifest).not.toBeNull();
  });

  test('le manifeste décrit Labo Sono : nom, langue, affichage autonome, couleurs', async ({
    page,
  }) => {
    await openApp(page);
    const { manifest } = await fetchManifest(page);
    expect(manifest.name).toBe('Labo Sono');
    expect(manifest.short_name).toBe('Labo Sono');
    expect(manifest.lang).toBe('fr');
    expect(manifest.display).toBe('standalone');
    for (const field of ['description', 'theme_color', 'background_color'] as const) {
      const value = manifest[field];
      expect(typeof value, field).toBe('string');
      expect(String(value).trim().length, field).toBeGreaterThan(0);
    }
  });

  test("la description du manifeste n'est pas en anglais", async ({ page }) => {
    await openApp(page);
    const { manifest } = await fetchManifest(page);
    // Garde-fou : le contrat demande une description en français, ce qu'un test ne peut pas
    // prouver entièrement. Aucun mot-outil anglais ne doit y figurer.
    expect(String(manifest.description)).not.toMatch(/\b(the|and|of|for|with|to)\b/i);
  });

  test('start_url et scope désignent le dossier de déploiement', async ({ page, baseURL }) => {
    const base = requireBaseURL(baseURL);
    await openApp(page);
    const { url, manifest } = await fetchManifest(page);
    expect(typeof manifest.start_url).toBe('string');
    expect(typeof manifest.scope).toBe('string');

    const scope = new URL(String(manifest.scope), url).href;
    const startUrl = new URL(String(manifest.start_url), url).href;
    expect(scope).toBe(base);
    expect(startUrl.startsWith(base), startUrl).toBe(true);

    // L'adresse de démarrage ouvre bien l'application.
    await page.goto(startUrl);
    await expect(page.getByTestId('view-plateau')).toBeVisible();
    await expect(page.getByTestId('app-title')).toContainText('Labo Sono');
  });

  test('la couleur du thème est aussi déclarée dans la page', async ({ page }) => {
    await openApp(page);
    const meta = page.locator('meta[name="theme-color"]');
    expect(await meta.count()).toBeGreaterThanOrEqual(1);
    await expect(meta.first()).toHaveAttribute('content', /\S/);
  });
});

test.describe('icônes', () => {
  const MANIFEST_ICONS = [
    { sizes: '192x192', purpose: 'any', pixels: 192 },
    { sizes: '512x512', purpose: 'any', pixels: 512 },
    { sizes: '512x512', purpose: 'maskable', pixels: 512 },
  ] as const;

  for (const expected of MANIFEST_ICONS) {
    test(`le manifeste fournit une icône PNG ${expected.sizes} « ${expected.purpose} » aux bonnes dimensions`, async ({
      page,
      baseURL,
    }) => {
      await openApp(page);
      const { url, manifest } = await fetchManifest(page);
      const icon = findIcon(manifest, expected.sizes, expected.purpose);
      expect(icon.type).toBe('image/png');

      const iconUrl = new URL(icon.src, url).href;
      expect(iconUrl.startsWith(requireBaseURL(baseURL)), iconUrl).toBe(true);
      const response = await page.request.get(iconUrl);
      expect(response.status(), iconUrl).toBe(200);
      expect(response.headers()['content-type']).toContain('image/png');
      expect(pngSize(await response.body())).toEqual({
        width: expected.pixels,
        height: expected.pixels,
      });
    });
  }

  test('la page déclare une icône apple-touch-icon PNG de 180 × 180', async ({ page, baseURL }) => {
    await openApp(page);
    const link = page.locator('link[rel="apple-touch-icon"]');
    await expect(link).toHaveCount(1);
    const url = await link.evaluate((element) => (element as HTMLLinkElement).href);
    expect(url.startsWith(requireBaseURL(baseURL)), url).toBe(true);

    const response = await page.request.get(url);
    expect(response.status(), url).toBe(200);
    expect(response.headers()['content-type']).toContain('image/png');
    expect(pngSize(await response.body())).toEqual({ width: 180, height: 180 });
  });

  test('la page déclare un favicon servi sous le dossier de déploiement', async ({
    page,
    baseURL,
  }) => {
    await openApp(page);
    const links = page.locator('link[rel~="icon"]');
    expect(await links.count()).toBeGreaterThanOrEqual(1);
    const urls = await links.evaluateAll((elements) =>
      elements.map((element) => (element as HTMLLinkElement).href),
    );
    for (const url of urls) {
      expect(url.startsWith(requireBaseURL(baseURL)), url).toBe(true);
      const response = await page.request.get(url);
      expect(response.status(), url).toBe(200);
      expect(response.headers()['content-type']).toMatch(/^image\//);
    }
  });
});

test.describe('service worker', () => {
  test('un service worker actif contrôle la page dès la première visite', async ({
    page,
    baseURL,
  }) => {
    const base = requireBaseURL(baseURL);
    await openAppReadyForOffline(page);

    const registration = await page.evaluate(async () => {
      const ready = await navigator.serviceWorker.ready;
      return {
        scope: ready.scope,
        activeState: ready.active?.state ?? null,
        scriptURL: ready.active?.scriptURL ?? null,
        controllerURL: navigator.serviceWorker.controller?.scriptURL ?? null,
      };
    });
    // Portée limitée au dossier de déploiement, script servi dans ce dossier.
    expect(registration.scope).toBe(base);
    expect(registration.activeState).toBe('activated');
    expect(registration.scriptURL?.startsWith(base), String(registration.scriptURL)).toBe(true);
    // Sans rechargement, la page est déjà contrôlée par ce service worker.
    expect(registration.controllerURL).toBe(registration.scriptURL);
  });

  test("l'état « ready » annonce « Disponible hors ligne »", async ({ page }) => {
    await openApp(page);
    const status = page.getByTestId('offline-status');
    await expect(status).toBeVisible();
    await expect(status).toHaveAttribute('data-state', /^(pending|ready)$/);
    await expect(status).toHaveAttribute('data-state', 'ready', { timeout: 30_000 });
    await expect(status).toContainText('Disponible hors ligne');
  });

  test("l'état « ready » est retrouvé après un rechargement", async ({ page }) => {
    await openAppReadyForOffline(page);
    await page.reload();
    await expect(page.getByTestId('view-plateau')).toBeVisible();
    await expect(page.getByTestId('offline-status')).toHaveAttribute('data-state', 'ready', {
      timeout: 30_000,
    });
    await expect(page.getByTestId('offline-status')).toContainText('Disponible hors ligne');
  });

  test("sans service worker dans le navigateur, l'état est « unsupported » et l'application fonctionne", async ({
    page,
  }) => {
    const pageErrors: string[] = [];
    page.on('pageerror', (error) => pageErrors.push(error.message));
    // Navigateur sans service worker : la propriété navigator.serviceWorker n'existe pas.
    await page.addInitScript(() => {
      Reflect.deleteProperty(Navigator.prototype, 'serviceWorker');
    });
    await openApp(page);
    expect(await page.evaluate(() => 'serviceWorker' in navigator)).toBe(false);

    await expect(page.getByTestId('offline-status')).toHaveAttribute('data-state', 'unsupported');
    await expect(page.getByTestId('engine-status')).toHaveAttribute('data-state', 'ready');
    await page.getByTestId('nav-console').click();
    await expect(page.getByTestId('view-console')).toBeVisible();
    expect(pageErrors).toEqual([]);
  });
});

test.describe('hors ligne', () => {
  test("après une première visite, un rechargement sans réseau réaffiche l'application complète", async ({
    page,
    context,
  }) => {
    await openAppReadyForOffline(page);
    const serviceWorkerUrl = await page.evaluate(
      () => navigator.serviceWorker.controller?.scriptURL ?? '',
    );

    await context.setOffline(true);
    // Sans réseau, le navigateur ne peut pas vérifier si le service worker a changé : l'échec de
    // cette vérification, qui porte sur le script du service worker lui-même, n'est pas une erreur
    // de l'application. Tout autre échec en est une.
    const consoleErrors: string[] = [];
    const pageErrors: string[] = [];
    const failedRequests: string[] = [];
    page.on('console', (message: ConsoleMessage) => {
      if (message.type() === 'error' && message.location().url !== serviceWorkerUrl) {
        consoleErrors.push(message.text());
      }
    });
    page.on('pageerror', (error) => pageErrors.push(error.message));
    page.on('requestfailed', (request) => {
      if (request.url() !== serviceWorkerUrl) {
        failedRequests.push(`${request.failure()?.errorText ?? 'échec'} ${request.url()}`);
      }
    });

    await page.reload();
    expect(await page.evaluate(() => navigator.onLine)).toBe(false);

    // Application complète : marque, navigation, vue par défaut, thème, barre d'état.
    await expect(page).toHaveTitle('Labo Sono');
    await expect(page.getByTestId('app-title')).toContainText('Labo Sono');
    await expect(page.locator('[data-testid^="nav-"]')).toHaveCount(5);
    await expect(page.getByTestId('view-plateau')).toBeVisible();
    await expect(page.getByTestId('theme-select')).toBeVisible();
    // Le moteur redémarre dans son Worker, lui aussi tiré du cache.
    await expect(page.getByTestId('engine-status')).toHaveAttribute('data-state', 'ready');
    await expect(page.getByTestId('offline-status')).toHaveAttribute('data-state', 'ready');

    // Les cinq vues s'ouvrent sans réseau.
    for (const id of ['console', 'racks', 'exercices', 'memo', 'plateau']) {
      await page.getByTestId(`nav-${id}`).click();
      await expect(page.getByTestId(`view-${id}`)).toBeVisible();
    }
    await page.evaluate(async () => {
      await document.fonts.ready;
    });

    expect(failedRequests).toEqual([]);
    expect(pageErrors).toEqual([]);
    expect(consoleErrors).toEqual([]);
  });

  test("sans réseau, l'application s'ouvre aussi dans un nouvel onglet", async ({
    page,
    context,
  }) => {
    await openAppReadyForOffline(page);
    await context.setOffline(true);

    const secondPage = await context.newPage();
    await secondPage.goto('./');
    await expect(secondPage.getByTestId('view-plateau')).toBeVisible();
    await expect(secondPage.getByTestId('app-title')).toContainText('Labo Sono');
    await expect(secondPage.getByTestId('engine-status')).toHaveAttribute('data-state', 'ready');
    await expect(secondPage.getByTestId('offline-status')).toHaveAttribute('data-state', 'ready');
  });

  test('sans réseau, le thème mémorisé est restauré', async ({ page, context }) => {
    await openAppReadyForOffline(page);
    await page.getByTestId('theme-select').selectOption('dark');
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');

    await context.setOffline(true);
    await page.reload();
    await expect(page.getByTestId('view-plateau')).toBeVisible();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
    await expect(page.getByTestId('theme-select')).toHaveValue('dark');
  });

  test('sans réseau, le manifeste et les icônes restent disponibles', async ({ page, context }) => {
    await openAppReadyForOffline(page);
    const urls = await installableAssetUrls(page);
    // Manifeste, trois icônes du manifeste au moins, icône apple-touch-icon, favicon.
    expect(urls.length).toBeGreaterThanOrEqual(5);

    await context.setOffline(true);
    await page.reload();
    await expect(page.getByTestId('view-plateau')).toBeVisible();

    // Requêtes faites par la page elle-même : elles passent par le service worker.
    const results = await page.evaluate(async (targets) => {
      const outcomes: { url: string; ok: boolean }[] = [];
      for (const url of targets) {
        try {
          const response = await fetch(url);
          outcomes.push({ url, ok: response.ok });
        } catch {
          outcomes.push({ url, ok: false });
        }
      }
      return outcomes;
    }, urls);
    expect(results.filter((result) => !result.ok)).toEqual([]);
  });

  test('sans réseau, toutes les polices embarquées se chargent', async ({ page, context }) => {
    await openAppReadyForOffline(page);
    await context.setOffline(true);
    await page.reload();
    await expect(page.getByTestId('view-plateau')).toBeVisible();

    const results = await page.evaluate(async (fonts) => {
      const outcomes: { font: string; loaded: number }[] = [];
      for (const { family, weights } of fonts) {
        for (const weight of weights) {
          const font = `normal ${weight} 16px "${family}"`;
          try {
            const faces = await document.fonts.load(font, 'Labo Sono é');
            outcomes.push({ font, loaded: faces.length });
          } catch {
            outcomes.push({ font, loaded: 0 });
          }
        }
      }
      return outcomes;
    }, FONTS);
    expect(results.filter((result) => result.loaded === 0)).toEqual([]);
    expect(results).toHaveLength(8);
  });

  test("sans réseau, le service worker ne répond pas pour les adresses d'aperçu (apercu/)", async ({
    page,
    context,
  }) => {
    await openAppReadyForOffline(page);
    await context.setOffline(true);

    // Les aperçus de branche vivent sous apercu/<branche>/ avec leur propre service worker :
    // celui de la racine ne doit pas servir sa propre page à leur place.
    const previewPage = await context.newPage();
    const served = await previewPage.goto('./apercu/lot-L0-socle/').then(
      (response) => response !== null && response.ok(),
      () => false,
    );
    expect(served).toBe(false);
    await expect(previewPage.getByTestId('app-title')).toHaveCount(0);
  });
});
