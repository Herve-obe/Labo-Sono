// Viser une source avec un micro (contrat du lot L2, parties 2.3, 4.3 et 7.6).
//
// « Viser : micro sélectionné, l'inspecteur propose la source et la distance. »
// « Quand l'utilisateur choisit la source visée par un micro, l'inspecteur propose une distance de
// 0,10 m, qu'il peut changer. » La distance va de 0,05 m à 10 m et ne dépend pas des positions sur
// le plan.
import { expect, test } from '@playwright/test';
import { STATUS_WORDS, buildVoiceLine, openPlateau } from './support/plateau';

// Niveau de crête à la sortie du micro chant, calculé à la main (formules du lot L1).
// Voix chantée forte : 84 dB SPL moyens à 1 m + 14 dB de facteur de crête = 98 dB SPL.
//   À 0,10 m : 98 + 20 log(1 / 0,10) = 118 dB SPL ; pression : 10^((118 - 94) / 20) = 15,85 Pa.
//   Micro de 1,85 mV/Pa : 29,32 mV, soit 20 log(0,02932 / 0,775) = -28,44 dBu à vide.
//   Sortie de 300 Ω chargée par les 2 kΩ de l'entrée micro : 20 log(2000 / 2300) = -1,21 dB.
//   Sortie du micro : -29,66 dBu.
const PEAK_AT_10_CM_DBU = -29.66;
// À 0,05 m, la distance est divisée par 2 : 20 log(2) = +6,02 dB, soit -23,64 dBu.
const PEAK_AT_5_CM_DBU = -23.64;
// À 1 m : 20 dB de moins qu'à 0,10 m, soit -49,66 dBu.
const PEAK_AT_1_M_DBU = -49.66;

test.describe('visée', () => {
  test("micro sélectionné : l'inspecteur propose la source, puis 0,10 m par défaut", async ({
    page,
  }) => {
    const plateau = await openPlateau(page);
    const line = await buildVoiceLine(plateau);
    await plateau.selectDevice(line.microphone);

    const source = page.getByTestId('inspector-aim-source');
    await expect(source).toBeVisible();
    // Aucune source visée pour l'instant.
    await expect(page.getByTestId(`aim-${line.microphone}`)).toBeHidden();
    await expect.poll(() => plateau.stored((d) => d.installation.placements)).toEqual([]);

    await plateau.choose(source, line.voice);
    await expect(source).toHaveValue(line.voice);
    await expect(page.getByTestId(`aim-${line.microphone}`)).toBeVisible();
    const distance = page.getByTestId('inspector-aim-distance');
    await expect(distance).toBeVisible();
    expect(Number(await distance.inputValue())).toBe(0.1);
    await expect
      .poll(() => plateau.stored((d) => d.installation.placements))
      .toEqual([{ source: line.voice, microphone: line.microphone, distanceM: 0.1 }]);
  });

  test('viser fait arriver le signal à la sortie du micro', async ({ page }) => {
    const plateau = await openPlateau(page);
    const line = await buildVoiceLine(plateau);
    const out = { device: line.microphone, port: 'out' };
    await plateau.expectStatus(out, 'absent');
    await plateau.expectStatus({ device: line.input, port: 'in' }, 'absent');

    await plateau.aim(line.microphone, line.voice);
    // Un point de niveau micro n'est jamais « trop faible » : présent, il est « correct ».
    await plateau.expectStatus(out, 'ok');
    await plateau.expectStatus({ device: line.input, port: 'in' }, 'ok');
  });

  test('le niveau suit la distance : -29,66 dBu à 0,10 m, -23,64 dBu à 0,05 m, -49,66 dBu à 1 m', async ({
    page,
  }) => {
    const plateau = await openPlateau(page);
    const line = await buildVoiceLine(plateau);
    await plateau.selectSource(line.voice);
    await plateau.choose(page.getByTestId('inspector-effort'), 'high');
    await plateau.aim(line.microphone, line.voice);

    const out = page.getByTestId('inspector-port-out');
    await expect(out).toContainText(STATUS_WORDS.ok);
    await plateau.expectLevel(out, PEAK_AT_10_CM_DBU, 'dBu');

    const distance = page.getByTestId('inspector-aim-distance');
    await plateau.setNumber(distance, 0.05);
    await plateau.expectLevel(out, PEAK_AT_5_CM_DBU, 'dBu');
    await expect
      .poll(() => plateau.stored((d) => d.installation.placements[0]?.distanceM))
      .toBe(0.05);

    await plateau.setNumber(distance, 1);
    await plateau.expectLevel(out, PEAK_AT_1_M_DBU, 'dBu');
  });

  test('la distance se règle jusqu’aux bornes : 0,05 m et 10 m', async ({ page }) => {
    const plateau = await openPlateau(page);
    const line = await buildVoiceLine(plateau, { aim: true });
    const distance = page.getByTestId('inspector-aim-distance');
    for (const value of [0.05, 10]) {
      await plateau.setNumber(distance, value);
      await expect
        .poll(() => plateau.stored((d) => d.installation.placements[0]?.distanceM))
        .toBe(value);
    }
    await expect(page.getByTestId(`aim-${line.microphone}`)).toBeVisible();
  });

  test('la distance ne dépend pas des positions sur le plan', async ({ page }) => {
    const plateau = await openPlateau(page);
    const line = await buildVoiceLine(plateau, { aim: true });
    await expect
      .poll(() => plateau.stored((d) => d.installation.placements[0]?.distanceM))
      .toBe(0.1);
    // La source part 3 m plus loin sur le plan : la visée garde ses 0,10 m, le trait la suit.
    await plateau.dragBy(plateau.source(line.voice), { xM: 3, yM: 0 });
    await expect.poll(() => plateau.sourcePosition(line.voice)).toEqual({ xM: 7, yM: 1 });
    await expect
      .poll(() => plateau.stored((d) => d.installation.placements[0]?.distanceM))
      .toBe(0.1);
    await expect(page.getByTestId(`aim-${line.microphone}`)).toBeVisible();
  });

  test('choisir une autre source remplace la visée du micro', async ({ page }) => {
    const plateau = await openPlateau(page);
    const line = await buildVoiceLine(plateau, { aim: true });
    const other = await plateau.poseSource('spoken-voice', { xM: 7, yM: 1 });

    await plateau.selectDevice(line.microphone);
    await plateau.choose(page.getByTestId('inspector-aim-source'), other);
    // Un micro ne vise qu'une source : la visée est remplacée, pas ajoutée.
    await expect
      .poll(() => plateau.stored((d) => d.installation.placements.map((p) => p.source)))
      .toEqual([other]);
    await expect(page.locator('[data-testid^="aim-"]')).toHaveCount(1);
  });

  test('ne plus viser retire le trait et le signal', async ({ page }) => {
    const plateau = await openPlateau(page);
    const line = await buildVoiceLine(plateau, { aim: true });
    await plateau.expectStatus({ device: line.microphone, port: 'out' }, 'ok');

    // Première option de la liste, de valeur vide : aucune source.
    await plateau.choose(page.getByTestId('inspector-aim-source'), '');
    await expect(page.getByTestId(`aim-${line.microphone}`)).toBeHidden();
    await expect.poll(() => plateau.stored((d) => d.installation.placements)).toEqual([]);
    await plateau.expectStatus({ device: line.microphone, port: 'out' }, 'absent');
  });

  test('retirer la source retire aussi la visée', async ({ page }) => {
    const plateau = await openPlateau(page);
    const line = await buildVoiceLine(plateau, { aim: true });
    await plateau.selectSource(line.voice);
    await plateau.click(page.getByTestId('inspector-delete'));
    await expect(plateau.source(line.voice)).toBeHidden();
    await expect(page.getByTestId(`aim-${line.microphone}`)).toBeHidden();
    await expect.poll(() => plateau.stored((d) => d.installation.placements)).toEqual([]);
  });

  test('un appareil sans capsule ne propose pas de visée', async ({ page }) => {
    const plateau = await openPlateau(page);
    const line = await buildVoiceLine(plateau);
    await plateau.selectDevice(line.input);
    await expect(page.getByTestId('inspector-param-gain')).toBeVisible();
    await expect(page.getByTestId('inspector-aim-source')).toBeHidden();
    await expect(page.getByTestId('inspector-aim-distance')).toBeHidden();
  });
});
