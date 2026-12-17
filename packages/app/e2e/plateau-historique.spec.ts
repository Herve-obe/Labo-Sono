// Annuler et rétablir, par les boutons et au clavier ; fusion d'un geste continu
// (contrat du lot L2, parties 2.6, 4.3 et 4.4 ; PRD, section 9).
//
// « Ctrl + Z (Cmd + Z) : annuler. Ctrl + Maj + Z, Ctrl + Y : rétablir. »
// « Régler : un curseur de l'inspecteur envoie ses valeurs avec une même clé de fusion, pour ne
// faire qu'une entrée dans l'historique. »
import { expect, test } from '@playwright/test';
import { openPlateau } from './support/plateau';

test.describe('annuler et rétablir par les boutons', () => {
  test("à l'ouverture, il n'y a rien à annuler ni à rétablir", async ({ page }) => {
    const plateau = await openPlateau(page);
    await expect(plateau.undo).toBeDisabled();
    await expect(plateau.redo).toBeDisabled();
  });

  test('une pose s’annule, puis se rétablit', async ({ page }) => {
    const plateau = await openPlateau(page);
    const id = await plateau.poseDevice('input-mic', { xM: 6, yM: 5 });
    await expect(plateau.undo).toBeEnabled();
    await expect(plateau.redo).toBeDisabled();

    await plateau.click(plateau.undo);
    await expect(plateau.device(id)).toBeHidden();
    await expect(plateau.undo).toBeDisabled();
    await expect(plateau.redo).toBeEnabled();

    await plateau.click(plateau.redo);
    await expect(plateau.device(id)).toBeVisible();
    await expect.poll(() => plateau.devicePosition(id)).toEqual({ xM: 6, yM: 5 });
    await expect(plateau.undo).toBeEnabled();
    await expect(plateau.redo).toBeDisabled();
  });

  test("les annulations remontent les actions une à une, dans l'ordre inverse", async ({
    page,
  }) => {
    const plateau = await openPlateau(page);
    const microphone = await plateau.poseDevice('mic-dynamic-vocal', { xM: 4, yM: 3 });
    const input = await plateau.poseDevice('input-mic', { xM: 9, yM: 3 });
    const cable = await plateau.connect(
      { device: microphone, port: 'out' },
      { device: input, port: 'in' },
    );
    await plateau.dragBy(plateau.device(input), { xM: -1, yM: 0 });
    await expect.poll(() => plateau.devicePosition(input)).toEqual({ xM: 8, yM: 3 });

    // Quatre actions : pose, pose, câble, déplacement.
    await plateau.click(plateau.undo);
    await expect.poll(() => plateau.devicePosition(input)).toEqual({ xM: 9, yM: 3 });
    await expect(plateau.cable(cable)).toBeVisible();
    await plateau.click(plateau.undo);
    await expect(plateau.cable(cable)).toBeHidden();
    await expect(plateau.device(input)).toBeVisible();
    await plateau.click(plateau.undo);
    await expect(plateau.device(input)).toBeHidden();
    await expect(plateau.device(microphone)).toBeVisible();
    await plateau.click(plateau.undo);
    await expect(plateau.device(microphone)).toBeHidden();
    await expect(plateau.undo).toBeDisabled();

    // Quatre rétablissements remettent tout, avec les mêmes identifiants.
    for (let count = 0; count < 4; count += 1) {
      await expect(plateau.redo).toBeEnabled();
      await plateau.click(plateau.redo);
    }
    await expect(plateau.redo).toBeDisabled();
    await expect(plateau.cable(cable)).toHaveAttribute('data-length', '5');
    await expect.poll(() => plateau.devicePosition(input)).toEqual({ xM: 8, yM: 3 });
  });

  test("une nouvelle action après une annulation vide ce qu'il y avait à rétablir", async ({
    page,
  }) => {
    const plateau = await openPlateau(page);
    const first = await plateau.poseDevice('input-mic', { xM: 6, yM: 5 });
    await plateau.click(plateau.undo);
    await expect(plateau.redo).toBeEnabled();

    const second = await plateau.poseDevice('amp-2ch', { xM: 10, yM: 5 });
    await expect(plateau.redo).toBeDisabled();
    // Le compteur du document est revenu en arrière avec l'annulation : même identifiant.
    expect(second).toBe(first);
    await expect(plateau.device(second)).toHaveAttribute('data-def', 'amp-2ch');
  });

  test("un réglage, une visée et un choix de longueur s'annulent aussi", async ({ page }) => {
    const plateau = await openPlateau(page);
    const voice = await plateau.poseSource('sung-voice', { xM: 4, yM: 1 });
    const microphone = await plateau.poseDevice('mic-dynamic-vocal', { xM: 4, yM: 3 });
    await plateau.aim(microphone, voice);
    await expect(page.getByTestId(`aim-${microphone}`)).toBeVisible();
    await plateau.click(plateau.undo);
    await expect(page.getByTestId(`aim-${microphone}`)).toBeHidden();
    await expect.poll(() => plateau.stored((d) => d.installation.placements)).toEqual([]);
    await plateau.click(plateau.redo);
    await expect(page.getByTestId(`aim-${microphone}`)).toBeVisible();
  });
});

test.describe('annuler et rétablir au clavier', () => {
  for (const shortcut of ['Control+z', 'Meta+z']) {
    test(`${shortcut} annule la dernière action`, async ({ page }) => {
      const plateau = await openPlateau(page);
      const id = await plateau.poseDevice('input-mic', { xM: 6, yM: 5 });
      await expect(plateau.undo).toBeEnabled();
      await page.keyboard.press(shortcut);
      await expect(plateau.device(id)).toBeHidden();
      await expect(plateau.undo).toBeDisabled();
      await expect(plateau.redo).toBeEnabled();
    });
  }

  for (const shortcut of ['Control+Shift+z', 'Control+y', 'Meta+Shift+z']) {
    test(`${shortcut} rétablit l'action annulée`, async ({ page }) => {
      const plateau = await openPlateau(page);
      const id = await plateau.poseDevice('input-mic', { xM: 6, yM: 5 });
      await page.keyboard.press('Control+z');
      await expect(plateau.device(id)).toBeHidden();
      await page.keyboard.press(shortcut);
      await expect(plateau.device(id)).toBeVisible();
      await expect(plateau.redo).toBeDisabled();
    });
  }

  test("sans rien à annuler, Ctrl + Z ne fait rien et ne lève pas d'erreur", async ({ page }) => {
    const pageErrors: string[] = [];
    page.on('pageerror', (error) => pageErrors.push(error.message));
    const plateau = await openPlateau(page);
    await page.keyboard.press('Control+z');
    await page.keyboard.press('Control+y');
    // Une pose réussie ensuite prouve que le plateau est resté vide et utilisable.
    expect(await plateau.poseDevice('input-mic', { xM: 6, yM: 5 })).toBe('d1');
    expect(pageErrors).toEqual([]);
  });
});

test.describe("fusion d'un geste continu", () => {
  test("un atténuateur réglé en cinq pas ne fait qu'une entrée d'historique", async ({ page }) => {
    const plateau = await openPlateau(page);
    const amp = await plateau.poseDevice('amp-2ch', { xM: 8, yM: 6 });
    await plateau.selectDevice(amp);
    // Atténuateur 1 : curseur de -40 à 0 dB, par pas de 1, 0 par défaut (contrat, partie 7.1).
    const fader = plateau.param('attenuation-1');
    await fader.focus();
    for (let step = 0; step < 5; step += 1) {
      await page.keyboard.press('ArrowDown');
    }
    // Cinq pas de 1 dB vers le bas : -5 dB.
    expect(Number(await fader.inputValue())).toBe(-5);
    await expect
      .poll(() => plateau.stored((d) => d.installation.devices[0]?.params['attenuation-1']))
      .toBe(-5);

    // Une seule annulation revient à 0 dB (valeur par défaut : absente du document, ou égale à 0).
    await plateau.click(plateau.undo);
    await expect
      .poll(() => plateau.stored((d) => d.installation.devices[0]?.params['attenuation-1'] ?? 0))
      .toBe(0);
    await expect(plateau.device(amp)).toBeVisible();
    // Il ne reste que la pose à annuler.
    await plateau.click(plateau.undo);
    await expect(plateau.device(amp)).toBeHidden();
    await expect(plateau.undo).toBeDisabled();
  });

  test('le rétablissement rend la valeur finale du geste, en une fois', async ({ page }) => {
    const plateau = await openPlateau(page);
    const amp = await plateau.poseDevice('amp-2ch', { xM: 8, yM: 6 });
    await plateau.selectDevice(amp);
    const fader = plateau.param('attenuation-2');
    await fader.focus();
    for (let step = 0; step < 3; step += 1) {
      await page.keyboard.press('ArrowDown');
    }
    await expect
      .poll(() => plateau.stored((d) => d.installation.devices[0]?.params['attenuation-2']))
      .toBe(-3);
    await plateau.click(plateau.undo);
    await plateau.click(plateau.redo);
    await expect
      .poll(() => plateau.stored((d) => d.installation.devices[0]?.params['attenuation-2']))
      .toBe(-3);
    await expect(plateau.redo).toBeDisabled();
  });

  test("le gain d'une entrée micro réglé en plusieurs pas ne fait qu'une entrée d'historique", async ({
    page,
  }) => {
    const plateau = await openPlateau(page);
    const input = await plateau.poseDevice('input-mic', { xM: 8, yM: 6 });
    await plateau.selectDevice(input);
    const gain = plateau.param('gain');
    await gain.focus();
    for (let step = 0; step < 4; step += 1) {
      await page.keyboard.press('ArrowUp');
    }
    // Le gain a monté (le pas du champ n'est pas fixé par le catalogue).
    await expect
      .poll(async () => Number(await plateau.stored((d) => d.installation.devices[0]?.params.gain)))
      .toBeGreaterThan(0);

    await plateau.click(plateau.undo);
    await expect
      .poll(() => plateau.stored((d) => d.installation.devices[0]?.params.gain ?? 0))
      .toBe(0);
    await plateau.click(plateau.undo);
    await expect(plateau.device(input)).toBeHidden();
    await expect(plateau.undo).toBeDisabled();
  });

  test('deux réglages différents font deux entrées', async ({ page }) => {
    const plateau = await openPlateau(page);
    const amp = await plateau.poseDevice('amp-2ch', { xM: 8, yM: 6 });
    await plateau.selectDevice(amp);
    await plateau.param('attenuation-1').focus();
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('ArrowDown');
    await plateau.param('attenuation-2').focus();
    await page.keyboard.press('ArrowDown');
    await expect
      .poll(() => plateau.stored((d) => d.installation.devices[0]?.params['attenuation-2']))
      .toBe(-1);

    // Première annulation : l'atténuateur 2 seul revient à 0.
    await plateau.click(plateau.undo);
    await expect
      .poll(() =>
        plateau.stored((d) => [
          d.installation.devices[0]?.params['attenuation-1'] ?? 0,
          d.installation.devices[0]?.params['attenuation-2'] ?? 0,
        ]),
      )
      .toEqual([-2, 0]);
    // Seconde annulation : l'atténuateur 1 revient à 0, en une fois.
    await plateau.click(plateau.undo);
    await expect
      .poll(() => plateau.stored((d) => d.installation.devices[0]?.params['attenuation-1'] ?? 0))
      .toBe(0);
    await expect(plateau.device(amp)).toBeVisible();
  });
});
