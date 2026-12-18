// Inspecteur de la vue Plateau (contrat du lot L2, parties 4.2 et 4.3).
//
// « Sélectionner : un clic sur un appareil, un câble ou une source ; l'inspecteur le décrit. »
// Attribut « data-kind » : none, device, cable, source.
import { expect, test } from '@playwright/test';
import { STATUS_WORDS, buildVoiceLine, openPlateau } from './support/plateau';

test.describe("inspecteur d'un appareil", () => {
  test('rien de sélectionné : « data-kind » vaut « none »', async ({ page }) => {
    const plateau = await openPlateau(page);
    await plateau.poseDevice('input-mic', { xM: 8, yM: 6 });
    // Poser un appareil ne le sélectionne pas forcément : on désélectionne par Échap.
    await page.keyboard.press('Escape');
    await expect(plateau.inspector).toHaveAttribute('data-kind', 'none');
    await expect(page.getByTestId('inspector-delete')).toBeHidden();
  });

  test("un clic sur un appareil le sélectionne : nom, réglages et ports s'affichent", async ({
    page,
  }) => {
    const plateau = await openPlateau(page);
    const input = await plateau.poseDevice('input-mic', { xM: 8, yM: 6 });
    const other = await plateau.poseDevice('mic-dynamic-vocal', { xM: 4, yM: 6 });
    await plateau.selectDevice(input);

    await expect(plateau.inspector).toHaveAttribute('data-kind', 'device');
    await expect(plateau.device(other)).not.toHaveAttribute('data-selected', 'true');
    // Libellé du catalogue (lot L1).
    await expect(page.getByTestId('inspector-title')).toHaveText(/Entrée micro générique/);
    // Réglages de l'entrée micro : gain (nombre) et 48 V (booléen).
    await expect(page.getByTestId('inspector-param-gain')).toBeVisible();
    await expect(page.getByTestId('inspector-param-gain')).toHaveAccessibleName(/Gain/);
    await expect(page.getByTestId('inspector-param-phantom')).toBeVisible();
    await expect(page.getByTestId('inspector-param-phantom')).toHaveAccessibleName(/48 V/);
    await expect(page.getByTestId('inspector-param-phantom')).not.toBeChecked();
    // Ports : libellé, état en toutes lettres. Rien n'est branché : « absent ».
    await expect(page.getByTestId('inspector-port-in')).toContainText('Entrée micro');
    await expect(page.getByTestId('inspector-port-in')).toContainText(STATUS_WORDS.absent);
    await expect(page.getByTestId('inspector-port-out')).toContainText('Sortie ligne');
    await expect(page.getByTestId('inspector-port-out')).toContainText(STATUS_WORDS.absent);
    await expect(page.getByTestId('inspector-delete')).toBeVisible();
  });

  test('sélectionner un autre appareil remplace la sélection', async ({ page }) => {
    const plateau = await openPlateau(page);
    const input = await plateau.poseDevice('input-mic', { xM: 8, yM: 6 });
    const amp = await plateau.poseDevice('amp-2ch', { xM: 4, yM: 6 });
    await plateau.selectDevice(input);
    await plateau.selectDevice(amp);
    await expect(plateau.device(input)).not.toHaveAttribute('data-selected', 'true');
    await expect(page.getByTestId('inspector-title')).toHaveText(/Amplificateur 2 canaux/);
    // Réglages de l'ampli (contrat, partie 7.1) : deux atténuateurs, de -40 à 0 dB, 0 par défaut.
    for (const param of ['attenuation-1', 'attenuation-2']) {
      const field = page.getByTestId(`inspector-param-${param}`);
      await expect(field).toBeVisible();
      await expect(field).toHaveAttribute('min', '-40');
      await expect(field).toHaveAttribute('max', '0');
      expect(Number(await field.inputValue())).toBe(0);
    }
    await expect(page.getByTestId('inspector-param-attenuation-1')).toHaveAccessibleName(
      /Atténuateur 1/,
    );
    for (const port of ['in-1', 'in-2', 'out-1', 'out-2']) {
      await expect(page.getByTestId(`inspector-port-${port}`)).toBeVisible();
    }
    await expect(page.getByTestId('inspector-param-gain')).toBeHidden();
  });

  test("l'état des ports se lit en toutes lettres, avec le niveau et son unité", async ({
    page,
  }) => {
    const plateau = await openPlateau(page);
    const line = await buildVoiceLine(plateau);
    await plateau.selectSource(line.voice);
    await plateau.choose(page.getByTestId('inspector-effort'), 'high');
    await plateau.aim(line.microphone, line.voice);

    await plateau.selectDevice(line.input);
    // Entrée de l'entrée micro : -29,66 dBu en crête (calcul dans plateau-visee.spec.ts), niveau
    // micro, donc « correct ».
    const input = page.getByTestId('inspector-port-in');
    await expect(input).toContainText(STATUS_WORDS.ok);
    await plateau.expectLevel(input, -29.66, 'dBu');
    // Sortie, gain de 0 dB, rien de branché derrière : -29,66 dBu, après un étage actif et sous
    // 0 dBu, donc « trop faible ».
    const output = page.getByTestId('inspector-port-out');
    await expect(output).toContainText(STATUS_WORDS.low);
    await plateau.expectLevel(output, -29.66, 'dBu');
  });

  test('un réglage change le document et le niveau calculé', async ({ page }) => {
    const plateau = await openPlateau(page);
    const line = await buildVoiceLine(plateau);
    await plateau.selectSource(line.voice);
    await plateau.choose(page.getByTestId('inspector-effort'), 'high');
    await plateau.aim(line.microphone, line.voice);
    await plateau.selectDevice(line.input);

    // Gain de 35 dB : -29,66 + 35 = +5,34 dBu en sortie, à vide ; dans la fenêtre de 0 à +9 dBu.
    await plateau.setNumber(plateau.param('gain'), 35);
    await expect
      .poll(() =>
        plateau.stored(
          (d) => d.installation.devices.find((device) => device.id === line.input)?.params.gain,
        ),
      )
      .toBe(35);
    const output = page.getByTestId('inspector-port-out');
    await plateau.expectLevel(output, 5.34, 'dBu');
    await expect(output).toContainText(STATUS_WORDS.ok);
    await plateau.expectStatus({ device: line.input, port: 'out' }, 'ok');

    // Le 48 V est une case à cocher.
    await plateau.click(plateau.param('phantom'));
    await expect(plateau.param('phantom')).toBeChecked();
    await expect
      .poll(() =>
        plateau.stored(
          (d) => d.installation.devices.find((device) => device.id === line.input)?.params.phantom,
        ),
      )
      .toBe(true);
  });

  test("un réglage à choix (niveau de jeu d'une guitare) est une liste", async ({ page }) => {
    const plateau = await openPlateau(page);
    const guitar = await plateau.poseDevice('electric-guitar-passive', { xM: 6, yM: 3 });
    await plateau.selectDevice(guitar);
    const effort = plateau.param('effort');
    await expect(effort).toHaveAccessibleName(/Niveau de jeu/);
    await expect(effort).toHaveValue('medium');
    await plateau.choose(effort, 'high');
    await expect
      .poll(() => plateau.stored((d) => d.installation.devices[0]?.params.effort))
      .toBe('high');
  });

  test("« Supprimer » retire l'appareil, ses câbles, ses visées et leurs sondes", async ({
    page,
  }) => {
    const plateau = await openPlateau(page);
    const line = await buildVoiceLine(plateau, { aim: true });
    const probe = await plateau.addProbe(line.cable);

    await plateau.selectDevice(line.microphone);
    await plateau.click(page.getByTestId('inspector-delete'));

    await expect(plateau.device(line.microphone)).toBeHidden();
    await expect(plateau.cable(line.cable)).toBeHidden();
    await expect(plateau.probe(probe)).toBeHidden();
    await expect(page.getByTestId(`aim-${line.microphone}`)).toBeHidden();
    await expect(plateau.inspector).toHaveAttribute('data-kind', 'none');
    // La source et l'entrée micro restent.
    await expect(plateau.source(line.voice)).toBeVisible();
    await expect(plateau.device(line.input)).toBeVisible();
    await expect(plateau.port({ device: line.input, port: 'in' })).toHaveAttribute(
      'data-occupied',
      'false',
    );
    await expect
      .poll(() =>
        plateau.stored((d) => ({
          cables: d.installation.cables.length,
          placements: d.installation.placements.length,
          probes: d.probes.length,
        })),
      )
      .toEqual({ cables: 0, placements: 0, probes: 0 });

    // Une seule annulation remet tout en place.
    await plateau.click(plateau.undo);
    await expect(plateau.device(line.microphone)).toBeVisible();
    await expect(plateau.cable(line.cable)).toBeVisible();
    await expect(plateau.probe(probe)).toBeVisible();
    await expect(page.getByTestId(`aim-${line.microphone}`)).toBeVisible();
  });
});

test.describe("inspecteur d'un câble", () => {
  test('un clic sur un câble le sélectionne : nom, longueur, état du signal, sonde', async ({
    page,
  }) => {
    const plateau = await openPlateau(page);
    const line = await buildVoiceLine(plateau);
    await plateau.selectCable(line.cable);

    await expect(plateau.inspector).toHaveAttribute('data-kind', 'cable');
    await expect(page.getByTestId('inspector-title')).toHaveText(/Câble XLR 3 points/);
    await expect(page.getByTestId('inspector-cable-length')).toHaveValue('5');
    await expect(page.getByTestId('inspector-add-probe')).toBeVisible();
    await expect(page.getByTestId('inspector-delete')).toBeVisible();
    // Le câble dit l'état du signal qu'il transporte : ici, aucun.
    await expect(plateau.cable(line.cable)).toHaveAttribute('data-status', 'absent');
    await expect(plateau.inspector).toContainText(STATUS_WORDS.absent);
    // Pas de réglage d'appareil dans l'inspecteur d'un câble.
    await expect(page.locator('[data-testid^="inspector-param-"]')).toHaveCount(0);
  });

  test("l'état du câble suit le signal", async ({ page }) => {
    const plateau = await openPlateau(page);
    const line = await buildVoiceLine(plateau);
    await expect(plateau.cable(line.cable)).toHaveAttribute('data-status', 'absent');
    await plateau.aim(line.microphone, line.voice);
    await expect(plateau.cable(line.cable)).toHaveAttribute('data-status', 'ok');
    await plateau.selectCable(line.cable);
    await expect(plateau.inspector).toContainText(STATUS_WORDS.ok);
  });

  test('la longueur se change dans l’inspecteur', async ({ page }) => {
    const plateau = await openPlateau(page);
    const line = await buildVoiceLine(plateau);
    await plateau.selectCable(line.cable);
    // Les longueurs proposées sont celles du câble XLR (contrat, partie 7.2).
    const options = page.getByTestId('inspector-cable-length').locator('option');
    expect(await options.evaluateAll((list) => list.map((o) => o.getAttribute('value')))).toEqual([
      '1',
      '2.5',
      '5',
      '10',
      '15',
      '20',
      '30',
    ]);

    await plateau.choose(page.getByTestId('inspector-cable-length'), '15');
    await expect(plateau.cable(line.cable)).toHaveAttribute('data-length', '15');
    await expect.poll(() => plateau.stored((d) => d.installation.cables[0]?.lengthM)).toBe(15);
    // La longueur ne change aucun niveau (PRD, section 4) : le câble garde son état.
    await expect(plateau.cable(line.cable)).toHaveAttribute('data-status', 'absent');
  });

  test('« Supprimer » retire le câble et libère ses ports', async ({ page }) => {
    const plateau = await openPlateau(page);
    const line = await buildVoiceLine(plateau);
    await plateau.selectCable(line.cable);
    await plateau.click(page.getByTestId('inspector-delete'));
    await expect(plateau.cable(line.cable)).toBeHidden();
    await expect(plateau.inspector).toHaveAttribute('data-kind', 'none');
    for (const ref of [
      { device: line.microphone, port: 'out' },
      { device: line.input, port: 'in' },
    ]) {
      await expect(plateau.port(ref)).toHaveAttribute('data-occupied', 'false');
    }
    await expect(plateau.device(line.microphone)).toBeVisible();
  });
});

test.describe("inspecteur d'une source", () => {
  test('un clic sur une source la sélectionne : nom et niveau de jeu', async ({ page }) => {
    const plateau = await openPlateau(page);
    const voice = await plateau.poseSource('sung-voice', { xM: 5, yM: 1 });
    await plateau.selectSource(voice);

    await expect(plateau.inspector).toHaveAttribute('data-kind', 'source');
    await expect(page.getByTestId('inspector-title')).toHaveText(/Voix chantée/);
    const effort = page.getByTestId('inspector-effort');
    await expect(effort).toBeVisible();
    // Trois niveaux de jeu (D-021) : faible, moyen, fort.
    expect(
      await effort
        .locator('option')
        .evaluateAll((list) => list.map((o) => o.getAttribute('value'))),
    ).toEqual(['low', 'medium', 'high']);
    await expect(effort).toHaveValue(
      (await plateau.source(voice).getAttribute('data-effort')) ?? '',
    );
    await expect(page.getByTestId('inspector-delete')).toBeVisible();
  });

  test('le niveau de jeu se change : la source et le document suivent', async ({ page }) => {
    const plateau = await openPlateau(page);
    const voice = await plateau.poseSource('sung-voice', { xM: 5, yM: 1 });
    await plateau.selectSource(voice);
    for (const effort of ['high', 'low', 'medium']) {
      await plateau.choose(page.getByTestId('inspector-effort'), effort);
      await expect(plateau.source(voice)).toHaveAttribute('data-effort', effort);
      await expect
        .poll(() => plateau.stored((d) => d.installation.acousticSources[0]?.effort))
        .toBe(effort);
    }
  });

  test('le niveau de jeu change le niveau capté : 7 dB entre « moyen » et « fort »', async ({
    page,
  }) => {
    const plateau = await openPlateau(page);
    const line = await buildVoiceLine(plateau, { aim: true });
    // Voix chantée : 77 dB SPL au niveau moyen, 84 dB SPL au niveau fort (lot L1), soit 7 dB
    // d'écart. Crête au niveau fort, à 0,10 m : -29,66 dBu (plateau-visee.spec.ts) ; au niveau
    // moyen : -36,66 dBu. Aucune de ces valeurs n'est le niveau moyen de l'autre réglage
    // (-43,66 et -50,66 dBu) : le test ne peut pas confondre crête et niveau moyen.
    await plateau.selectSource(line.voice);
    await plateau.choose(page.getByTestId('inspector-effort'), 'high');
    await plateau.selectDevice(line.microphone);
    await plateau.expectLevel(page.getByTestId('inspector-port-out'), -29.66, 'dBu');

    await plateau.selectSource(line.voice);
    await plateau.choose(page.getByTestId('inspector-effort'), 'medium');
    await plateau.selectDevice(line.microphone);
    await plateau.expectLevel(page.getByTestId('inspector-port-out'), -36.66, 'dBu');
  });

  test('« Supprimer » retire la source', async ({ page }) => {
    const plateau = await openPlateau(page);
    const voice = await plateau.poseSource('sung-voice', { xM: 5, yM: 1 });
    await plateau.selectSource(voice);
    await plateau.click(page.getByTestId('inspector-delete'));
    await expect(plateau.source(voice)).toBeHidden();
    await expect(plateau.inspector).toHaveAttribute('data-kind', 'none');
    await expect.poll(() => plateau.stored((d) => d.installation.acousticSources)).toEqual([]);
  });
});
