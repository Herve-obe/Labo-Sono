// Choix de l'interface acceptés tels quels (contrat du lot L2, partie 9.3, point 29).
//
// « L'objet posé est sélectionné ; "Nouveau plateau" ne fait rien sur un plateau neuf et agit sans
// confirmation sur un plateau vide dont le compteur a avancé ; les déplacements aux flèches ne
// sont pas fusionnés dans l'historique ; les touches 1 à 5 de la rangée de chiffres changent de
// vue sans Maj, quelle que soit la disposition du clavier ; tant que le moteur n'a pas répondu sur
// deux ports désignés, un nouveau clic ou un nouveau glisser sur un port est ignoré ; les sondes
// se lisent dans un panneau sous l'inspecteur, avec un repère numéroté sur le câble. »
//
// Les touches 1 à 5 sont dans raccourcis-vues.spec.ts.
import { expect, test } from '@playwright/test';
import type { Locator, Page } from '@playwright/test';
import {
  releaseEngineWorker,
  sentToEngineWorker,
  setEngineWorkerMode,
  watchEngineWorker,
} from './support/engine-worker';
import { buildVoiceLine, openPlateau, tabTo } from './support/plateau';

// Deux images : le temps, pour l'interface, de réagir à un geste.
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

test.describe('l’objet posé est sélectionné', () => {
  test('un appareil glissé sur le plan est sélectionné, et l’inspecteur le décrit', async ({
    page,
  }) => {
    const plateau = await openPlateau(page);
    const first = await plateau.poseDevice('input-mic', { xM: 6, yM: 5 });
    await expect(plateau.device(first)).toHaveAttribute('data-selected', 'true');
    await expect(plateau.inspector).toHaveAttribute('data-kind', 'device');
    await expect(page.getByTestId('inspector-title')).toContainText('Entrée micro générique');

    // Le suivant prend la sélection.
    const second = await plateau.poseDevice('amp-2ch', { xM: 10, yM: 8 });
    await expect(plateau.device(second)).toHaveAttribute('data-selected', 'true');
    await expect(plateau.device(first)).not.toHaveAttribute('data-selected', 'true');
    await expect(page.getByTestId('inspector-title')).toContainText('Amplificateur 2 canaux');
  });

  test('un appareil posé par un clic dans la palette est sélectionné', async ({ page }) => {
    const plateau = await openPlateau(page);
    const id = await plateau.poseDeviceByClick('input-mic');
    await expect(plateau.device(id)).toHaveAttribute('data-selected', 'true');
    await expect(plateau.inspector).toHaveAttribute('data-kind', 'device');
  });

  test('une source posée est sélectionnée', async ({ page }) => {
    const plateau = await openPlateau(page);
    const device = await plateau.poseDevice('input-mic', { xM: 6, yM: 5 });
    await plateau.poseSource('sung-voice', { xM: 4, yM: 1 });
    await expect(plateau.inspector).toHaveAttribute('data-kind', 'source');
    await expect(page.getByTestId('inspector-effort')).toBeVisible();
    await expect(plateau.device(device)).not.toHaveAttribute('data-selected', 'true');
  });

  test('un câble posé est sélectionné', async ({ page }) => {
    const plateau = await openPlateau(page);
    const line = await buildVoiceLine(plateau);
    await expect(plateau.cable(line.cable)).toHaveAttribute('data-selected', 'true');
    await expect(plateau.inspector).toHaveAttribute('data-kind', 'cable');
    await expect(page.getByTestId('inspector-cable-length')).toBeVisible();
  });
});

test.describe('« Nouveau plateau » sur un plateau sans objet', () => {
  test('sur un plateau neuf, le bouton ne fait rien : ni armement, ni action', async ({ page }) => {
    await watchEngineWorker(page);
    const plateau = await openPlateau(page);
    const button = page.getByTestId('new-document');
    const sentBefore = (await sentToEngineWorker(page)).length;
    await button.click();
    await twoFrames(page);
    await expect(button).not.toContainText(/confirmer/i);
    await button.click();
    await twoFrames(page);
    await expect(button).not.toContainText(/confirmer/i);
    // Rien n'est parti vers le moteur, rien n'est affiché.
    expect((await sentToEngineWorker(page)).length).toBe(sentBefore);
    await expect(plateau.toast).toBeHidden();
    await expect(plateau.undo).toBeDisabled();
    // Le plateau est toujours neuf : le premier appareil posé est « d1 ».
    expect(await plateau.poseDevice('input-mic', { xM: 6, yM: 5 })).toBe('d1');
  });

  test('sur un plateau vidé, dont le compteur a avancé, il agit au premier clic, sans confirmation', async ({
    page,
  }) => {
    const plateau = await openPlateau(page);
    // Un appareil posé puis retiré : le plateau est vide, mais le prochain objet serait « d2 ».
    const first = await plateau.poseDevice('input-mic', { xM: 6, yM: 5 });
    expect(first).toBe('d1');
    await plateau.selectDevice(first);
    await page.keyboard.press('Delete');
    await expect(plateau.device(first)).toBeHidden();
    await expect.poll(() => plateau.stored((d) => d.installation.devices.length)).toBe(0);
    await expect.poll(() => plateau.stored((d) => d.seq)).toBe(1);

    const button = page.getByTestId('new-document');
    await button.click();
    // Pas de demande de confirmation : le plateau est neuf dès ce clic.
    await expect.poll(() => plateau.stored((d) => d.seq)).toBe(0);
    await expect(button).not.toContainText(/confirmer/i);
    await expect(plateau.toast).toBeHidden();
    // Le compteur est reparti : le premier appareil posé est de nouveau « d1 ».
    expect(await plateau.poseDevice('amp-2ch', { xM: 10, yM: 8 })).toBe('d1');
  });

  test('sur un plateau qui porte un objet, il demande toujours confirmation', async ({ page }) => {
    const plateau = await openPlateau(page);
    const id = await plateau.poseDevice('input-mic', { xM: 6, yM: 5 });
    const button = page.getByTestId('new-document');
    await button.click();
    await expect(button).toContainText(/confirmer/i);
    await expect(plateau.device(id)).toBeVisible();
  });
});

test.describe('déplacements aux flèches et historique', () => {
  // Pas de grille : 0,25 m (contrat, partie 7.4).
  test('deux pas aux flèches font deux entrées : chaque annulation recule d’un pas', async ({
    page,
  }) => {
    const plateau = await openPlateau(page);
    const id = await plateau.poseDevice('input-mic', { xM: 8, yM: 6 });
    await tabTo(page, `device-${id}-main`);
    await page.keyboard.press('ArrowRight');
    await expect.poll(() => plateau.devicePosition(id)).toEqual({ xM: 8.25, yM: 6 });
    await page.keyboard.press('ArrowRight');
    await expect.poll(() => plateau.devicePosition(id)).toEqual({ xM: 8.5, yM: 6 });

    // Fusionnés, les deux pas s'annuleraient ensemble et l'appareil reviendrait à 8 m.
    await plateau.click(plateau.undo);
    await expect.poll(() => plateau.devicePosition(id)).toEqual({ xM: 8.25, yM: 6 });
    await plateau.click(plateau.undo);
    await expect.poll(() => plateau.devicePosition(id)).toEqual({ xM: 8, yM: 6 });
    // Il ne reste que la pose.
    await plateau.click(plateau.undo);
    await expect(plateau.device(id)).toBeHidden();
    await expect(plateau.undo).toBeDisabled();
  });
});

test.describe('ports désignés pendant que le moteur répond', () => {
  // Deux micros et deux entrées. Le moteur est retenu juste avant de répondre à la demande des
  // câbles possibles entre le premier micro et la première entrée ; un autre geste est fait sur
  // les ports du second micro et de la seconde entrée ; puis le moteur répond.
  //
  // « Ignoré » : le geste ne commence aucun câble, n'envoie aucune demande, ni sur le moment, ni
  // une fois la réponse arrivée. Le choix qui s'ouvre est celui des deux premiers ports.
  for (const gesture of ['clic', 'glisser'] as const) {
    test(`un nouveau ${gesture} sur un port est ignoré ; la réponse ouvre le choix des deux premiers ports`, async ({
      page,
    }) => {
      await watchEngineWorker(page);
      const plateau = await openPlateau(page);
      const firstMic = await plateau.poseDevice('mic-dynamic-vocal', { xM: 4, yM: 3 });
      const firstInput = await plateau.poseDevice('input-mic', { xM: 9, yM: 3 });
      const secondMic = await plateau.poseDevice('mic-dynamic-vocal', { xM: 4, yM: 8 });
      const secondInput = await plateau.poseDevice('input-mic', { xM: 9, yM: 8 });
      const a = { device: firstMic, port: 'out' };
      const b = { device: firstInput, port: 'in' };
      const c = { device: secondMic, port: 'out' };
      const d = { device: secondInput, port: 'in' };
      // Demandes « list-cables » parties vers le moteur : les deux ports de chacune.
      const asked = async (): Promise<unknown[]> =>
        (await sentToEngineWorker(page))
          .filter((message) => message.type === 'list-cables')
          .map((message) => [message.a, message.b]);

      await setEngineWorkerMode(page, 'hold');
      await plateau.link(a, b);
      await expect.poll(asked).toEqual([[a, b]]);
      await expect(plateau.chooser).toBeHidden();

      if (gesture === 'clic') {
        await plateau.click(plateau.port(c));
      } else {
        // Le glisser est observé avant le lâcher : bouton encore enfoncé, aucun câble n'est
        // amorcé depuis le port de départ. Jugé seulement après le lâcher, un câble amorcé puis
        // abandonné passerait pour un geste ignoré.
        await plateau.pressAndMove(
          await plateau.center(plateau.port(c)),
          await plateau.center(plateau.port(d)),
        );
        await twoFrames(page);
        // Lu sur l'instant, sans attente : une attente finirait par voir le câble disparaître
        // pour une autre raison (délai de garde du moteur retenu).
        expect(
          await page.getByTestId('cable-pending').isVisible(),
          'câble amorcé pendant le glisser',
        ).toBe(false);
        await page.mouse.up();
      }
      await twoFrames(page);
      await expect(page.getByTestId('cable-pending')).toBeHidden();
      expect(await asked()).toEqual([[a, b]]);

      // Le moteur répond : c'est le choix du premier câble qui s'ouvre, et lui seul.
      expect(await releaseEngineWorker(page)).toBe(1);
      await expect(plateau.chooser).toBeVisible();
      await twoFrames(page);
      // Le geste ignoré n'a pas été gardé pour plus tard : aucune autre demande n'est partie.
      expect(await asked()).toEqual([[a, b]]);
      await expect(page.getByTestId('cable-pending')).toBeHidden();

      await plateau.click(page.getByTestId('cable-confirm'));
      await expect(plateau.chooser).toBeHidden();
      await expect.poll(() => plateau.objectIds('cable')).toHaveLength(1);
      await expect(plateau.port(a)).toHaveAttribute('data-occupied', 'true');
      await expect(plateau.port(b)).toHaveAttribute('data-occupied', 'true');
      await expect(plateau.port(c)).toHaveAttribute('data-occupied', 'false');
      await expect(plateau.port(d)).toHaveAttribute('data-occupied', 'false');

      // Le câblage reprend ensuite normalement.
      const second = await plateau.connect(c, d);
      await expect(plateau.cable(second)).toBeVisible();
    });
  }
});

// Repère numéroté d'une lecture de sonde : un texte réduit au nombre, comme le repère du plan. Le
// contrat ne lui donne pas d'identifiant de test ; viser le texte exact écarte les chiffres d'un
// niveau ou d'une longueur, que « contient 1 » acceptait.
function probeNumber(reading: Locator, number: number): Locator {
  return reading.getByText(String(number), { exact: true });
}

test.describe('sondes : panneau sous l’inspecteur, repère numéroté sur le câble', () => {
  test('la lecture d’une sonde est sous l’inspecteur, dans sa colonne, avec son numéro', async ({
    page,
  }) => {
    const plateau = await openPlateau(page);
    const line = await buildVoiceLine(plateau, { aim: true });
    const probe = await plateau.addProbe(line.cable);
    const reading = plateau.probe(probe);
    await expect(reading).toBeVisible();
    const box = await reading.boundingBox();
    const inspector = await plateau.inspector.boundingBox();
    if (box === null || inspector === null) {
      throw new Error('la sonde et l’inspecteur doivent être affichés');
    }
    // Sous l'inspecteur (à un pixel près), dans la même colonne.
    expect(box.y).toBeGreaterThanOrEqual(inspector.y + inspector.height - 1);
    expect(box.x).toBeGreaterThanOrEqual(inspector.x - 1);
    expect(box.x + box.width).toBeLessThanOrEqual(inspector.x + inspector.width + 1);
    // Dans la fenêtre, sans défilement de page.
    expect(box.y + box.height).toBeLessThanOrEqual(page.viewportSize()?.height ?? 0);
    // Première sonde : numéro 1. Le repère est un texte réduit à ce nombre : un « 1 » pris dans
    // un niveau (« -31,7 dBu ») ou dans une longueur (« 10 m ») ne le remplace pas.
    await expect(probeNumber(reading, 1)).toHaveCount(1);
    await expect(probeNumber(reading, 1)).toBeVisible();
    await expect(probeNumber(reading, 2)).toHaveCount(0);
    // Elle n'est pas dans l'inspecteur : elle reste lisible quand la sélection change.
    await page.keyboard.press('Escape');
    await expect(plateau.inspector).toHaveAttribute('data-kind', 'none');
    await expect(reading).toBeVisible();
  });

  test('le câble sondé porte un repère numéroté, au même numéro que la lecture', async ({
    page,
  }) => {
    const plateau = await openPlateau(page);
    const line = await buildVoiceLine(plateau);
    const amp = await plateau.poseDevice('amp-2ch', { xM: 13, yM: 3 });
    const second = await plateau.connect(
      { device: line.input, port: 'out' },
      { device: amp, port: 'in-1' },
    );
    // Repères du plan : textes réduits à un nombre.
    const marks = (number: number) => plateau.plan.getByText(String(number), { exact: true });
    await expect(marks(1)).toHaveCount(0);
    await expect(marks(2)).toHaveCount(0);

    const firstProbe = await plateau.addProbe(line.cable);
    await expect(marks(1)).toHaveCount(1);
    await expect(marks(2)).toHaveCount(0);
    const secondProbe = await plateau.addProbe(second);
    await expect(marks(1)).toHaveCount(1);
    await expect(marks(2)).toHaveCount(1);
    // Chaque lecture porte son numéro, et pas celui de l'autre.
    await expect(probeNumber(plateau.probe(firstProbe), 1)).toBeVisible();
    await expect(probeNumber(plateau.probe(firstProbe), 2)).toHaveCount(0);
    await expect(probeNumber(plateau.probe(secondProbe), 2)).toBeVisible();
    await expect(probeNumber(plateau.probe(secondProbe), 1)).toHaveCount(0);

    // Chaque repère est sur son câble : son centre tombe dans le rectangle du câble, à 24 pixels
    // près (les deux câbles sont horizontaux, l'un de 4 à 9 m, l'autre de 9 à 13 m).
    for (const [number, cable] of [
      [1, line.cable],
      [2, second],
    ] as const) {
      const mark = await marks(number).boundingBox();
      const drawn = await plateau.cable(cable).boundingBox();
      if (mark === null || drawn === null) {
        throw new Error('le repère et le câble doivent être affichés');
      }
      const center = { x: mark.x + mark.width / 2, y: mark.y + mark.height / 2 };
      expect(center.x, `repère ${number}`).toBeGreaterThanOrEqual(drawn.x - 24);
      expect(center.x, `repère ${number}`).toBeLessThanOrEqual(drawn.x + drawn.width + 24);
      expect(center.y, `repère ${number}`).toBeGreaterThanOrEqual(drawn.y - 24);
      expect(center.y, `repère ${number}`).toBeLessThanOrEqual(drawn.y + drawn.height + 24);
    }
  });
});
