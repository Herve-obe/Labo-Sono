// Mise à jour proposée, jamais imposée (contrat du lot L2, partie 4.1 ; clôt O-6).
//
// « La PWA ne se recharge plus seule. Quand une nouvelle version est prête, un bandeau
// update-available propose "Mettre à jour maintenant" (update-apply) ou "Plus tard"
// (update-dismiss). Rien n'est rechargé sans clic. »
//
// Méthode : à la première visite, le parcours sert au navigateur un script de service worker
// vieilli d'une ligne de commentaire. La page demande ensuite au navigateur de vérifier sa version
// (registration.update()) : le navigateur lit alors le vrai script, le trouve différent et
// l'installe. C'est le déroulement d'une vraie mise à jour, sans réseau extérieur.
import { expect, test } from '@playwright/test';
import type { BrowserContext, Page } from '@playwright/test';
import { backgroundOf, chooseTheme, sameColor, THEMES } from './support/colors';
import { openPlateau } from './support/plateau';
import type { Plateau } from './support/plateau';

const SERVICE_WORKER_FILE = 'sw.js';
const OLDER_VERSION_SUFFIX = '\n// version precedente, servie par le parcours\n';

interface MarkedWindow {
  laboSonoSamePage?: boolean;
}

function requireBaseURL(baseURL: string | undefined): string {
  if (baseURL === undefined) {
    throw new Error('baseURL doit être définie dans playwright.config.ts');
  }
  return baseURL;
}

// Première visite avec un service worker « vieilli », menée jusqu'à ce qu'il contrôle la page.
async function openOnOlderVersion(
  context: BrowserContext,
  page: Page,
  baseURL: string | undefined,
): Promise<Plateau> {
  const scriptUrl = `${requireBaseURL(baseURL)}${SERVICE_WORKER_FILE}`;
  let served = 0;
  await context.route(scriptUrl, async (route) => {
    served += 1;
    const response = await route.fetch();
    await route.fulfill({ response, body: `${await response.text()}${OLDER_VERSION_SUFFIX}` });
  });
  const plateau = await openPlateau(page);
  await expect(page.getByTestId('offline-status')).toHaveAttribute('data-state', 'ready', {
    timeout: 30_000,
  });
  expect(served, 'le script du service worker doit avoir été intercepté').toBeGreaterThan(0);
  // Les lectures suivantes du script vont au vrai fichier.
  await context.unroute(scriptUrl);
  // Repère posé dans la page : un rechargement l'efface.
  await page.evaluate(() => {
    (window as unknown as MarkedWindow).laboSonoSamePage = true;
  });
  return plateau;
}

// Demande au navigateur de vérifier la version du service worker.
async function checkForUpdate(page: Page): Promise<void> {
  await page.evaluate(async () => {
    const registration = await navigator.serviceWorker.getRegistration();
    if (registration === undefined) {
      throw new Error('aucun service worker enregistré');
    }
    await registration.update();
  });
}

// La page n'a pas été rechargée depuis la pose du repère.
async function samePage(page: Page): Promise<boolean> {
  try {
    return await page.evaluate(() => (window as unknown as MarkedWindow).laboSonoSamePage === true);
  } catch {
    // La page se rechargeait pendant la lecture.
    return false;
  }
}

async function expectUpdateBanner(page: Page): Promise<void> {
  await expect(page.getByTestId('update-available')).toBeVisible({ timeout: 30_000 });
}

test.describe('mise à jour proposée', () => {
  test('sans nouvelle version, aucun bandeau', async ({ page }) => {
    await openPlateau(page);
    await expect(page.getByTestId('offline-status')).toHaveAttribute('data-state', 'ready', {
      timeout: 30_000,
    });
    // La vérification ne trouve rien : même script.
    await checkForUpdate(page);
    const pending = await page.evaluate(async () => {
      const registration = await navigator.serviceWorker.getRegistration();
      return registration?.installing !== null || registration.waiting !== null;
    });
    expect(pending).toBe(false);
    await expect(page.getByTestId('update-available')).toBeHidden();
    await expect(page.getByTestId('update-apply')).toBeHidden();
  });

  test('une nouvelle version prête est proposée par un bandeau, sans recharger la page', async ({
    context,
    page,
    baseURL,
  }) => {
    const plateau = await openOnOlderVersion(context, page, baseURL);
    const id = await plateau.poseDevice('input-mic', { xM: 6, yM: 5 });
    await plateau.selectDevice(id);

    await checkForUpdate(page);
    await expectUpdateBanner(page);

    const banner = page.getByTestId('update-available');
    await expect(banner).toContainText(/nouvelle version|mise à jour/i);
    const apply = page.getByTestId('update-apply');
    const dismiss = page.getByTestId('update-dismiss');
    await expect(apply).toBeVisible();
    await expect(apply).toBeEnabled();
    await expect(apply).toHaveAccessibleName(/mettre à jour maintenant/i);
    await expect(dismiss).toBeVisible();
    await expect(dismiss).toHaveAccessibleName(/plus tard/i);

    // Rien n'a été rechargé : le repère, le plateau et la sélection sont intacts.
    expect(await samePage(page)).toBe(true);
    await expect(plateau.device(id)).toHaveAttribute('data-selected', 'true');
    await expect(plateau.inspector).toHaveAttribute('data-kind', 'device');
  });

  test('tant que personne ne clique, la page reste en place et le plateau reste utilisable', async ({
    context,
    page,
    baseURL,
  }) => {
    const plateau = await openOnOlderVersion(context, page, baseURL);
    await checkForUpdate(page);
    await expectUpdateBanner(page);

    // Travail poursuivi sous le bandeau : pose, câble, changement de vue et retour.
    const microphone = await plateau.poseDevice('mic-dynamic-vocal', { xM: 4, yM: 5 });
    const input = await plateau.poseDevice('input-mic', { xM: 9, yM: 5 });
    const cable = await plateau.connect(
      { device: microphone, port: 'out' },
      { device: input, port: 'in' },
    );
    await page.getByTestId('nav-memo').click();
    await expect(page.getByTestId('view-memo')).toBeVisible();
    await expect(page.getByTestId('update-available')).toBeVisible();
    await page.getByTestId('nav-plateau').click();
    await expect(plateau.cable(cable)).toBeVisible();
    expect(await samePage(page)).toBe(true);
    await expect(page.getByTestId('update-available')).toBeVisible();
  });

  test('« Plus tard » ferme le bandeau sans recharger', async ({ context, page, baseURL }) => {
    const plateau = await openOnOlderVersion(context, page, baseURL);
    const id = await plateau.poseDevice('input-mic', { xM: 6, yM: 5 });
    await checkForUpdate(page);
    await expectUpdateBanner(page);

    await page.getByTestId('update-dismiss').click();
    await expect(page.getByTestId('update-available')).toBeHidden();
    expect(await samePage(page)).toBe(true);
    await expect(plateau.device(id)).toBeVisible();
    // Le plateau répond toujours : le moteur n'a pas été relancé.
    await expect(page.getByTestId('engine-status')).toHaveAttribute('data-state', 'ready');
    expect(await plateau.poseDevice('amp-2ch', { xM: 10, yM: 8 })).toBe('d2');
    expect(await samePage(page)).toBe(true);
  });

  test('« Mettre à jour maintenant » recharge la page, et le plateau sauvegardé est retrouvé', async ({
    context,
    page,
    baseURL,
  }) => {
    const plateau = await openOnOlderVersion(context, page, baseURL);
    const id = await plateau.poseDevice('input-mic', { xM: 6, yM: 5 });
    await expect.poll(() => plateau.devicePosition(id)).toEqual({ xM: 6, yM: 5 });
    await checkForUpdate(page);
    await expectUpdateBanner(page);

    await Promise.all([page.waitForEvent('load'), page.getByTestId('update-apply').click()]);
    await expect(page.getByTestId('plateau')).toBeVisible();
    await expect(page.getByTestId('engine-status')).toHaveAttribute('data-state', 'ready');
    // Le repère a disparu : la page a bien été rechargée.
    expect(await samePage(page)).toBe(false);
    // La nouvelle version est aux commandes : plus rien n'attend, plus de bandeau.
    await expect(page.getByTestId('offline-status')).toHaveAttribute('data-state', 'ready', {
      timeout: 30_000,
    });
    await expect
      .poll(() =>
        page.evaluate(async () => {
          const registration = await navigator.serviceWorker.getRegistration();
          return {
            waiting: registration?.waiting?.state ?? null,
            active: registration?.active?.state ?? null,
            controlled: navigator.serviceWorker.controller !== null,
          };
        }),
      )
      .toEqual({ waiting: null, active: 'activated', controlled: true });
    await expect(page.getByTestId('update-available')).toBeHidden();
    // Le plateau a été relu depuis la sauvegarde locale.
    await expect(plateau.device(id)).toHaveAttribute('data-def', 'input-mic');
  });

  test('le bandeau s’affiche aussi dans une autre vue que le Plateau', async ({
    context,
    page,
    baseURL,
  }) => {
    await openOnOlderVersion(context, page, baseURL);
    await page.getByTestId('nav-console').click();
    await expect(page.getByTestId('view-console')).toBeVisible();
    await checkForUpdate(page);
    await expectUpdateBanner(page);
    await expect(page.getByTestId('view-console')).toBeVisible();
    expect(await samePage(page)).toBe(true);
  });
});

// Contrat, partie 9.3, point 15 : « Le bandeau n'écrit "Ton plateau est sauvegardé" que si
// data-save vaut saved. Sinon il invite à exporter le plateau avant de mettre à jour. »
test.describe('bandeau de mise à jour et état de la sauvegarde (contrat, partie 9.3, point 15)', () => {
  test('plateau sauvegardé : le bandeau écrit « Ton plateau est sauvegardé »', async ({
    context,
    page,
    baseURL,
  }) => {
    const plateau = await openOnOlderVersion(context, page, baseURL);
    await plateau.poseDevice('input-mic', { xM: 6, yM: 5 });
    await plateau.expectSaveState('saved');

    await checkForUpdate(page);
    await expectUpdateBanner(page);
    const banner = page.getByTestId('update-available');
    await expect(banner).toContainText('Ton plateau est sauvegardé');
    await plateau.expectSaveState('saved');
  });

  // La sauvegarde échoue : chaque écriture dans IndexedDB est refusée, dès l'ouverture.
  test('sauvegarde en échec : le bandeau ne dit pas que le plateau est sauvegardé, il invite à l’exporter', async ({
    context,
    page,
    baseURL,
  }) => {
    await page.addInitScript(() => {
      const refuse = function refused(): IDBRequest<IDBValidKey> {
        throw new DOMException('Écriture impossible (parcours).', 'QuotaExceededError');
      };
      IDBObjectStore.prototype.put = refuse;
      IDBObjectStore.prototype.add = refuse;
    });
    const plateau = await openOnOlderVersion(context, page, baseURL);
    await plateau.poseDevice('input-mic', { xM: 6, yM: 5 });
    await plateau.expectSaveState('failed');

    await checkForUpdate(page);
    await expectUpdateBanner(page);
    const banner = page.getByTestId('update-available');
    await expect(banner).not.toContainText(/sauvegardé/i);
    await expect(banner).toContainText(/export/i);
    // Les deux choix restent proposés, et rien n'est rechargé.
    await expect(page.getByTestId('update-apply')).toBeVisible();
    await expect(page.getByTestId('update-dismiss')).toBeVisible();
    expect(await samePage(page)).toBe(true);
  });

  // Le texte suit l'état : bandeau affiché pendant que la sauvegarde est juste, puis une écriture
  // échoue. Le bandeau ne doit plus affirmer la sauvegarde.
  test('le texte du bandeau suit « data-save » quand la sauvegarde échoue après son affichage', async ({
    context,
    page,
    baseURL,
  }) => {
    const plateau = await openOnOlderVersion(context, page, baseURL);
    await plateau.expectSaveState('saved');
    await checkForUpdate(page);
    await expectUpdateBanner(page);
    const banner = page.getByTestId('update-available');
    await expect(banner).toContainText('Ton plateau est sauvegardé');

    await page.evaluate(() => {
      const refuse = function refused(): IDBRequest<IDBValidKey> {
        throw new DOMException('Écriture impossible (parcours).', 'QuotaExceededError');
      };
      IDBObjectStore.prototype.put = refuse;
      IDBObjectStore.prototype.add = refuse;
    });
    await plateau.poseDevice('input-mic', { xM: 6, yM: 5 });
    await plateau.expectSaveState('failed');
    await expect(banner).toBeVisible();
    await expect(banner).not.toContainText(/sauvegardé/i);
    await expect(banner).toContainText(/export/i);
  });
});

// Contrat, partie 9.3, point 25 : « L'action principale d'un dialogue ("Poser le câble", "Mettre à
// jour maintenant") [...] se distingue d'un bouton ordinaire par son fond, en plus de son texte. »
test.describe('bandeau de mise à jour : fond de l’action principale (contrat, partie 9.3, point 25)', () => {
  for (const theme of THEMES) {
    test(`thème ${theme.label} : « Mettre à jour maintenant » n’a pas le fond de « Plus tard »`, async ({
      context,
      page,
      baseURL,
    }) => {
      await openOnOlderVersion(context, page, baseURL);
      await chooseTheme(page, theme.id);
      await checkForUpdate(page);
      await expectUpdateBanner(page);
      await page.mouse.move(0, 0);

      const apply = page.getByTestId('update-apply');
      const dismiss = page.getByTestId('update-dismiss');
      await expect
        .poll(async () =>
          sameColor(await backgroundOf(page, apply), await backgroundOf(page, dismiss)),
        )
        .toBe(false);
      // Un fond, pas une absence de fond.
      expect((await backgroundOf(page, apply)).a).toBeGreaterThan(0.5);
      await expect(apply).toHaveAccessibleName(/mettre à jour/i);
      expect(await samePage(page)).toBe(true);
    });
  }
});
