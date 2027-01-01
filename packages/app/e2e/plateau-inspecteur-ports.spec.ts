// Inspecteur, ligne d'un port (contrat du lot L2, partie 9.3, point 22).
//
// « inspector-port-<port> porte data-faults et data-warnings, comme le port du plan. Quand le port
// porte un défaut ou un avertissement, la ligne montre la même marque que le plan et le mot
// "défaut" ou "avertissement", à côté de l'état du signal et du niveau. Dans inspector-faults,
// chaque phrase est précédée du libellé du port concerné. »
//
// Ce qui n'est pas vérifiable ici : que la marque de la ligne soit « la même » que celle du plan
// (aucun identifiant de test ne désigne la marque). Le mot, les attributs et l'ordre du texte le
// sont.
import { expect, test } from '@playwright/test';
import type { Locator, Page } from '@playwright/test';
import { buildVoiceLine, openPlateau, STATUS_WORDS } from './support/plateau';
import type { Plateau, PortRef, PortStatus } from './support/plateau';

function line(page: Page, port: string): Locator {
  return page.getByTestId(`inspector-port-${port}`);
}

// La ligne de l'inspecteur porte les mêmes attributs que le port du plan.
async function expectSameAttributes(plateau: Plateau, ref: PortRef): Promise<void> {
  const planPort = plateau.port(ref);
  for (const attribute of ['data-faults', 'data-warnings']) {
    const onPlan = await planPort.getAttribute(attribute);
    expect(onPlan, `${attribute} sur le port du plan`).not.toBeNull();
    await expect(line(plateau.page, ref.port)).toHaveAttribute(attribute, onPlan ?? '');
  }
}

// Position d'un motif dans un texte, ou -1.
function at(text: string, pattern: RegExp): number {
  return text.search(pattern);
}

test.describe('inspecteur, ligne d’un port (contrat, partie 9.3, point 22)', () => {
  test('sans défaut ni avertissement : attributs vides, aucun des deux mots', async ({ page }) => {
    const plateau = await openPlateau(page);
    const input = await plateau.poseDevice('input-mic', { xM: 8, yM: 6 });
    await plateau.selectDevice(input);
    for (const port of ['in', 'out']) {
      await expect(line(page, port)).toHaveAttribute('data-faults', '');
      await expect(line(page, port)).toHaveAttribute('data-warnings', '');
      await expect(line(page, port)).not.toContainText(/défaut|avertissement/i);
      await expect(line(page, port)).toContainText(STATUS_WORDS.absent);
      await expectSameAttributes(plateau, { device: input, port });
    }
  });

  test('port en défaut : attribut, mot « défaut », état du signal, et libellé du port devant la phrase', async ({
    page,
  }) => {
    const plateau = await openPlateau(page);
    // Micro statique (48 V requis) sur une entrée micro dont le 48 V est coupé : défaut
    // « phantom-missing » sur la sortie du micro (PRD, section 4).
    const microphone = await plateau.poseDevice('mic-condenser-small', { xM: 4, yM: 3 });
    const input = await plateau.poseDevice('input-mic', { xM: 9, yM: 3 });
    await plateau.connect({ device: microphone, port: 'out' }, { device: input, port: 'in' });
    const ref: PortRef = { device: microphone, port: 'out' };
    await expect(plateau.port(ref)).toHaveAttribute('data-faults', 'phantom-missing');

    await plateau.selectDevice(microphone);
    const row = line(page, 'out');
    await expect(row).toHaveAttribute('data-faults', 'phantom-missing');
    await expect(row).toHaveAttribute('data-warnings', '');
    await expectSameAttributes(plateau, ref);
    await expect(row).toContainText(/défaut/i);
    await expect(row).not.toContainText(/avertissement/i);
    // À côté de l'état du signal : le mot de l'état porté par le port du plan.
    const status = (await plateau.port(ref).getAttribute('data-status')) as PortStatus;
    await expect(row).toContainText(STATUS_WORDS[status]);
    await expect(row).toContainText('Sortie micro');

    // Dans « inspector-faults » : « Sortie micro », puis la phrase du moteur.
    const faults = await page.getByTestId('inspector-faults').innerText();
    expect(at(faults, /sortie micro/i), faults).toBeGreaterThanOrEqual(0);
    expect(at(faults, /alimentation fantôme absente/i), faults).toBeGreaterThan(
      at(faults, /sortie micro/i),
    );

    // Le 48 V est mis : plus de défaut, plus de mot, plus de phrase.
    await plateau.selectDevice(input);
    await plateau.click(plateau.param('phantom'));
    await expect(plateau.port(ref)).toHaveAttribute('data-faults', '');
    await plateau.selectDevice(microphone);
    await expect(row).toHaveAttribute('data-faults', '');
    await expect(row).not.toContainText(/défaut/i);
    await expect(page.getByTestId('inspector-faults')).not.toContainText(/alimentation fantôme/i);
  });

  test('port en avertissement : attribut, mot « avertissement », état et niveau, et libellé du port devant la phrase', async ({
    page,
  }) => {
    const plateau = await openPlateau(page);
    const voiceLine = await buildVoiceLine(plateau, { aim: true });
    const ref: PortRef = { device: voiceLine.input, port: 'out' };
    await plateau.selectDevice(voiceLine.input);

    // Gain 40 : +3,34 dBu de crête en sortie, dans la fenêtre de 0 à +9 dBu (voix au niveau moyen
    // à 0,10 m : -36,66 dBu à l'entrée micro, calcul dans plateau-accessibilite.spec.ts).
    await plateau.setNumber(plateau.param('gain'), 40);
    await plateau.expectStatus(ref, 'ok');
    const row = line(page, 'out');
    await expect(row).toHaveAttribute('data-warnings', '');
    await expect(row).not.toContainText(/avertissement/i);

    // Gain 50 : +13,34 dBu, au-dessus de +9 dBu et sous les +22 dBu de la sortie : toujours
    // « ok », avec l'avertissement « reduced-headroom ».
    await plateau.setNumber(plateau.param('gain'), 50);
    await expect(plateau.port(ref)).toHaveAttribute('data-warnings', 'reduced-headroom');
    await expect(row).toHaveAttribute('data-warnings', 'reduced-headroom');
    await expect(row).toHaveAttribute('data-faults', '');
    await expectSameAttributes(plateau, ref);
    await expect(row).toContainText(/avertissement/i);
    await expect(row).not.toContainText(/défaut/i);
    // À côté de l'état du signal et du niveau.
    await expect(row).toContainText(STATUS_WORDS.ok);
    // 13,34 dBu, à 0,1 dB près.
    await expect(row).toContainText(/13,[23]\d\s*dBu/);

    // L'autre port de l'appareil ne porte rien : sa ligne ne dit rien.
    await expect(line(page, 'in')).toHaveAttribute('data-warnings', '');
    await expect(line(page, 'in')).not.toContainText(/avertissement|défaut/i);
    await expectSameAttributes(plateau, { device: voiceLine.input, port: 'in' });

    // Dans « inspector-faults » : « Sortie ligne », puis la phrase (« marge réduite », D-028).
    const faults = await page.getByTestId('inspector-faults').innerText();
    expect(at(faults, /sortie ligne/i), faults).toBeGreaterThanOrEqual(0);
    expect(at(faults, /marge|réserve/i), faults).toBeGreaterThan(at(faults, /sortie ligne/i));
    // Le libellé de l'autre port n'y est pas : il n'a rien à signaler.
    expect(at(faults, /entrée micro/i), faults).toBe(-1);
  });
});
