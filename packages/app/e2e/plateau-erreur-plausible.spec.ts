// Erreur électrique plausible : acceptée, et visible (PRD, section 4, « Règle de branchement » ;
// contrat du lot L2, parties 1, 4.2 et 4.5).
//
// « Elle laisse passer les erreurs électriques plausibles : sortie ligne dans une entrée micro,
// [...] deux sorties en parallèle. L'utilisateur doit pouvoir se tromper pour apprendre. »
// « Un port en défaut ou en avertissement porte une marque ; l'inspecteur donne la phrase du
// moteur. »
import { expect, test } from '@playwright/test';
import { openPlateau } from './support/plateau';
import type { Plateau } from './support/plateau';

// Adaptateur jack TRS vers XLR mâle (contrat, partie 7.2). Sa fiche jack TRS entre dans l'embase
// jack TS d'un instrument (matrice du lot L1) ; sa fiche XLR mâle entre dans l'embase femelle d'une
// entrée micro. L'autre adaptateur, à fiche XLR femelle, n'entre pas dans cette embase.
const ADAPTER = 'jack635-trs-xlr3m';

interface Mistake {
  instrument: string;
  input: string;
  cable: string;
}

// Un instrument relié tout droit à une entrée micro, par l'adaptateur, sans boîte de direct.
async function plugIntoMicInput(plateau: Plateau, def: string): Promise<Mistake> {
  const instrument = await plateau.poseDevice(def, { xM: 6, yM: 3 });
  const input = await plateau.poseDevice('input-mic', { xM: 6, yM: 6 });
  // 3 m en ligne droite : l'adaptateur de 3 m est proposé (longueurs 1,5 ; 3 ; 6 m). La liaison
  // asymétrique reste sous les 6 m du défaut « liaison asymétrique longue ».
  const cable = await plateau.connect(
    { device: instrument, port: 'out' },
    { device: input, port: 'in' },
  );
  return { instrument, input, cable };
}

test.describe('guitare passive sur une entrée micro', () => {
  test("le branchement est accepté : l'adaptateur est proposé, le câble est posé, sans message de refus", async ({
    page,
  }) => {
    const plateau = await openPlateau(page);
    const instrument = await plateau.poseDevice('electric-guitar-passive', { xM: 6, yM: 3 });
    const input = await plateau.poseDevice('input-mic', { xM: 6, yM: 6 });

    await plateau.link({ device: instrument, port: 'out' }, { device: input, port: 'in' });
    await expect(plateau.chooser).toBeVisible();
    // Un seul câble du catalogue relie une embase jack TS à une embase XLR femelle.
    await expect(page.locator('[data-testid^="cable-option-"]')).toHaveCount(1);
    await expect(page.getByTestId(`cable-option-${ADAPTER}`)).toHaveAttribute(
      'data-selected',
      'true',
    );
    await expect(page.getByTestId('cable-length-3')).toHaveAttribute('data-selected', 'true');
    await plateau.click(page.getByTestId('cable-confirm'));

    await expect(plateau.cable('c3')).toHaveAttribute('data-def', ADAPTER);
    await expect(plateau.cable('c3')).toHaveAttribute('data-length', '3');
    await expect(plateau.toast).toBeHidden();
    await expect(plateau.port({ device: input, port: 'in' })).toHaveAttribute(
      'data-occupied',
      'true',
    );
  });

  test('les défauts se lisent sur les ports : « level-mismatch » et « impedance »', async ({
    page,
  }) => {
    const plateau = await openPlateau(page);
    const { instrument, input } = await plugIntoMicInput(plateau, 'electric-guitar-passive');

    // Niveau inadapté : l'entrée micro n'admet que le niveau micro et reçoit un niveau instrument.
    // Impédance : 2 kΩ de charge pour 10 kΩ de source, rapport 0,2, sous le seuil de 1 (D-042).
    // Aucun autre défaut : la liaison asymétrique fait 3 m, sous la limite de 6 m.
    await expect
      .poll(() =>
        plateau.faultsOn([
          { device: instrument, port: 'out' },
          { device: input, port: 'in' },
        ]),
      )
      .toEqual(['impedance', 'level-mismatch']);
    // Le niveau inadapté est porté par l'entrée qui reçoit le signal.
    expect((await plateau.portReading({ device: input, port: 'in' })).faults).toContain(
      'level-mismatch',
    );
    // Le signal passe quand même : c'est une erreur, pas un refus.
    await expect(plateau.port({ device: input, port: 'in' })).not.toHaveAttribute(
      'data-status',
      'absent',
    );
    // La sortie de l'entrée micro, elle, ne porte aucun défaut.
    expect((await plateau.portReading({ device: input, port: 'out' })).faults).toEqual([]);
  });

  test("l'inspecteur de l'entrée micro dit les défauts en phrases", async ({ page }) => {
    const plateau = await openPlateau(page);
    const { input } = await plugIntoMicInput(plateau, 'electric-guitar-passive');
    await plateau.selectDevice(input);

    const faults = page.getByTestId('inspector-faults');
    await expect(faults).toBeVisible();
    // Noms des défauts du PRD (section 6) : « niveau inadapté », « impédance ».
    await expect(faults).toContainText(/niveau inadapté/i);
    await expect(faults).toContainText(/impédance/i);
    // Des phrases, pas des codes.
    await expect(faults).not.toContainText('level-mismatch');
    await expect(faults).not.toContainText('impedance');
  });

  test("l'inspecteur d'un appareil sans défaut n'en annonce aucun", async ({ page }) => {
    const plateau = await openPlateau(page);
    const { input } = await plugIntoMicInput(plateau, 'electric-guitar-passive');
    const other = await plateau.poseDevice('input-mic', { xM: 12, yM: 6 });
    await plateau.selectDevice(other);
    // La zone des défauts est vide ou absente : dans les deux cas, aucune phrase de défaut.
    const faults = page.getByTestId('inspector-faults');
    await expect(faults.filter({ hasText: /niveau inadapté|impédance/i })).toHaveCount(0);
    await plateau.selectDevice(input);
    await expect(page.getByTestId('inspector-faults')).toContainText(/niveau inadapté/i);
  });

  test('retirer le câble fait disparaître les défauts', async ({ page }) => {
    const plateau = await openPlateau(page);
    const { instrument, input, cable } = await plugIntoMicInput(
      plateau,
      'electric-guitar-passive',
    );
    await expect
      .poll(() => plateau.faultsOn([{ device: input, port: 'in' }]))
      .toContain('level-mismatch');

    await plateau.selectCable(cable);
    await plateau.click(page.getByTestId('inspector-delete'));
    await expect(plateau.cable(cable)).toBeHidden();
    await expect
      .poll(() =>
        plateau.faultsOn([
          { device: instrument, port: 'out' },
          { device: input, port: 'in' },
        ]),
      )
      .toEqual([]);
  });
});

test.describe('autres erreurs plausibles du PRD', () => {
  test('sortie ligne dans une entrée micro : acceptée, défaut « level-mismatch » seul', async ({
    page,
  }) => {
    const plateau = await openPlateau(page);
    // Clavier : sortie de niveau ligne, 100 Ω. Sur 2 kΩ, le rapport est de 20 : pas de défaut
    // d'impédance (seuil 1), pas d'avertissement « source chargée » (seuil 5).
    const { instrument, input } = await plugIntoMicInput(plateau, 'keyboard');
    await expect
      .poll(() =>
        plateau.faultsOn([
          { device: instrument, port: 'out' },
          { device: input, port: 'in' },
        ]),
      )
      .toEqual(['level-mismatch']);
    expect((await plateau.portReading({ device: input, port: 'in' })).warnings).toEqual([]);
  });

  test('deux sorties reliées ensemble : acceptées, défaut « outputs-in-parallel » sur les deux', async ({
    page,
  }) => {
    const plateau = await openPlateau(page);
    const guitar = await plateau.poseDevice('electric-guitar-passive', { xM: 6, yM: 3 });
    const keyboard = await plateau.poseDevice('keyboard', { xM: 8, yM: 3 });
    // Deux embases jack TS, à 2 m : le câble jack TS de 3 m est proposé. Le sens des ports ne
    // compte pas (contrat, partie 2.5).
    const cable = await plateau.connect(
      { device: guitar, port: 'out' },
      { device: keyboard, port: 'out' },
    );
    await expect(plateau.cable(cable)).toHaveAttribute('data-def', 'jack635-ts');
    for (const device of [guitar, keyboard]) {
      await expect
        .poll(() => plateau.faultsOn([{ device, port: 'out' }]))
        .toContain('outputs-in-parallel');
    }
    await plateau.selectDevice(keyboard);
    await expect(page.getByTestId('inspector-faults')).toContainText(/sorties en parallèle/i);
  });
});
