// Propreté du site servi : aucune requête vers un autre domaine, aucune erreur dans la console,
// site non indexé, polices embarquées (contrat du lot L0, paragraphe 3 ; décisions D-004 et D-005).
import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';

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

// Parcours complet du lot L0 : première visite jusqu'à la disponibilité hors ligne, les cinq vues,
// les trois thèmes, puis un rechargement (page alors servie par le service worker).
async function fullJourney(page: Page): Promise<void> {
  await page.goto('./');
  await expect(page.getByTestId('view-plateau')).toBeVisible();
  await expect(page.getByTestId('engine-status')).toHaveAttribute('data-state', 'ready');
  await expect(page.getByTestId('offline-status')).toHaveAttribute('data-state', 'ready', {
    timeout: 30_000,
  });

  for (const id of ['console', 'racks', 'exercices', 'memo', 'plateau']) {
    await page.getByTestId(`nav-${id}`).click();
    await expect(page.getByTestId(`view-${id}`)).toBeVisible();
  }
  for (const theme of ['dark', 'light', 'auto']) {
    await page.getByTestId('theme-select').selectOption(theme);
    await expect(page.getByTestId('theme-select')).toHaveValue(theme);
  }
  await page.evaluate(async () => {
    await document.fonts.ready;
  });

  await page.reload();
  await expect(page.getByTestId('view-plateau')).toBeVisible();
  await expect(page.getByTestId('engine-status')).toHaveAttribute('data-state', 'ready');
  await expect(page.getByTestId('offline-status')).toHaveAttribute('data-state', 'ready', {
    timeout: 30_000,
  });
  await page.evaluate(async () => {
    await document.fonts.ready;
  });
}

test.describe('réseau', () => {
  test('aucune requête ne sort du site ni du dossier de déploiement', async ({
    page,
    context,
    baseURL,
  }) => {
    const base = requireBaseURL(baseURL);
    const origin = new URL(base).origin;
    const urls: string[] = [];
    // Requêtes de la page, du Worker du moteur et du service worker.
    context.on('request', (request) => urls.push(request.url()));

    await fullJourney(page);

    const network = urls.filter((url) => !url.startsWith('data:') && !url.startsWith('blob:'));
    expect(network.length).toBeGreaterThan(0);
    // Aucun autre domaine : polices, scripts et styles sont embarqués.
    expect(network.filter((url) => new URL(url).origin !== origin)).toEqual([]);
    // Tous les chemins restent sous le sous-dossier de déploiement.
    expect(network.filter((url) => !url.startsWith(base))).toEqual([]);
  });

  test('toutes les requêtes aboutissent', async ({ page, context }) => {
    const failures: string[] = [];
    context.on('response', (response) => {
      if (response.status() >= 400) {
        failures.push(`${response.status()} ${response.url()}`);
      }
    });
    context.on('requestfailed', (request) => {
      // Un rechargement interrompt les requêtes encore en cours : ce n'est pas un échec du site.
      const reason = request.failure()?.errorText ?? 'échec';
      if (reason !== 'net::ERR_ABORTED') {
        failures.push(`${reason} ${request.url()}`);
      }
    });

    await fullJourney(page);
    expect(failures).toEqual([]);
  });

  test('les polices sont servies par le site, au format woff2', async ({ page, baseURL }) => {
    const base = requireBaseURL(baseURL);
    const fontUrls: string[] = [];
    page.on('request', (request) => {
      if (request.resourceType() === 'font') {
        fontUrls.push(request.url());
      }
    });

    await page.goto('./');
    await expect(page.getByTestId('view-plateau')).toBeVisible();
    await page.evaluate(async () => {
      await document.fonts.ready;
    });

    expect(fontUrls.length).toBeGreaterThan(0);
    for (const url of fontUrls) {
      expect(url.startsWith(base), url).toBe(true);
      expect(new URL(url).pathname.endsWith('.woff2'), url).toBe(true);
    }
  });
});

test.describe('console du navigateur', () => {
  test('aucune erreur pendant le parcours complet', async ({ page }) => {
    const errors: string[] = [];
    page.on('console', (message) => {
      if (message.type() === 'error') {
        errors.push(`console : ${message.text()}`);
      }
    });
    page.on('pageerror', (error) => errors.push(`exception : ${error.message}`));

    await fullJourney(page);
    expect(errors).toEqual([]);
  });
});

test.describe('polices embarquées', () => {
  test('les trois familles sont déclarées avec les graisses du contrat', async ({ page }) => {
    await page.goto('./');
    await expect(page.getByTestId('view-plateau')).toBeVisible();

    const declared = await page.evaluate(async () => {
      await document.fonts.ready;
      return Array.from(document.fonts, (face) => ({
        family: face.family.replace(/["']/g, ''),
        weight: face.weight,
        style: face.style,
      }));
    });
    for (const { family, weights } of FONTS) {
      for (const weight of weights) {
        const found = declared.some(
          (face) =>
            face.family === family && face.weight === String(weight) && face.style === 'normal',
        );
        expect(found, `${family} ${weight}`).toBe(true);
      }
    }
  });

  test('chaque police embarquée se charge', async ({ page }) => {
    await page.goto('./');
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

  test('le texte courant utilise la police Barlow', async ({ page }) => {
    await page.goto('./');
    await expect(page.getByTestId('view-plateau')).toBeVisible();
    const fontFamily = await page.evaluate(() => getComputedStyle(document.body).fontFamily);
    // Première famille de la liste : Barlow, et non Barlow Condensed.
    expect(fontFamily.replace(/["']/g, '').split(',')[0]?.trim()).toBe('Barlow');
  });
});

test.describe('site non indexé', () => {
  test('la page porte la balise robots « noindex, nofollow »', async ({ page }) => {
    await page.goto('./');
    const meta = page.locator('meta[name="robots"]');
    await expect(meta).toHaveCount(1);
    await expect(meta).toHaveAttribute('content', 'noindex, nofollow');
  });

  test('la balise robots est dans le HTML servi, avant tout script', async ({ request }) => {
    // Les robots lisent le fichier HTML : la balise ne doit pas dépendre de l'exécution d'un script.
    const response = await request.get('./');
    expect(response.status()).toBe(200);
    const html = await response.text();

    const tag = /<meta\b[^>]*\bname=["']robots["'][^>]*>/i.exec(html)?.[0] ?? '';
    expect(tag).toMatch(/content=["']noindex, nofollow["']/i);
    expect(html).toMatch(/<html\b[^>]*\blang=["']fr["']/i);
    expect(html).toMatch(/<title>Labo Sono<\/title>/);
    expect(html).toMatch(/<meta\b[^>]*\bname=["']theme-color["'][^>]*>/i);
    expect(html).toMatch(/<link\b[^>]*\brel=["']manifest["'][^>]*>/i);
  });

  test('robots.txt interdit tout le site à tous les robots', async ({ request }) => {
    const response = await request.get('./robots.txt');
    expect(response.status()).toBe(200);
    expect(response.headers()['content-type']).toContain('text/plain');

    const lines = (await response.text())
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter((line) => line !== '' && !line.startsWith('#'));
    expect(lines).toEqual(['User-agent: *', 'Disallow: /']);
  });
});
