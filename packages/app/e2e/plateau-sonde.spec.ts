// Sondes posées sur un câble (PRD, section 9, « Lecture de l'état » ; contrat du lot L2, parties
// 2.8 et 4.3).
//
// « Sonder : câble sélectionné, "Poser une sonde". La sonde affiche le niveau crête et moyen avec
// l'unité, l'état en toutes lettres et l'origine du signal. »
import { expect, test } from '@playwright/test';
import { STATUS_WORDS, buildVoiceLine, openPlateau } from './support/plateau';
import type { Plateau, VoiceLine } from './support/plateau';
import { displayedValues } from './support/screen';

// Niveaux sur le câble du micro, calculés à la main (détail dans plateau-visee.spec.ts) :
// voix chantée forte visée à 0,10 m par le micro chant, chargé par l'entrée micro.
//   Crête : -29,66 dBu. Moyen : 14 dB de facteur de crête plus bas, soit -43,66 dBu.
const MIC_PEAK_DBU = -29.66;
const MIC_MEAN_DBU = -43.66;
// Câble entre l'entrée micro (gain de 35 dB, sortie de 100 Ω) et l'ampli (entrée de 20 kΩ) :
//   -29,66 + 35 = +5,34 dBu à vide ; pont : 20 log(20000 / 20100) = -0,04 dB ; crête : +5,30 dBu.
//   Moyen : +5,30 - 14 = -8,70 dBu.
const LINE_GAIN_DB = 35;
const LINE_PEAK_DBU = 5.3;
const LINE_MEAN_DBU = -8.7;

// Voix au niveau fort, visée à 0,10 m (distance proposée par l'inspecteur).
async function buildLoudVoiceLine(plateau: Plateau): Promise<VoiceLine> {
  const line = await buildVoiceLine(plateau);
  await plateau.selectSource(line.voice);
  await plateau.choose(plateau.page.getByTestId('inspector-effort'), 'high');
  await plateau.aim(line.microphone, line.voice);
  return line;
}

test.describe('sonde', () => {
  test('câble sélectionné : « Poser une sonde » pose une sonde sur ce câble', async ({ page }) => {
    const plateau = await openPlateau(page);
    const line = await buildVoiceLine(plateau);
    await plateau.selectCable(line.cable);
    const add = page.getByTestId('inspector-add-probe');
    await expect(add).toHaveAccessibleName(/Poser une sonde/);

    await plateau.click(add);
    // Source s1, micro d2, entrée d3, câble c4 : la sonde est « p5 ».
    await expect(plateau.probe('p5')).toBeVisible();
    await expect
      .poll(() => plateau.stored((document) => document.probes))
      .toEqual([{ id: 'p5', cable: line.cable }]);
    for (const part of ['peak', 'mean', 'status', 'origin']) {
      await expect(page.getByTestId(`probe-p5-${part}`)).toBeVisible();
    }
    // La pose d'une sonde est une action : elle s'annule.
    await plateau.click(plateau.undo);
    await expect(plateau.probe('p5')).toBeHidden();
  });

  test('la sonde affiche la crête et le niveau moyen avec leur unité, à 0,1 dB du calcul à la main', async ({
    page,
  }) => {
    const plateau = await openPlateau(page);
    const line = await buildLoudVoiceLine(plateau);
    const probe = await plateau.addProbe(line.cable);

    await plateau.expectLevel(page.getByTestId(`probe-${probe}-peak`), MIC_PEAK_DBU, 'dBu');
    await plateau.expectLevel(page.getByTestId(`probe-${probe}-mean`), MIC_MEAN_DBU, 'dBu');
  });

  test("la sonde dit l'état en toutes lettres et l'origine du signal", async ({ page }) => {
    const plateau = await openPlateau(page);
    const line = await buildLoudVoiceLine(plateau);
    const probe = await plateau.addProbe(line.cable);

    await expect(page.getByTestId(`probe-${probe}-status`)).toContainText(STATUS_WORDS.ok);
    // L'origine est la source acoustique, dite par son nom, pas par son identifiant seul.
    await expect(page.getByTestId(`probe-${probe}-origin`)).toContainText('Voix chantée');
  });

  test('sans signal, la sonde dit « absent » et ne donne aucun niveau', async ({ page }) => {
    const plateau = await openPlateau(page);
    // Le micro ne vise aucune source : rien ne passe dans le câble.
    const line = await buildVoiceLine(plateau);
    const probe = await plateau.addProbe(line.cable);

    await expect(page.getByTestId(`probe-${probe}-status`)).toContainText(STATUS_WORDS.absent);
    await expect(page.getByTestId(`probe-${probe}-status`)).not.toContainText(STATUS_WORDS.ok);
    for (const part of ['peak', 'mean']) {
      const text = await page.getByTestId(`probe-${probe}-${part}`).innerText();
      expect(displayedValues(text), `${part} : « ${text} »`).toEqual([]);
    }
  });

  test('la sonde suit les réglages : viser la source fait apparaître le niveau', async ({
    page,
  }) => {
    const plateau = await openPlateau(page);
    const line = await buildVoiceLine(plateau);
    const probe = await plateau.addProbe(line.cable);
    await expect(page.getByTestId(`probe-${probe}-status`)).toContainText(STATUS_WORDS.absent);

    await plateau.selectSource(line.voice);
    await plateau.choose(page.getByTestId('inspector-effort'), 'high');
    await plateau.aim(line.microphone, line.voice);
    await expect(page.getByTestId(`probe-${probe}-status`)).toContainText(STATUS_WORDS.ok);
    await plateau.expectLevel(page.getByTestId(`probe-${probe}-peak`), MIC_PEAK_DBU, 'dBu');
  });

  test('après un étage de gain, la sonde lit un niveau ligne : +5,30 dBu en crête', async ({
    page,
  }) => {
    const plateau = await openPlateau(page);
    const line = await buildLoudVoiceLine(plateau);
    const amp = await plateau.poseDevice('amp-2ch', { xM: 9, yM: 7 });
    const toAmp = await plateau.connect(
      { device: line.input, port: 'out' },
      { device: amp, port: 'in-1' },
    );
    await plateau.selectDevice(line.input);
    await plateau.setNumber(plateau.param('gain'), LINE_GAIN_DB);

    const probe = await plateau.addProbe(toAmp);
    await plateau.expectLevel(page.getByTestId(`probe-${probe}-peak`), LINE_PEAK_DBU, 'dBu');
    await plateau.expectLevel(page.getByTestId(`probe-${probe}-mean`), LINE_MEAN_DBU, 'dBu');
    // +5,30 dBu : dans la fenêtre cible de 0 à +9 dBu.
    await expect(page.getByTestId(`probe-${probe}-status`)).toContainText(STATUS_WORDS.ok);
    await expect(page.getByTestId(`probe-${probe}-origin`)).toContainText('Voix chantée');
  });

  test('sans gain, la même sonde dit « trop faible »', async ({ page }) => {
    const plateau = await openPlateau(page);
    const line = await buildLoudVoiceLine(plateau);
    const amp = await plateau.poseDevice('amp-2ch', { xM: 9, yM: 7 });
    const toAmp = await plateau.connect(
      { device: line.input, port: 'out' },
      { device: amp, port: 'in-1' },
    );
    // Gain de 0 dB : -29,7 dBu en sortie de l'entrée micro, après un étage actif, sous 0 dBu.
    const probe = await plateau.addProbe(toAmp);
    await expect(page.getByTestId(`probe-${probe}-status`)).toContainText(STATUS_WORDS.low);
  });

  test('« Retirer la sonde » la retire', async ({ page }) => {
    const plateau = await openPlateau(page);
    const line = await buildVoiceLine(plateau);
    const probe = await plateau.addProbe(line.cable);
    await expect(plateau.probe(probe)).toBeVisible();

    // Le câble est toujours sélectionné : l'inspecteur propose de retirer sa sonde.
    await plateau.click(page.getByTestId('inspector-remove-probe'));
    await expect(plateau.probe(probe)).toBeHidden();
    await expect.poll(() => plateau.stored((document) => document.probes)).toEqual([]);
    await expect(plateau.cable(line.cable)).toBeVisible();
  });

  test('retirer le câble retire sa sonde', async ({ page }) => {
    const plateau = await openPlateau(page);
    const line = await buildVoiceLine(plateau);
    const probe = await plateau.addProbe(line.cable);
    await plateau.click(page.getByTestId('inspector-delete'));
    await expect(plateau.cable(line.cable)).toBeHidden();
    await expect(plateau.probe(probe)).toBeHidden();
    await expect.poll(() => plateau.stored((document) => document.probes)).toEqual([]);
  });

  test('la sonde reste affichée quand la sélection change', async ({ page }) => {
    const plateau = await openPlateau(page);
    const line = await buildLoudVoiceLine(plateau);
    const probe = await plateau.addProbe(line.cable);
    await plateau.selectDevice(line.input);
    await expect(plateau.probe(probe)).toBeVisible();
    await plateau.expectLevel(page.getByTestId(`probe-${probe}-peak`), MIC_PEAK_DBU, 'dBu');
  });
});
