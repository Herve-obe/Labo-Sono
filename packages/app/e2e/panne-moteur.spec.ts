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
  releaseEngineWorker,
  sentToEngineWorker,
  setEngineWorkerMode,
  terminatedWorkerCount,
  watchedWorkerCount,
  watchEngineWorker,
} from './support/engine-worker';
import { openPlateau, Plateau, reloadPlateau } from './support/plateau';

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
  // Contrat, partie 9.2, point 10 : « Une réponse vide, illisible ou d'identifiant inconnu est
  // ignorée : elle ne rejette aucune requête et ne met pas la barre d'état en erreur. »
  // Le moteur reste donc « prêt » dans tous les cas, et le plateau répond.
  const UNEXPECTED: { name: string; messages: unknown[] }[] = [
    { name: 'vide', messages: [undefined, null] },
    { name: 'illisible', messages: ['texte', 42, true, [], {}] },
    {
      name: "sans type, ou d'un type inconnu",
      messages: [{ id: 987654321 }, { id: 987654321, type: 'inconnu' }],
    },
    {
      name: "d'identifiant inconnu",
      messages: [
        { id: 987654321, type: 'pong', engineVersion: '0.0.0' },
        { id: 987654322, type: 'error', message: 'réponse sans requête' },
      ],
    },
  ];

  for (const unexpected of UNEXPECTED) {
    test(`une réponse ${unexpected.name} est ignorée : le moteur reste prêt et le plateau répond`, async ({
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
      await expect(status).toHaveAttribute('data-state', 'ready');
      // Ignorée : aucun message, et rien ne change sur le plateau.
      await expect(plateau.toast).toBeHidden();
      expect(await plateau.objectIds('device')).toEqual([first]);

      // Le plateau répond : une action passe, et son résultat est celui du moteur.
      const second = await plateau.poseDevice('amp-2ch', { xM: 10, yM: 8 });
      expect([first, second]).toEqual(['d1', 'd2']);
      await expect.poll(() => plateau.devicePosition(second)).toEqual({ xM: 10, yM: 8 });
      await expect(status).toHaveAttribute('data-state', 'ready');
      expect(pageErrors).toEqual([]);
    });
  }

  // Une réponse inattendue qui arrive pendant qu'une requête attend ne la rejette pas : la vraie
  // réponse est encore prise en compte ensuite.
  test('une réponse inattendue ne rejette pas la requête en attente', async ({ page }) => {
    await watchEngineWorker(page);
    const plateau = await openPlateau(page);
    await setEngineWorkerMode(page, 'hold');
    const sentBefore = (await sentToEngineWorker(page)).length;
    await page.getByTestId('palette-item-input-mic').click();
    await expect.poll(async () => (await sentToEngineWorker(page)).length).toBe(sentBefore + 1);

    await deliverFromEngineWorker(page, [undefined, null, 'texte', {}, { id: 987654321 }]);
    await twoFrames(page);
    await expect(page.getByTestId('engine-status')).toHaveAttribute('data-state', 'ready');
    expect(await plateau.objectIds('device')).toEqual([]);

    expect(await releaseEngineWorker(page)).toBe(1);
    await expect.poll(() => plateau.objectIds('device')).toEqual(['d1']);
    await expect(page.getByTestId('engine-status')).toHaveAttribute('data-state', 'ready');
  });
});

// Délai de garde du client : 10 s par requête (contrat, partie 4.1).
const GUARD_DELAY_MS = 10_000;

// Contrat, partie 9.3, point 17 : « La vue traite une requête rejetée par le délai de garde comme
// une panne du moteur : barre d'état en erreur jusqu'au rechargement de la page, Worker arrêté,
// requêtes en file rejetées sans attendre leur propre délai, plus aucune action envoyée, message
// qui invite à recharger la page. La sauvegarde garde le dernier document accepté. »
//
// L'horloge de la page est celle de Playwright : les 10 s ne sont pas attendues pour de vrai.
test.describe('délai de garde dépassé (contrat, partie 9.3, point 17)', () => {
  // Plateau avec un appareil, puis Worker muet et une pose demandée, qui restera sans réponse.
  async function silentEngine(
    page: Page,
  ): Promise<{ plateau: Plateau; first: string; saved: string }> {
    await page.clock.install();
    await watchEngineWorker(page);
    const plateau = await openPlateau(page);
    const first = await plateau.poseDevice('input-mic', { xM: 6, yM: 5 });
    await expect.poll(() => plateau.stored((d) => d.seq)).toBe(1);
    await plateau.expectSaveState('saved');
    const saved = (await plateau.storedText()) ?? '';
    await setEngineWorkerMode(page, 'mute');
    const sentBefore = (await sentToEngineWorker(page)).length;
    await page.getByTestId('palette-item-amp-2ch').click();
    await expect.poll(async () => (await sentToEngineWorker(page)).length).toBe(sentBefore + 1);
    return { plateau, first, saved };
  }

  test('avant 10 s, le moteur est toujours « prêt » ; après, la barre d’état passe en erreur', async ({
    page,
  }) => {
    await silentEngine(page);
    const status = page.getByTestId('engine-status');
    // 9 s sans réponse : le délai de garde n'est pas écoulé.
    await page.clock.runFor(GUARD_DELAY_MS - 1_000);
    await expect(status).toHaveAttribute('data-state', 'ready');
    // 9 s + 1,5 s = 10,5 s : il l'est.
    await page.clock.runFor(1_500);
    await expect(status).toHaveAttribute('data-state', 'error');
    await expect(status).toContainText(/erreur/i);
  });

  test('l’erreur reste jusqu’au rechargement, le Worker est arrêté, un message invite à recharger', async ({
    page,
  }) => {
    const pageErrors: string[] = [];
    page.on('pageerror', (error) => pageErrors.push(error.message));
    const { plateau, first } = await silentEngine(page);
    await page.clock.runFor(GUARD_DELAY_MS + 500);
    const status = page.getByTestId('engine-status');
    await expect(status).toHaveAttribute('data-state', 'error');

    // Worker arrêté.
    await expect.poll(() => terminatedWorkerCount(page)).toBeGreaterThanOrEqual(1);
    // Message qui invite à recharger la page : dans la barre d'état ou dans le message affiché.
    await expect(
      page
        .locator('[data-testid="engine-status"], [data-testid="toast"]')
        .filter({ hasText: /recharge/i })
        .first(),
    ).toBeVisible();

    // L'erreur reste : une minute plus tard, même état ; le plateau montre toujours ce qu'il
    // montrait, et l'appareil demandé n'est pas apparu.
    await page.clock.runFor(60_000);
    await expect(status).toHaveAttribute('data-state', 'error');
    expect(await plateau.objectIds('device')).toEqual([first]);
    expect(pageErrors).toEqual([]);
  });

  test('après le délai de garde, plus aucune action n’est envoyée au moteur', async ({ page }) => {
    const { plateau, first, saved } = await silentEngine(page);
    await page.clock.runFor(GUARD_DELAY_MS + 500);
    await expect(page.getByTestId('engine-status')).toHaveAttribute('data-state', 'error');
    const sentAtFailure = (await sentToEngineWorker(page)).length;

    // Le Worker, s'il tournait encore, recevrait de nouveau tout message : rien ne doit partir.
    await setEngineWorkerMode(page, 'pass');
    await page.getByTestId('palette-item-input-line').click();
    await plateau.device(first).click();
    await page.keyboard.press('Delete');
    await page.keyboard.press('Control+z');
    await twoFrames(page);
    await page.clock.runFor(GUARD_DELAY_MS * 2);
    await twoFrames(page);

    expect((await sentToEngineWorker(page)).length).toBe(sentAtFailure);
    expect(await plateau.objectIds('device')).toEqual([first]);
    await expect(page.getByTestId('engine-status')).toHaveAttribute('data-state', 'error');
    // La sauvegarde garde le dernier document accepté.
    expect(await plateau.storedText()).toBe(saved);
  });

  // Trois gestes pendant que le moteur se tait, le dernier 6 s après le premier. Le délai de garde
  // du premier tombe à 10 s : les suivants sont rejetés avec lui, sans attendre 16 s. Ce qui se
  // voit : une seule annonce de panne, et plus rien ne change ni ne part ensuite.
  test('les requêtes en file tombent avec la première : une seule annonce, et rien ne part ensuite', async ({
    page,
  }) => {
    const { plateau, first } = await silentEngine(page);
    await page.getByTestId('palette-item-input-line').click();
    await page.clock.runFor(6_000);
    await page.getByTestId('palette-item-speaker-passive').click();
    await twoFrames(page);
    await expect(page.getByTestId('engine-status')).toHaveAttribute('data-state', 'ready');

    // 6 s + 4,5 s = 10,5 s après le premier geste ; le dernier n'a que 4,5 s.
    await page.clock.runFor(4_500);
    const status = page.getByTestId('engine-status');
    await expect(status).toHaveAttribute('data-state', 'error');
    await twoFrames(page);
    const sentAtFailure = (await sentToEngineWorker(page)).length;
    const shown = async (): Promise<string[]> => [
      (await status.innerText()).trim(),
      ...(await page.getByTestId('toast').allInnerTexts()),
    ];
    const atFailure = await shown();

    // 20 s de plus : les délais propres des gestes suivants seraient écoulés. Rien de nouveau.
    await page.clock.runFor(GUARD_DELAY_MS * 2);
    await twoFrames(page);
    expect(await shown()).toEqual(atFailure);
    expect((await sentToEngineWorker(page)).length).toBe(sentAtFailure);
    expect(await plateau.objectIds('device')).toEqual([first]);
  });

  test('après un rechargement, le moteur repart et le plateau sauvegardé est retrouvé', async ({
    page,
  }) => {
    const { first } = await silentEngine(page);
    await page.clock.runFor(GUARD_DELAY_MS + 500);
    await expect(page.getByTestId('engine-status')).toHaveAttribute('data-state', 'error');

    // Le script du parcours est réinstallé au rechargement, en mode « pass ».
    await page.reload();
    await expect(page.getByTestId('engine-status')).toHaveAttribute('data-state', 'ready');
    const plateau = new Plateau(page);
    await expect(plateau.device(first)).toHaveAttribute('data-def', 'input-mic');
    expect(await plateau.objectIds('device')).toEqual([first]);
    expect(await plateau.poseDevice('amp-2ch', { xM: 10, yM: 8 })).toBe('d2');
  });
});

// Contrat, partie 9.3, point 18 : « Réponse error du moteur. Elle s'affiche comme un refus, avec le
// code engine-error. La barre d'état reste "prêt". »
//
// Le parcours répond lui-même, à la place du Worker, à la requête d'une pose : une réponse de type
// « error », à la forme du protocole (contrat, partie 2.9 : id, type, message).
test.describe('réponse « error » du moteur (contrat, partie 9.3, point 18)', () => {
  const ENGINE_MESSAGE = 'Le calcul de cette installation a échoué.';

  async function answerWithError(page: Page): Promise<{ plateau: Plateau; first: string }> {
    await watchEngineWorker(page);
    const plateau = await openPlateau(page);
    const first = await plateau.poseDevice('input-mic', { xM: 6, yM: 5 });
    await plateau.expectSaveState('saved');
    await setEngineWorkerMode(page, 'mute');
    const sentBefore = (await sentToEngineWorker(page)).length;
    await page.getByTestId('palette-item-amp-2ch').click();
    await expect.poll(async () => (await sentToEngineWorker(page)).length).toBe(sentBefore + 1);
    const request = (await sentToEngineWorker(page)).at(-1);
    expect(typeof request?.id).toBe('number');
    await setEngineWorkerMode(page, 'pass');
    await deliverFromEngineWorker(page, [
      { id: request?.id, type: 'error', message: ENGINE_MESSAGE },
    ]);
    return { plateau, first };
  }

  test('elle s’affiche comme un refus, de code « engine-error », avec le message du moteur', async ({
    page,
  }) => {
    const pageErrors: string[] = [];
    page.on('pageerror', (error) => pageErrors.push(error.message));
    const { plateau } = await answerWithError(page);
    await expect(plateau.toast).toBeVisible();
    await expect(plateau.toast).toHaveAttribute('data-code', 'engine-error');
    await expect(plateau.toast).toHaveAttribute('role', 'status');
    await expect(plateau.toast).toContainText(ENGINE_MESSAGE);
    expect(pageErrors).toEqual([]);
  });

  test('la barre d’état reste « prêt », le plateau ne change pas, et l’action suivante passe', async ({
    page,
  }) => {
    const { plateau, first } = await answerWithError(page);
    await expect(plateau.toast).toHaveAttribute('data-code', 'engine-error');
    const status = page.getByTestId('engine-status');
    await expect(status).toHaveAttribute('data-state', 'ready');
    expect(await plateau.objectIds('device')).toEqual([first]);
    expect(await plateau.stored((d) => d.installation.devices.length)).toBe(1);
    expect(await terminatedWorkerCount(page)).toBe(0);

    // Le moteur répond toujours : la pose suivante reçoit l'identifiant suivant.
    expect(await plateau.poseDevice('amp-2ch', { xM: 10, yM: 8 })).toBe('d2');
    await expect(status).toHaveAttribute('data-state', 'ready');
    // Action acceptée : le message s'efface (point 19).
    await expect(plateau.toast).toBeHidden();
  });
});
