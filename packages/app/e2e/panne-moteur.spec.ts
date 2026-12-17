// Panne du Worker du moteur et réponses inattendues (contrat du lot L2, partie 4.1 ; clôt O-17).
//
// « Client du Worker durci : une réponse vide, illisible ou d'identifiant inconnu ne laisse aucune
// requête en attente sans fin ; délai de garde de 10 s par requête ; une panne du Worker passe la
// barre d'état en erreur (engine-status, data-state="error"). »
//
// Le délai de garde et les requêtes en attente sont prouvés par les tests unitaires du client
// (packages/app/src/engine/client.test.ts). Ici : ce que l'utilisateur voit.
import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import {
  crashEngineWorker,
  deliverFromEngineWorker,
  watchedWorkerCount,
  watchEngineWorker,
} from './support/engine-worker';
import { openPlateau, reloadPlateau } from './support/plateau';

// Deux images : le temps, pour l'interface, de tracer la suite d'un geste.
async function twoFrames(page: Page): Promise<void> {
  await page.evaluate(
    () =>
      new Promise<void>((resolve) => {
        requestAnimationFrame(() => {
          requestAnimationFrame(() => {
            resolve();
          });
        });
      }),
  );
}

test.describe('panne du Worker', () => {
  test("une exception dans le Worker passe la barre d'état en erreur, en toutes lettres", async ({
    page,
  }) => {
    await watchEngineWorker(page);
    await openPlateau(page);
    expect(await watchedWorkerCount(page)).toBeGreaterThanOrEqual(1);

    expect(await crashEngineWorker(page)).toBeGreaterThanOrEqual(1);
    const status = page.getByTestId('engine-status');
    await expect(status).toHaveAttribute('data-state', 'error');
    await expect(status).toHaveAttribute('role', 'status');
    await expect(status).toContainText(/erreur/i);
  });

  test("après la panne, l'interface reste en place et le plateau garde ce qu'il montrait", async ({
    page,
  }) => {
    const pageErrors: string[] = [];
    page.on('pageerror', (error) => pageErrors.push(error.message));
    await watchEngineWorker(page);
    const plateau = await openPlateau(page);
    const microphone = await plateau.poseDevice('mic-dynamic-vocal', { xM: 4, yM: 3 });
    const input = await plateau.poseDevice('input-mic', { xM: 9, yM: 3 });
    const cable = await plateau.connect(
      { device: microphone, port: 'out' },
      { device: input, port: 'in' },
    );

    await crashEngineWorker(page);
    await expect(page.getByTestId('engine-status')).toHaveAttribute('data-state', 'error');
    await expect(page.getByTestId('app-title')).toBeVisible();
    await expect(page.locator('[data-testid^="nav-"]')).toHaveCount(5);
    await expect(plateau.device(microphone)).toBeVisible();
    await expect(plateau.device(input)).toBeVisible();
    await expect(plateau.cable(cable)).toBeVisible();
    // Les autres vues s'ouvrent toujours.
    await page.getByTestId('nav-memo').click();
    await expect(page.getByTestId('view-memo')).toBeVisible();
    await page.getByTestId('nav-plateau').click();
    await expect(plateau.device(input)).toBeVisible();
    expect(pageErrors).toEqual([]);
  });

  test("après la panne, un geste ne change rien : l'interface n'invente pas l'état", async ({
    page,
  }) => {
    const pageErrors: string[] = [];
    page.on('pageerror', (error) => pageErrors.push(error.message));
    await watchEngineWorker(page);
    const plateau = await openPlateau(page);
    const id = await plateau.poseDevice('input-mic', { xM: 6, yM: 5 });
    await expect.poll(() => plateau.stored((d) => d.seq)).toBe(1);
    const before = await plateau.storedText();

    await crashEngineWorker(page);
    await expect(page.getByTestId('engine-status')).toHaveAttribute('data-state', 'error');

    // Pose demandée : sans moteur, aucun appareil ne s'ajoute et la sauvegarde ne change pas.
    await page.getByTestId('palette-item-amp-2ch').click();
    await twoFrames(page);
    expect(await plateau.objectIds('device')).toEqual([id]);
    expect(await plateau.storedText()).toBe(before);
    await expect(page.getByTestId('engine-status')).toHaveAttribute('data-state', 'error');
    expect(pageErrors).toEqual([]);
  });

  test('après un rechargement, le moteur repart et le plateau sauvegardé est retrouvé', async ({
    page,
  }) => {
    await watchEngineWorker(page);
    const first = await openPlateau(page);
    const id = await first.poseDevice('input-mic', { xM: 6, yM: 5 });
    await expect.poll(() => first.devicePosition(id)).toEqual({ xM: 6, yM: 5 });
    await crashEngineWorker(page);
    await expect(page.getByTestId('engine-status')).toHaveAttribute('data-state', 'error');

    const plateau = await reloadPlateau(first);
    await expect(page.getByTestId('engine-status')).toHaveAttribute('data-state', 'ready');
    await expect(plateau.device(id)).toHaveAttribute('data-def', 'input-mic');
    expect(await plateau.poseDevice('amp-2ch', { xM: 10, yM: 8 })).toBe('d2');
  });
});

test.describe('réponses inattendues du Worker', () => {
  // Réponses vides, illisibles ou d'identifiant inconnu (O-17).
  //
  // Une réponse d'identifiant inconnu est le cas ordinaire d'une réponse arrivée après le délai de
  // garde : elle est ignorée, le moteur reste prêt. Pour une réponse vide ou illisible, le contrat
  // demande seulement qu'aucune requête n'attende sans fin : le client peut l'ignorer, ou déclarer
  // la panne. Dans les deux cas la page ne lève aucune erreur et dit où elle en est.
  const UNEXPECTED: { name: string; messages: unknown[]; mustStayReady: boolean }[] = [
    { name: 'vide', messages: [undefined, null], mustStayReady: false },
    { name: 'illisible', messages: ['texte', 42, true, [], {}], mustStayReady: false },
    {
      name: "sans type, ou d'un type inconnu",
      messages: [{ id: 987654321 }, { id: 987654321, type: 'inconnu' }],
      mustStayReady: false,
    },
    {
      name: "d'identifiant inconnu",
      messages: [
        { id: 987654321, type: 'pong', engineVersion: '0.0.0' },
        { id: 987654322, type: 'error', message: 'réponse sans requête' },
      ],
      mustStayReady: true,
    },
  ];

  for (const unexpected of UNEXPECTED) {
    test(`une réponse ${unexpected.name} ne casse rien : pas d'erreur de page, et l'état du moteur est dit`, async ({
      page,
    }) => {
      const pageErrors: string[] = [];
      page.on('pageerror', (error) => pageErrors.push(error.message));
      await watchEngineWorker(page);
      const plateau = await openPlateau(page);
      const first = await plateau.poseDevice('input-mic', { xM: 6, yM: 5 });

      expect(await deliverFromEngineWorker(page, unexpected.messages)).toBeGreaterThanOrEqual(1);
      await twoFrames(page);
      const status = page.getByTestId('engine-status');
      const state = await status.getAttribute('data-state');
      if (unexpected.mustStayReady) {
        expect(state).toBe('ready');
      } else {
        expect(['ready', 'error']).toContain(state);
      }

      if (state === 'ready') {
        // Le plateau répond : une action passe, et son résultat est celui du moteur.
        const second = await plateau.poseDevice('amp-2ch', { xM: 10, yM: 8 });
        expect([first, second]).toEqual(['d1', 'd2']);
        await expect.poll(() => plateau.devicePosition(second)).toEqual({ xM: 10, yM: 8 });
        await expect(status).toHaveAttribute('data-state', 'ready');
      } else {
        // La panne est dite, et le plateau garde ce qu'il montrait.
        await expect(status).toContainText(/erreur/i);
        await expect(plateau.device(first)).toBeVisible();
      }
      expect(pageErrors).toEqual([]);
    });
  }
});
