// Règle de longueur des câbles (PRD, section 4 : « un câble de 10 m ne relie pas deux points à
// 25 m » ; contrat du lot L2, partie 2.4).
//
// « La distance à couvrir par un câble est la distance en ligne droite entre les positions des deux
// parties qui portent ses ports. Un câble convient si lengthM est supérieur ou égal à cette
// distance. Sinon : cable-too-short, à la pose comme au changement de longueur. »
// « Un déplacement qui rendrait un câble trop court est refusé (cable-too-short) ; le message nomme
// le câble et sa longueur. »
import { expect, test } from '@playwright/test';
import { openPlateau } from './support/plateau';

test.describe('câble trop court à la pose', () => {
  test('la longueur proposée est la plus courte qui couvre la distance', async ({ page }) => {
    const plateau = await openPlateau(page);
    // Distance : racine(6² + 2,5²) = racine(42,25) = 6,5 m.
    // Câble XLR : 1 ; 2,5 ; 5 ; 10 ; 15 ; 20 ; 30 m. La plus courte longueur qui convient : 10 m.
    const microphone = await plateau.poseDevice('mic-dynamic-vocal', { xM: 3, yM: 3 });
    const input = await plateau.poseDevice('input-mic', { xM: 9, yM: 5.5 });
    await plateau.link({ device: microphone, port: 'out' }, { device: input, port: 'in' });

    await expect(plateau.chooser).toBeVisible();
    await expect(page.getByTestId('cable-length-10')).toHaveAttribute('data-selected', 'true');
    for (const tooShort of [1, 2.5, 5]) {
      await expect(page.getByTestId(`cable-length-${tooShort}`), `${tooShort} m`).toBeDisabled();
    }
    await page.keyboard.press('Enter');
    await expect(plateau.cable('c3')).toHaveAttribute('data-length', '10');
  });

  test('aucune longueur du catalogue ne couvre la distance : refus « cable-too-short », sans choix', async ({
    page,
  }) => {
    const plateau = await openPlateau(page);
    // Guitare et boîte de direct à 11 m l'une de l'autre. Les deux câbles qui relient deux embases
    // jack TS (jack TS et jack TRS) font au plus 9 m (contrat, partie 7.2).
    const guitar = await plateau.poseDevice('electric-guitar-passive', { xM: 2, yM: 2 });
    const di = await plateau.poseDevice('di-passive', { xM: 13, yM: 2 });
    await plateau.link({ device: guitar, port: 'out' }, { device: di, port: 'in' });

    const message = await plateau.expectRefusal('cable-too-short');
    expect(message).toMatch(/câble/i);
    await expect(plateau.chooser).toBeHidden();
    expect(await plateau.objectIds('cable')).toEqual([]);
    await expect(plateau.port({ device: guitar, port: 'out' })).toHaveAttribute(
      'data-occupied',
      'false',
    );
  });

  test('rapprochés à 9 m, les mêmes appareils se câblent', async ({ page }) => {
    const plateau = await openPlateau(page);
    // 9 m exactement : la longueur de 9 m convient (« supérieur ou égal »).
    const guitar = await plateau.poseDevice('electric-guitar-passive', { xM: 2, yM: 2 });
    const di = await plateau.poseDevice('di-passive', { xM: 11, yM: 2 });
    const cable = await plateau.connect(
      { device: guitar, port: 'out' },
      { device: di, port: 'in' },
    );
    await expect(plateau.cable(cable)).toHaveAttribute('data-def', 'jack635-ts');
    await expect(plateau.cable(cable)).toHaveAttribute('data-length', '9');
    // Erreur plausible voulue (docs/lots/L2-hypotheses.md, partie 8) : 9 m de liaison asymétrique
    // dépassent la limite de 6 m. Le câble est posé, et le défaut se lit sur ses ports.
    await expect
      .poll(() =>
        plateau.faultsOn([
          { device: guitar, port: 'out' },
          { device: di, port: 'in' },
        ]),
      )
      .toContain('unbalanced-long');
  });
});

test.describe('câble trop court au déplacement', () => {
  test('éloigner un appareil au-delà de la longueur de son câble est refusé : il revient à sa place', async ({
    page,
  }) => {
    const plateau = await openPlateau(page);
    const microphone = await plateau.poseDevice('mic-dynamic-vocal', { xM: 4, yM: 3 });
    const input = await plateau.poseDevice('input-mic', { xM: 9, yM: 3 });
    const cable = await plateau.connect(
      { device: microphone, port: 'out' },
      { device: input, port: 'in' },
    );
    await expect(plateau.cable(cable)).toHaveAttribute('data-length', '5');
    await expect.poll(() => plateau.devicePosition(input)).toEqual({ xM: 9, yM: 3 });
    const saved = await plateau.storedText();
    const before = await plateau.center(plateau.device(input));

    // 2 m plus loin : 7 m à couvrir pour 5 m de câble.
    await plateau.dragBy(plateau.device(input), { xM: 2, yM: 0 });
    const message = await plateau.expectRefusal('cable-too-short');
    // « Le message nomme le câble et sa longueur » : par le libellé du modèle et la longueur, sans
    // identifiant interne (contrat, partie 8.1, point 8).
    expect(message).toContain('Câble XLR 3 points de 5 m');

    // Le document n'a pas changé, et le symbole est revenu à sa place.
    expect(await plateau.storedText()).toBe(saved);
    await expect
      .poll(async () => {
        const after = await plateau.center(plateau.device(input));
        return Math.hypot(after.x - before.x, after.y - before.y);
      })
      .toBeLessThan(2);
    await expect(plateau.cable(cable)).toBeVisible();
  });

  test('le refus vaut aussi pour l’autre bout du câble', async ({ page }) => {
    const plateau = await openPlateau(page);
    const microphone = await plateau.poseDevice('mic-dynamic-vocal', { xM: 4, yM: 3 });
    const input = await plateau.poseDevice('input-mic', { xM: 9, yM: 3 });
    await plateau.connect({ device: microphone, port: 'out' }, { device: input, port: 'in' });
    // Le micro recule de 1 m vers la gauche : 6 m à couvrir pour 5 m de câble.
    await plateau.dragBy(plateau.device(microphone), { xM: -1, yM: 0 });
    await plateau.expectRefusal('cable-too-short');
    await expect.poll(() => plateau.devicePosition(microphone)).toEqual({ xM: 4, yM: 3 });
  });

  test('un déplacement qui reste dans la longueur du câble est accepté', async ({ page }) => {
    const plateau = await openPlateau(page);
    const microphone = await plateau.poseDevice('mic-dynamic-vocal', { xM: 4, yM: 3 });
    const input = await plateau.poseDevice('input-mic', { xM: 9, yM: 3 });
    await plateau.connect({ device: microphone, port: 'out' }, { device: input, port: 'in' });
    // De (9 ; 3) à (8 ; 6) : racine(4² + 3²) = 5 m, la longueur du câble exactement.
    await plateau.dragBy(plateau.device(input), { xM: -1, yM: 3 });
    await expect.poll(() => plateau.devicePosition(input)).toEqual({ xM: 8, yM: 6 });
    await expect(plateau.toast).toBeHidden();
  });

  test('après un câble plus long, le même déplacement passe', async ({ page }) => {
    const plateau = await openPlateau(page);
    const microphone = await plateau.poseDevice('mic-dynamic-vocal', { xM: 4, yM: 3 });
    const input = await plateau.poseDevice('input-mic', { xM: 9, yM: 3 });
    const cable = await plateau.connect(
      { device: microphone, port: 'out' },
      { device: input, port: 'in' },
    );
    // Longueur portée à 10 m dans l'inspecteur du câble.
    await plateau.selectCable(cable);
    await plateau.choose(page.getByTestId('inspector-cable-length'), '10');
    await expect(plateau.cable(cable)).toHaveAttribute('data-length', '10');

    await plateau.dragBy(plateau.device(input), { xM: 2, yM: 0 });
    await expect.poll(() => plateau.devicePosition(input)).toEqual({ xM: 11, yM: 3 });
  });
});
