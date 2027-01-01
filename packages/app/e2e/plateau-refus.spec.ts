// Refus mécanique d'un branchement (PRD, section 4, « Règle de branchement » ; contrat du lot L2,
// parties 1, 2.5 et 4.3).
//
// « L'application refuse ce qui est mécaniquement impossible (un speakON dans une XLR). »
// « Une action mécaniquement impossible est refusée, avec un code et une phrase en français ; le
// document ne change pas. » « Si aucun câble ne convient, pas de choix : le motif s'affiche. »
import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import { openPlateau } from './support/plateau';
import type { Plateau } from './support/plateau';

// Rien n'a été posé : pas de choix de câble ouvert, pas de câble sur le plateau.
async function expectNothingPosed(plateau: Plateau): Promise<void> {
  await expect(plateau.chooser).toBeHidden();
  await expect(plateau.page.getByTestId('cable-pending')).toBeHidden();
  expect(await plateau.objectIds('cable')).toEqual([]);
}

test.describe('refus mécanique', () => {
  test('un speakON dans une XLR : refus « no-cable-fits », sans choix de câble', async ({
    page,
  }) => {
    const plateau = await openPlateau(page);
    const amp = await plateau.poseDevice('amp-2ch', { xM: 5, yM: 6 });
    const input = await plateau.poseDevice('input-mic', { xM: 9, yM: 6 });

    // Sortie de l'ampli (speakON 4 points) vers entrée micro (XLR) : aucun câble du catalogue ne
    // relie ces deux embases (contrat, partie 2.5).
    await plateau.link({ device: amp, port: 'out-1' }, { device: input, port: 'in' });
    const message = await plateau.expectRefusal('no-cable-fits');
    // Une phrase en français, sans nom de code.
    expect(message).not.toMatch(/no-cable-fits|connector-mismatch/);
    await expectNothingPosed(plateau);
    await expect(plateau.port({ device: amp, port: 'out-1' })).toHaveAttribute(
      'data-occupied',
      'false',
    );
    await expect(plateau.port({ device: input, port: 'in' })).toHaveAttribute(
      'data-occupied',
      'false',
    );
  });

  test('le même refus en glissant d’un port à l’autre', async ({ page }) => {
    const plateau = await openPlateau(page);
    const amp = await plateau.poseDevice('amp-2ch', { xM: 5, yM: 6 });
    const input = await plateau.poseDevice('input-mic', { xM: 9, yM: 6 });
    await plateau.link({ device: amp, port: 'out-2' }, { device: input, port: 'in' }, 'drag');
    await plateau.expectRefusal('no-cable-fits');
    await expectNothingPosed(plateau);
  });

  test('deux embases XLR mâles : refus « no-cable-fits »', async ({ page }) => {
    const plateau = await openPlateau(page);
    const microphone = await plateau.poseDevice('mic-dynamic-vocal', { xM: 5, yM: 6 });
    const input = await plateau.poseDevice('input-mic', { xM: 9, yM: 6 });
    // Sortie du micro et sortie de l'entrée micro : deux embases mâles. Le seul câble XLR du
    // catalogue a une fiche femelle et une fiche mâle (contrat, partie 7.2).
    await plateau.link({ device: microphone, port: 'out' }, { device: input, port: 'out' });
    await plateau.expectRefusal('no-cable-fits');
    await expectNothingPosed(plateau);
  });

  test('un port déjà pris : refus « port-occupied »', async ({ page }) => {
    const plateau = await openPlateau(page);
    const first = await plateau.poseDevice('mic-dynamic-vocal', { xM: 4, yM: 3 });
    const second = await plateau.poseDevice('mic-dynamic-vocal', { xM: 4, yM: 6 });
    const input = await plateau.poseDevice('input-mic', { xM: 8, yM: 4.5 });
    const cable = await plateau.connect(
      { device: first, port: 'out' },
      { device: input, port: 'in' },
    );
    await expect(plateau.port({ device: input, port: 'in' })).toHaveAttribute(
      'data-occupied',
      'true',
    );

    await plateau.link({ device: second, port: 'out' }, { device: input, port: 'in' });
    await plateau.expectRefusal('port-occupied');
    await expect(plateau.chooser).toBeHidden();
    // Le premier câble est toujours là, et lui seul.
    expect(await plateau.objectIds('cable')).toEqual([cable]);
    await expect(plateau.port({ device: second, port: 'out' })).toHaveAttribute(
      'data-occupied',
      'false',
    );
  });

  test("un refus ne change ni le document, ni l'historique", async ({ page }) => {
    const plateau = await openPlateau(page);
    const amp = await plateau.poseDevice('amp-2ch', { xM: 5, yM: 6 });
    const input = await plateau.poseDevice('input-mic', { xM: 9, yM: 6 });
    await expect.poll(() => plateau.stored((document) => document.seq)).toBe(2);
    const saved = await plateau.storedText();

    await plateau.link({ device: amp, port: 'out-1' }, { device: input, port: 'in' });
    await plateau.expectRefusal('no-cable-fits');
    expect(await plateau.storedText()).toBe(saved);

    // L'historique ne compte que les deux poses : deux annulations vident le plateau, et il n'y a
    // rien à rétablir avant la première.
    await expect(plateau.redo).toBeDisabled();
    await plateau.click(plateau.undo);
    await expect(plateau.device(input)).toBeHidden();
    await plateau.click(plateau.undo);
    await expect(plateau.device(amp)).toBeHidden();
    await expect(plateau.undo).toBeDisabled();
  });

  test('après un refus, le câblage reprend normalement', async ({ page }) => {
    const plateau = await openPlateau(page);
    const amp = await plateau.poseDevice('amp-2ch', { xM: 5, yM: 6 });
    const input = await plateau.poseDevice('input-mic', { xM: 9, yM: 6 });
    await plateau.link({ device: amp, port: 'out-1' }, { device: input, port: 'in' });
    await plateau.expectRefusal('no-cable-fits');

    // Sortie ligne de l'entrée micro vers l'entrée 1 de l'ampli : deux XLR, câble posé.
    const cable = await plateau.connect(
      { device: input, port: 'out' },
      { device: amp, port: 'in-1' },
    );
    await expect(plateau.cable(cable)).toHaveAttribute('data-def', 'xlr3-mf');
  });
});

// Contrat, partie 9.3, point 19 : « Message de refus. Il occupe un bandeau sous le plan. Il reste
// jusqu'à la prochaine action acceptée, jusqu'à Échap, ou jusqu'au clic sur "Fermer"
// (toast-close). »
test.describe('message de refus : un bandeau qui reste (contrat, partie 9.3, point 19)', () => {
  // Refus mécanique : sortie speakON d'ampli vers entrée XLR, aucun câble ne les relie.
  async function refused(page: Page): Promise<{ plateau: Plateau; amp: string; input: string }> {
    const plateau = await openPlateau(page);
    const amp = await plateau.poseDevice('amp-2ch', { xM: 5, yM: 6 });
    const input = await plateau.poseDevice('input-mic', { xM: 9, yM: 6 });
    await plateau.link({ device: amp, port: 'out-1' }, { device: input, port: 'in' });
    await plateau.expectRefusal('no-cable-fits');
    return { plateau, amp, input };
  }

  test('le message occupe un bandeau sous le plan', async ({ page }) => {
    const { plateau } = await refused(page);
    const toast = await plateau.toast.boundingBox();
    const plan = await plateau.plan.boundingBox();
    if (toast === null || plan === null) {
      throw new Error('le message et le plan doivent être affichés');
    }
    // Sous le plan : le haut du bandeau est au bas du plan, ou plus bas (à un pixel près).
    expect(toast.y).toBeGreaterThanOrEqual(plan.y + plan.height - 1);
    // Dans la colonne du plan : il ne déborde ni sur la palette, ni sur l'inspecteur.
    expect(toast.x).toBeGreaterThanOrEqual(plan.x - 1);
    expect(toast.x + toast.width).toBeLessThanOrEqual(plan.x + plan.width + 1);
    // Et dans la fenêtre, sans défilement.
    const viewport = page.viewportSize();
    expect(toast.y + toast.height).toBeLessThanOrEqual(viewport?.height ?? 0);
  });

  test('« Fermer » (toast-close) retire le message', async ({ page }) => {
    const { plateau } = await refused(page);
    const close = page.getByTestId('toast-close');
    await expect(close).toBeVisible();
    await expect(close).toHaveAccessibleName(/fermer/i);
    await close.click();
    await expect(plateau.toast).toBeHidden();
  });

  test('« Fermer » s’atteint et s’actionne au clavier', async ({ page }) => {
    const { plateau } = await refused(page);
    await page.getByTestId('toast-close').focus();
    await page.keyboard.press('Enter');
    await expect(plateau.toast).toBeHidden();
  });

  test('Échap retire le message', async ({ page }) => {
    const { plateau } = await refused(page);
    await page.keyboard.press('Escape');
    await expect(plateau.toast).toBeHidden();
  });

  test('une action acceptée retire le message', async ({ page }) => {
    const { plateau } = await refused(page);
    await plateau.poseDevice('speaker-passive', { xM: 12, yM: 9 });
    await expect(plateau.toast).toBeHidden();
  });

  // Il reste : ni le temps, ni un geste qui n'est pas une action acceptée ne le retirent.
  test('le message reste tant qu’aucun des trois n’a eu lieu : une minute, un zoom, une sélection', async ({
    page,
  }) => {
    await page.clock.install();
    const { plateau, amp } = await refused(page);
    await page.clock.runFor(60_000);
    await plateau.expectRefusal('no-cable-fits');
    await page.getByTestId('zoom-in').click();
    await plateau.selectDevice(amp);
    await plateau.expectRefusal('no-cable-fits');
  });

  test('un second refus ne retire pas le message : il dit le nouveau motif', async ({ page }) => {
    const { plateau, amp, input } = await refused(page);
    // Second refus, d'un autre motif : un micro déjà relié à l'entrée, un second micro sur la même
    // entrée (« port-occupied »).
    const first = await plateau.poseDevice('mic-dynamic-vocal', { xM: 9, yM: 2 });
    await plateau.connect({ device: first, port: 'out' }, { device: input, port: 'in' });
    await expect(plateau.toast).toBeHidden();
    await plateau.link({ device: amp, port: 'out-1' }, { device: input, port: 'out' });
    await plateau.expectRefusal('no-cable-fits');
    const second = await plateau.poseDevice('mic-dynamic-vocal', { xM: 12, yM: 2 });
    await expect(plateau.toast).toBeHidden();
    await plateau.link({ device: amp, port: 'out-2' }, { device: input, port: 'out' });
    await plateau.expectRefusal('no-cable-fits');
    await plateau.link({ device: second, port: 'out' }, { device: input, port: 'in' });
    await plateau.expectRefusal('port-occupied');
    await expect(page.getByTestId('toast')).toHaveCount(1);
  });
});
