// Déplacement des objets du plateau à la souris (contrat du lot L2, partie 4.3).
//
// « Déplacer : glisser un appareil ou une source. Pendant le geste, l'interface montre un aperçu ;
// l'action part au lâcher. Un refus ramène l'objet à sa place et affiche le motif. »
import { expect, test } from '@playwright/test';
import { openPlateau } from './support/plateau';

test.describe('déplacement à la souris', () => {
  test('glisser un appareil le déplace du même chemin, sur la grille', async ({ page }) => {
    const plateau = await openPlateau(page);
    const id = await plateau.poseDevice('input-mic', { xM: 5, yM: 6 });
    await expect.poll(() => plateau.devicePosition(id)).toEqual({ xM: 5, yM: 6 });
    const before = await plateau.center(plateau.device(id));
    const { pxPerM } = await plateau.scale();

    // Déplacement de 3 m vers la droite et de 1,5 m vers le bas : (5 ; 6) devient (8 ; 7,5).
    await plateau.dragBy(plateau.device(id), { xM: 3, yM: 1.5 });
    await expect.poll(() => plateau.devicePosition(id)).toEqual({ xM: 8, yM: 7.5 });

    // Le symbole a suivi, à 2 pixels près.
    await expect
      .poll(async () => {
        const after = await plateau.center(plateau.device(id));
        return Math.hypot(after.x - before.x - 3 * pxPerM, after.y - before.y - 1.5 * pxPerM);
      })
      .toBeLessThan(2);
  });

  test('glisser une source acoustique la déplace', async ({ page }) => {
    const plateau = await openPlateau(page);
    const id = await plateau.poseSource('sung-voice', { xM: 5, yM: 1 });
    await expect.poll(() => plateau.sourcePosition(id)).toEqual({ xM: 5, yM: 1 });
    // De (5 ; 1) à (7 ; 2,5).
    await plateau.dragBy(plateau.source(id), { xM: 2, yM: 1.5 });
    await expect.poll(() => plateau.sourcePosition(id)).toEqual({ xM: 7, yM: 2.5 });
  });

  test("l'action part au lâcher : pendant le geste, le document ne change pas", async ({
    page,
  }) => {
    const plateau = await openPlateau(page);
    const id = await plateau.poseDevice('input-mic', { xM: 5, yM: 6 });
    await expect.poll(() => plateau.devicePosition(id)).toEqual({ xM: 5, yM: 6 });
    const savedBefore = await plateau.storedText();
    const from = await plateau.center(plateau.device(id));
    const { pxPerM } = await plateau.scale();

    await plateau.pressAndMove(from, { x: from.x + 4 * pxPerM, y: from.y });
    // Deux images : l'interface a eu le temps de dessiner son aperçu.
    await page.evaluate(
      () =>
        new Promise<void>((resolve) => {
          requestAnimationFrame(() => requestAnimationFrame(() => resolve()));
        }),
    );
    // Bouton encore enfoncé : rien n'a été envoyé au moteur, la sauvegarde est la même à l'octet.
    expect(await plateau.storedText()).toBe(savedBefore);

    await page.mouse.up();
    await expect.poll(() => plateau.devicePosition(id)).toEqual({ xM: 9, yM: 6 });
  });

  test("un déplacement ne fait qu'une entrée d'historique, qui s'annule d'un coup", async ({
    page,
  }) => {
    const plateau = await openPlateau(page);
    const id = await plateau.poseDevice('input-mic', { xM: 5, yM: 6 });
    await plateau.dragBy(plateau.device(id), { xM: 4, yM: 2 });
    await expect.poll(() => plateau.devicePosition(id)).toEqual({ xM: 9, yM: 8 });

    await plateau.click(plateau.undo);
    // Une seule annulation ramène l'appareil à sa place ; il est toujours posé.
    await expect.poll(() => plateau.devicePosition(id)).toEqual({ xM: 5, yM: 6 });
    await expect(plateau.device(id)).toBeVisible();
    await expect(plateau.undo).toBeEnabled();
    await expect(plateau.redo).toBeEnabled();
  });

  test('un clic sans glisser ne déplace pas : il sélectionne', async ({ page }) => {
    const plateau = await openPlateau(page);
    const id = await plateau.poseDevice('input-mic', { xM: 5, yM: 6 });
    await expect.poll(() => plateau.devicePosition(id)).toEqual({ xM: 5, yM: 6 });
    const saved = await plateau.storedText();
    await plateau.selectDevice(id);
    expect(await plateau.storedText()).toBe(saved);
    await expect.poll(() => plateau.devicePosition(id)).toEqual({ xM: 5, yM: 6 });
  });

  test('les deux parties d’un boîtier de scène se déplacent séparément', async ({ page }) => {
    const plateau = await openPlateau(page);
    const id = await plateau.poseDevice('stagebox-analog', { xM: 6, yM: 2 });
    await expect.poll(() => plateau.devicePosition(id, 'box')).toEqual({ xM: 6, yM: 2 });
    const fanBefore = await plateau.devicePosition(id, 'fan');
    expect(fanBefore).not.toBeNull();

    // L'éclaté part en régie, 8 m plus bas ; le boîtier reste sur scène. La liaison fait 30 m :
    // aucune distance de ce plan de 16 m × 12 m ne la dépasse.
    await plateau.dragBy(plateau.device(id, 'fan'), { xM: 0, yM: 8 });
    await expect
      .poll(() => plateau.devicePosition(id, 'fan'))
      .toEqual({ xM: fanBefore?.xM, yM: (fanBefore?.yM ?? NaN) + 8 });
    await expect.poll(() => plateau.devicePosition(id, 'box')).toEqual({ xM: 6, yM: 2 });
  });

  test('déplacer un appareil câblé garde son câble branché', async ({ page }) => {
    const plateau = await openPlateau(page);
    const microphone = await plateau.poseDevice('mic-dynamic-vocal', { xM: 4, yM: 3 });
    const input = await plateau.poseDevice('input-mic', { xM: 9, yM: 3 });
    const cable = await plateau.connect(
      { device: microphone, port: 'out' },
      { device: input, port: 'in' },
    );
    // 5 m de câble pour 5 m de distance : rapprocher l'entrée de 2 m reste permis.
    await plateau.dragBy(plateau.device(input), { xM: -2, yM: 0 });
    await expect.poll(() => plateau.devicePosition(input)).toEqual({ xM: 7, yM: 3 });
    await expect(plateau.cable(cable)).toBeVisible();
    await expect(plateau.port({ device: input, port: 'in' })).toHaveAttribute(
      'data-occupied',
      'true',
    );
  });
});
