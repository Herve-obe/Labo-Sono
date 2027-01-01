// Version locale de Labo Sono : un seul fichier HTML, ouvert par double-clic (contrat du lot L1,
// partie 4, « Version locale » ; D-020, D-026), et son plateau (contrat du lot L2, partie 5,
// point 5 : « pose, câblage, sauvegarde, export et import en file://, sans requête réseau »).
//
// « pnpm build:local produit un seul fichier packages/app/local/dist/labo-sono.html, sans aucun
// autre fichier à côté : scripts, styles, polices et Worker y sont intégrés. Il s'ouvre en
// file://, ne fait aucune requête réseau et n'enregistre pas de service worker. »
//
// Ces parcours ouvrent le fichier construit : « pnpm e2e construit la version locale avant les
// parcours qui l'ouvrent ».
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import path from 'node:path';
import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import { crashEngineWorker, watchEngineWorker } from './support/engine-worker';
import {
  buildVoiceLine,
  DOCUMENT_KEYS,
  EXPORT_FILE_NAME,
  LOCAL_FILE,
  LOCAL_URL,
  openLocalPlateau,
  reloadPlateau,
} from './support/plateau';
import type { Plateau, StoredDocument, VoiceLine } from './support/plateau';
import { capture, pngSize, projectSize, settle } from './support/screen';

const LOCAL_DIR = path.dirname(LOCAL_FILE);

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

// Export du plateau : texte du fichier téléchargé.
async function exportLocal(page: Page): Promise<string> {
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.getByTestId('export-document').click(),
  ]);
  return readFileSync(await download.path(), 'utf8');
}

async function importLocal(page: Page, text: string): Promise<void> {
  await page.getByTestId('import-file').setInputFiles({
    name: EXPORT_FILE_NAME,
    mimeType: 'application/json',
    buffer: Buffer.from(text, 'utf8'),
  });
}

// La ligne de la voix est sur le plateau : source, micro, entrée, câble de 5 m, visée.
async function expectVoiceLine(plateau: Plateau, line: VoiceLine): Promise<void> {
  await expect(plateau.source(line.voice)).toHaveAttribute('data-profile', 'sung-voice');
  await expect(plateau.device(line.microphone)).toHaveAttribute('data-def', 'mic-dynamic-vocal');
  await expect(plateau.device(line.input)).toHaveAttribute('data-def', 'input-mic');
  await expect(plateau.cable(line.cable)).toHaveAttribute('data-length', '5');
  await expect(plateau.page.getByTestId(`aim-${line.microphone}`)).toBeVisible();
}

// Le parcours complet du plateau (pose, câblage, export, import, rechargement) est plus long que
// les parcours du lot L1.
test.describe.configure({ timeout: 60_000 });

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
  // Parcours complet : ouverture, cinq vues, thèmes, puis plateau (pose, câblage, visée, sonde,
  // réglage, annulation, export, import, rechargement).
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
    const plateau = await openLocalPlateau(page);
    const line = await buildVoiceLine(plateau, { aim: true });
    await plateau.addProbe(line.cable);
    // Le niveau de jeu est choisi ici, pour que le calcul ne dépende pas du niveau que l'interface
    // donne à une source qu'on vient de poser.
    await plateau.selectSource(line.voice);
    await plateau.choose(page.getByTestId('inspector-effort'), 'high');
    await expect(plateau.source(line.voice)).toHaveAttribute('data-effort', 'high');
    // Niveau de crête à la sortie de l'entrée micro, calculé à la main (formules du lot L1,
    // valeurs du catalogue ; contrat du lot L2, parties 2.7, 7.5 et 7.6).
    //   Voix chantée forte : 84 dB SPL moyens à 1 m + 14 dB de facteur de crête = 98 dB SPL.
    //   Visée à 0,10 m, distance proposée par l'inspecteur (partie 7.6) :
    //     98 + 20 log(1 / 0,10) = 118 dB SPL ; pression : 10^((118 - 94) / 20) = 15,85 Pa.
    //   Micro chant, 1,85 mV/Pa : 29,32 mV, soit 20 log(0,02932 / 0,775) = -28,44 dBu à vide.
    //   Sortie de 300 Ω chargée par les 2 kΩ de l'entrée : 20 log(2000 / 2300) = -1,21 dB,
    //     soit -29,66 dBu à l'entrée.
    //   Gain de 0 dB, rien de branché derrière : -29,66 dBu en sortie. Port de nature ligne, signal
    //     passé par un étage actif, crête sous 0 dBu : « trop faible » (partie 2.7).
    //   Gain de 35 dB : -29,66 + 35 = +5,34 dBu, dans la fenêtre de 0 à +9 dBu et sous le niveau
    //     maximal de +22 dBu : « correct ».
    // (Au niveau moyen, 7 dB plus bas, le même gain donnerait -1,66 dBu : « trop faible ».)
    await plateau.expectStatus({ device: line.input, port: 'out' }, 'low');
    await plateau.selectDevice(line.input);
    await plateau.setNumber(plateau.param('gain'), 35);
    await plateau.expectStatus({ device: line.input, port: 'out' }, 'ok');
    await plateau.click(plateau.undo);
    await plateau.click(plateau.redo);
    const exported = await exportLocal(page);
    await importLocal(page, exported);
    await expect(plateau.cable(line.cable)).toBeVisible();
    const reloaded = await reloadPlateau(plateau);
    await expect(reloaded.cable(line.cable)).toBeVisible();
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

test.describe('plateau de la version locale', () => {
  test('la vue Plateau est complète : palette, plan, inspecteur, barre d’outils', async ({
    page,
  }) => {
    const plateau = await openLocalPlateau(page);
    expect(page.url().startsWith('file://')).toBe(true);
    for (const id of ['plateau', 'plateau-toolbar', 'palette', 'plan', 'inspector']) {
      await expect(page.getByTestId(id)).toBeVisible();
    }
    await expect(plateau.inspector).toHaveAttribute('data-kind', 'none');
    await expect(page.getByTestId('offline-status')).toHaveAttribute('data-state', 'local');
  });

  test('pose par clic et par glisser-déposer', async ({ page }) => {
    const plateau = await openLocalPlateau(page);
    const clicked = await plateau.poseDeviceByClick('input-mic');
    expect(clicked).toBe('d1');
    await expect(plateau.device(clicked)).toHaveAttribute('data-def', 'input-mic');
    const dropped = await plateau.poseDevice('amp-2ch', { xM: 12, yM: 9 });
    expect(dropped).toBe('d2');
    await expect.poll(() => plateau.devicePosition(dropped)).toEqual({ xM: 12, yM: 9 });
    const voice = await plateau.poseSource('sung-voice', { xM: 4, yM: 1 });
    await expect.poll(() => plateau.sourcePosition(voice)).toEqual({ xM: 4, yM: 1 });
  });

  test('câblage, visée et sonde : le moteur calcule le niveau dans le Worker', async ({ page }) => {
    const plateau = await openLocalPlateau(page);
    const line = await buildVoiceLine(plateau, { aim: true });
    await expect(plateau.cable(line.cable)).toHaveAttribute('data-def', 'xlr3-mf');
    await expect(plateau.cable(line.cable)).toHaveAttribute('data-length', '5');
    await plateau.selectSource(line.voice);
    await plateau.choose(page.getByTestId('inspector-effort'), 'high');
    const probe = await plateau.addProbe(line.cable);
    // Voix chantée forte à 0,10 m devant le micro chant, chargé par 2 kΩ : -29,66 dBu de crête
    // (calcul détaillé dans plateau-sonde.spec.ts).
    await plateau.expectLevel(page.getByTestId(`probe-${probe}-peak`), -29.66, 'dBu');
    expect(page.workers().length).toBeGreaterThan(0);
  });

  test('un refus mécanique est affiché, avec son code', async ({ page }) => {
    const plateau = await openLocalPlateau(page);
    const amp = await plateau.poseDevice('amp-2ch', { xM: 6, yM: 6 });
    const input = await plateau.poseDevice('input-mic', { xM: 10, yM: 6 });
    await plateau.link({ device: amp, port: 'out-1' }, { device: input, port: 'in' });
    await plateau.expectRefusal('no-cable-fits');
  });

  test('annuler et rétablir, par les boutons et au clavier', async ({ page }) => {
    const plateau = await openLocalPlateau(page);
    const id = await plateau.poseDevice('input-mic', { xM: 6, yM: 5 });
    await plateau.click(plateau.undo);
    await expect(plateau.device(id)).toBeHidden();
    await page.keyboard.press('Control+y');
    await expect(plateau.device(id)).toBeVisible();
    await page.keyboard.press('Control+z');
    await expect(plateau.device(id)).toBeHidden();
    await plateau.click(plateau.redo);
    await expect(plateau.device(id)).toBeVisible();
  });

  test('la sauvegarde locale est relue après un rechargement du fichier', async ({ page }) => {
    const first = await openLocalPlateau(page);
    const line = await buildVoiceLine(first, { aim: true });
    await expect.poll(() => first.stored((d) => d.installation.placements.length)).toBe(1);
    const before = await first.storedDocument();

    const plateau = await reloadPlateau(first);
    expect(page.url().startsWith('file://')).toBe(true);
    await expectVoiceLine(plateau, line);
    expect(await plateau.storedDocument()).toEqual(before);
    await expect(plateau.undo).toBeDisabled();
  });

  test('export : le fichier porte le nom du contrat et contient le document', async ({ page }) => {
    const plateau = await openLocalPlateau(page);
    await buildVoiceLine(plateau, { aim: true });
    await expect.poll(() => plateau.stored((d) => d.installation.placements.length)).toBe(1);
    const [download] = await Promise.all([
      page.waitForEvent('download'),
      page.getByTestId('export-document').click(),
    ]);
    expect(download.suggestedFilename()).toBe(EXPORT_FILE_NAME);
    const text = readFileSync(await download.path(), 'utf8');
    const document = JSON.parse(text) as StoredDocument;
    expect(Object.keys(document).sort()).toEqual([...DOCUMENT_KEYS]);
    expect(document).toEqual(await plateau.storedDocument());
    // Le clic ne quitte pas la page.
    expect(page.url().startsWith('file://')).toBe(true);
    await expect(page.getByTestId('plateau')).toBeVisible();
  });

  test('export puis import sur un plateau neuf : le plateau est retrouvé', async ({ page }) => {
    const plateau = await openLocalPlateau(page);
    const line = await buildVoiceLine(plateau, { aim: true });
    await expect.poll(() => plateau.stored((d) => d.installation.placements.length)).toBe(1);
    const exported = await exportLocal(page);

    await page.getByTestId('new-document').click();
    await page.getByTestId('new-document').click();
    await expect(plateau.device(line.input)).toBeHidden();

    await importLocal(page, exported);
    await expectVoiceLine(plateau, line);
    await expect.poll(() => plateau.storedDocument()).toEqual(JSON.parse(exported));
    // L'import s'annule.
    await page.keyboard.press('Control+z');
    await expect(plateau.device(line.input)).toBeHidden();
  });

  test('un fichier invalide est refusé à l’import : le plateau reste en place', async ({
    page,
  }) => {
    const plateau = await openLocalPlateau(page);
    const id = await plateau.poseDevice('input-mic', { xM: 6, yM: 5 });
    await importLocal(page, 'ceci est un texte, pas un plateau');
    await expect(plateau.toast).toBeVisible();
    await expect(plateau.toast).toHaveAttribute('role', 'status');
    await expect(plateau.device(id)).toBeVisible();
  });

  test('une panne du Worker passe la barre d’état en erreur', async ({ page }) => {
    await watchEngineWorker(page);
    await openLocalPlateau(page);
    expect(await crashEngineWorker(page)).toBeGreaterThanOrEqual(1);
    await expect(page.getByTestId('engine-status')).toHaveAttribute('data-state', 'error');
    await expect(page.getByTestId('offline-status')).toHaveAttribute('data-state', 'local');
  });

  test('aucun bandeau de mise à jour : la version locale n’a pas de service worker', async ({
    page,
  }) => {
    const plateau = await openLocalPlateau(page);
    await plateau.poseDevice('input-mic', { xM: 6, yM: 5 });
    await expect(page.getByTestId('update-available')).toHaveCount(0);
    await expect(page.getByTestId('update-apply')).toHaveCount(0);
  });

  test('le plateau ne produit aucune erreur dans la console', async ({ page }) => {
    const errors: string[] = [];
    page.on('console', (message) => {
      if (message.type() === 'error') {
        errors.push(message.text());
      }
    });
    page.on('pageerror', (error) => errors.push(error.message));
    const plateau = await openLocalPlateau(page);
    const line = await buildVoiceLine(plateau, { aim: true });
    await plateau.addProbe(line.cable);
    await importLocal(page, await exportLocal(page));
    await expectVoiceLine(plateau, line);
    expect(errors).toEqual([]);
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

// Le lot L1 est validé : sa capture versionnée, dans docs/captures/L1/, est une archive que ce
// parcours ne réécrit plus (D-046). L'image est toujours prise et contrôlée ; « capture » l'écrit
// dans le dossier de sortie de Playwright (voir support/screen.ts).
test.describe('capture du lot L1 : version locale', () => {
  test('vue Plateau de la version locale, thème clair', async ({ page }, testInfo) => {
    await openLocal(page);
    await page.getByTestId('theme-select').selectOption('light');
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
    await expect(page.getByTestId('engine-status')).toHaveAttribute('data-state', 'ready');
    await expect(page.getByTestId('offline-status')).toHaveAttribute('data-state', 'local');
    await settle(page);
    const image = await capture(page, testInfo, 'L1', 'version-locale-plateau-clair');
    expect(pngSize(image)).toEqual(projectSize(testInfo));
  });
});
