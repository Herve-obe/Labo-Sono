// Champ numérique de l'inspecteur (contrat du lot L2, partie 9.3, point 20).
//
// « Une valeur tapée au clavier n'est envoyée qu'à la validation : Entrée ou sortie du champ. Les
// flèches haut et bas et les boutons du champ envoient à chaque pas. Un curseur envoie pendant le
// geste. La clé de fusion est renouvelée à chaque prise de focus et à chaque appui du pointeur sur
// un curseur : deux gestes distincts font deux entrées dans l'historique. Un refus du moteur à la
// validation s'affiche (9.2.11). »
//
// Ce qui part vers le moteur est lu à la source : les requêtes « dispatch » que la page envoie au
// Worker (contrat, partie 2.9 : { id, type: 'dispatch', action, mergeKey? }).
import { expect, test } from '@playwright/test';
import type { Locator, Page } from '@playwright/test';
import { sentToEngineWorker, watchEngineWorker } from './support/engine-worker';
import { buildVoiceLine, openPlateau } from './support/plateau';
import type { Plateau, VoiceLine } from './support/plateau';

interface Dispatched {
  type: string;
  mergeKey: string | null;
  action: Record<string, unknown>;
}

// Actions envoyées au moteur depuis l'ouverture de la page, dans l'ordre.
async function dispatched(page: Page): Promise<Dispatched[]> {
  const sent = await sentToEngineWorker(page);
  return sent
    .filter((message) => message.type === 'dispatch')
    .map((message) => {
      const action = (message.action ?? {}) as Record<string, unknown>;
      return {
        type: String(action.type),
        mergeKey: typeof message.mergeKey === 'string' ? message.mergeKey : null,
        action,
      };
    });
}

// Deux images : le temps, pour l'interface, de réagir à une frappe.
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

// Une voix visée par un micro à 0,10 m (distance proposée, contrat, partie 7.6), le micro
// sélectionné : le champ de la distance est affiché.
async function aimedLine(
  page: Page,
): Promise<{ plateau: Plateau; line: VoiceLine; distance: Locator }> {
  await watchEngineWorker(page);
  const plateau = await openPlateau(page);
  const line = await buildVoiceLine(plateau, { aim: true });
  await plateau.selectDevice(line.microphone);
  const distance = page.getByTestId('inspector-aim-distance');
  await expect(distance).toBeVisible();
  await expect.poll(() => storedDistance(plateau)).toBe(0.1);
  return { plateau, line, distance };
}

function storedDistance(plateau: Plateau): Promise<number | null> {
  return plateau.stored((d) => d.installation.placements[0]?.distanceM ?? null);
}

// Remplace le contenu du champ en tapant « text » touche par touche, sans valider. Après chaque
// touche : aucune action n'est partie et aucun message n'est affiché.
async function typeWithoutSending(
  page: Page,
  plateau: Plateau,
  field: Locator,
  text: string,
): Promise<void> {
  await field.focus();
  await page.keyboard.press('ControlOrMeta+a');
  const before = (await dispatched(page)).length;
  for (const key of text) {
    await page.keyboard.press(key);
    await twoFrames(page);
    expect((await dispatched(page)).length, `après la touche « ${key} »`).toBe(before);
    await expect(plateau.toast, `après la touche « ${key} »`).toBeHidden();
  }
}

test.describe('champ numérique : envoi à la validation (contrat, partie 9.3, point 20)', () => {
  // La saisie de « 0,05 » passe par « 0 », « 0, » et « 0,0 » : zéro mètre est sous la distance
  // minimale de 0,05 m, que le moteur refuse. Envoyée à chaque frappe, la saisie lèverait trois
  // refus avant d'aboutir. Le champ « number » du navigateur de test ne prend pas la virgule : la
  // valeur est tapée avec un point, ce qui donne les mêmes valeurs intermédiaires.
  test('« 0,05 » tapé puis Entrée : une seule action, aucun refus en chemin', async ({ page }) => {
    const { plateau, distance } = await aimedLine(page);
    const before = await dispatched(page);
    await typeWithoutSending(page, plateau, distance, '0.05');
    // Rien n'a changé tant que la valeur n'est pas validée.
    expect(await storedDistance(plateau)).toBe(0.1);

    await page.keyboard.press('Enter');
    await expect.poll(() => storedDistance(plateau)).toBe(0.05);
    await expect(plateau.toast).toBeHidden();
    const after = await dispatched(page);
    expect(after).toHaveLength(before.length + 1);
    expect(after.at(-1)?.action).toMatchObject({ type: 'aim-microphone', distanceM: 0.05 });

    // Une seule entrée d'historique : une annulation revient à 0,10 m.
    await plateau.click(plateau.undo);
    await expect.poll(() => storedDistance(plateau)).toBe(0.1);
  });

  test('la sortie du champ valide aussi : une seule action', async ({ page }) => {
    const { plateau, distance } = await aimedLine(page);
    const before = await dispatched(page);
    await typeWithoutSending(page, plateau, distance, '0.25');
    await page.keyboard.press('Tab');
    await expect.poll(() => storedDistance(plateau)).toBe(0.25);
    expect(await dispatched(page)).toHaveLength(before.length + 1);
    await expect(plateau.toast).toBeHidden();
  });

  test('Entrée puis sortie du champ : la valeur déjà envoyée ne repart pas', async ({ page }) => {
    const { plateau, distance } = await aimedLine(page);
    const before = await dispatched(page);
    await typeWithoutSending(page, plateau, distance, '0.5');
    await page.keyboard.press('Enter');
    await expect.poll(() => storedDistance(plateau)).toBe(0.5);
    await distance.blur();
    await twoFrames(page);
    await plateau.expectSaveState('saved');
    // La valeur est partie une fois, à Entrée, et pas une seconde fois à la sortie du champ : le
    // compte est exact (un compte « au moins 1 » passerait aussi si la valeur repartait).
    expect(
      (await dispatched(page)).slice(before.length).filter((sent) => sent.action.distanceM === 0.5)
        .length,
    ).toBe(1);
    // Une seule entrée d'historique : une annulation revient à 0,10 m.
    await plateau.click(plateau.undo);
    await expect.poll(() => storedDistance(plateau)).toBe(0.1);
  });

  test('un réglage tapé (gain) n’est envoyé qu’à la validation', async ({ page }) => {
    const { plateau, line } = await aimedLine(page);
    await plateau.selectDevice(line.input);
    const gain = plateau.param('gain');
    const before = await dispatched(page);
    await typeWithoutSending(page, plateau, gain, '35');
    expect(
      await plateau.stored(
        (d) => d.installation.devices.find((device) => device.id === line.input)?.params.gain ?? 0,
      ),
    ).toBe(0);
    await page.keyboard.press('Enter');
    await expect
      .poll(() =>
        plateau.stored(
          (d) => d.installation.devices.find((device) => device.id === line.input)?.params.gain,
        ),
      )
      .toBe(35);
    const after = await dispatched(page);
    expect(after).toHaveLength(before.length + 1);
    expect(after.at(-1)?.action).toMatchObject({ type: 'set-param', param: 'gain', value: 35 });
  });

  // Distance maximale de visée : 10 m (contrat, partie 7.4). « 20 » passe par « 2 », qui est
  // valable : envoyé à la frappe, il changerait la visée avant le refus.
  test('un refus du moteur à la validation s’affiche, et seulement à la validation', async ({
    page,
  }) => {
    const { plateau, distance } = await aimedLine(page);
    const before = await dispatched(page);
    await typeWithoutSending(page, plateau, distance, '20');
    await page.keyboard.press('Enter');
    await plateau.expectRefusal('invalid-value');
    expect(await dispatched(page)).toHaveLength(before.length + 1);
    expect(await storedDistance(plateau)).toBe(0.1);
  });
});

test.describe('champ numérique : flèches et curseur (contrat, partie 9.3, point 20)', () => {
  test('les flèches haut et bas envoient à chaque pas, sans Entrée', async ({ page }) => {
    const { plateau, line } = await aimedLine(page);
    await plateau.selectDevice(line.input);
    const gain = plateau.param('gain');
    const readGain = (): Promise<number | null> =>
      plateau.stored(
        (d) =>
          Number(d.installation.devices.find((device) => device.id === line.input)?.params.gain) ||
          0,
      );
    await gain.focus();
    const before = (await dispatched(page)).length;
    const seen: number[] = [];
    for (let step = 1; step <= 3; step += 1) {
      await page.keyboard.press('ArrowUp');
      await expect.poll(async () => (await dispatched(page)).length).toBe(before + step);
      await expect
        .poll(async () => Number(await gain.inputValue()))
        .toBeGreaterThan(seen.at(-1) ?? 0);
      const shown = Number(await gain.inputValue());
      await expect.poll(readGain).toBe(shown);
      seen.push(shown);
    }
    await page.keyboard.press('ArrowDown');
    await expect.poll(async () => (await dispatched(page)).length).toBe(before + 4);
    await expect.poll(readGain).toBe(seen[1]);
  });

  // Atténuateur 1 de l'ampli : curseur de -40 à 0 dB, pas de 1, 0 par défaut (contrat, 7.1).
  async function ampFader(page: Page): Promise<{ plateau: Plateau; fader: Locator }> {
    await watchEngineWorker(page);
    const plateau = await openPlateau(page);
    const amp = await plateau.poseDevice('amp-2ch', { xM: 8, yM: 6 });
    await plateau.selectDevice(amp);
    const fader = plateau.param('attenuation-1');
    await expect(fader).toHaveAttribute('type', 'range');
    return { plateau, fader };
  }

  const attenuation = (plateau: Plateau): Promise<number | null> =>
    plateau.stored((d) => Number(d.installation.devices[0]?.params['attenuation-1'] ?? 0));

  // Point de l'écran à la fraction « ratio » de la largeur du curseur (0 : -40 dB ; 1 : 0 dB).
  async function faderPoint(fader: Locator, ratio: number): Promise<{ x: number; y: number }> {
    const box = await fader.boundingBox();
    if (box === null) {
      throw new Error('le curseur doit être affiché');
    }
    return { x: box.x + box.width * ratio, y: box.y + box.height / 2 };
  }

  test('un curseur envoie pendant le geste, avant le lâcher', async ({ page }) => {
    const { plateau, fader } = await ampFader(page);
    const from = await faderPoint(fader, 0.98);
    const to = await faderPoint(fader, 0.5);
    await page.mouse.move(from.x, from.y);
    await page.mouse.down();
    await page.mouse.move(to.x, to.y, { steps: 8 });
    // Bouton toujours enfoncé : le moteur a déjà reçu une valeur, et le document l'a prise.
    await expect.poll(() => attenuation(plateau)).toBeLessThan(0);
    const during = (await dispatched(page)).filter((sent) => sent.type === 'set-param');
    expect(during.length).toBeGreaterThanOrEqual(1);
    // Un même geste : une même clé de fusion, présente sur chaque envoi.
    expect(during.every((sent) => sent.mergeKey !== null)).toBe(true);
    expect(new Set(during.map((sent) => sent.mergeKey)).size).toBe(1);
    await page.mouse.up();
  });

  test('deux gestes du pointeur sur un curseur font deux entrées dans l’historique', async ({
    page,
  }) => {
    const { plateau, fader } = await ampFader(page);
    // Premier geste : du bout droit (0 dB) vers le milieu.
    const start = await faderPoint(fader, 0.98);
    const middle = await faderPoint(fader, 0.5);
    await page.mouse.move(start.x, start.y);
    await page.mouse.down();
    await page.mouse.move(middle.x, middle.y, { steps: 8 });
    await page.mouse.up();
    await expect.poll(() => attenuation(plateau)).toBeLessThan(0);
    await plateau.expectSaveState('saved');
    const first = await attenuation(plateau);

    // Second geste, sans quitter le curseur : nouvel appui, plus à gauche.
    const left = await faderPoint(fader, 0.2);
    await page.mouse.move(middle.x, middle.y);
    await page.mouse.down();
    await page.mouse.move(left.x, left.y, { steps: 8 });
    await page.mouse.up();
    await expect.poll(() => attenuation(plateau)).toBeLessThan(first ?? 0);

    // Deux clés de fusion, une par geste.
    const keys = (await dispatched(page))
      .filter((sent) => sent.type === 'set-param')
      .map((sent) => sent.mergeKey);
    expect(new Set(keys).size).toBe(2);

    // Deux entrées : la première annulation revient à la valeur du premier geste, la seconde à
    // 0 dB, la troisième retire l'ampli.
    await plateau.click(plateau.undo);
    await expect.poll(() => attenuation(plateau)).toBe(first);
    await plateau.click(plateau.undo);
    await expect.poll(() => attenuation(plateau)).toBe(0);
    await expect(plateau.undo).toBeEnabled();
    await plateau.click(plateau.undo);
    await expect(plateau.undo).toBeDisabled();
  });

  test('deux prises de focus au clavier font deux entrées dans l’historique', async ({ page }) => {
    const { plateau, fader } = await ampFader(page);
    // Premier geste : deux pas vers le bas, -2 dB.
    await fader.focus();
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('ArrowDown');
    await expect.poll(() => attenuation(plateau)).toBe(-2);
    // Le focus quitte le curseur, puis y revient : second geste, deux pas de plus, -4 dB.
    await plateau.param('attenuation-2').focus();
    await fader.focus();
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('ArrowDown');
    await expect.poll(() => attenuation(plateau)).toBe(-4);

    await plateau.click(plateau.undo);
    await expect.poll(() => attenuation(plateau)).toBe(-2);
    await plateau.click(plateau.undo);
    await expect.poll(() => attenuation(plateau)).toBe(0);
  });

  test('un même geste au clavier ne fait qu’une entrée : même clé de fusion à chaque pas', async ({
    page,
  }) => {
    const { plateau, fader } = await ampFader(page);
    await fader.focus();
    for (let step = 0; step < 3; step += 1) {
      await page.keyboard.press('ArrowDown');
    }
    await expect.poll(() => attenuation(plateau)).toBe(-3);
    const sent = (await dispatched(page)).filter((message) => message.type === 'set-param');
    expect(sent).toHaveLength(3);
    expect(sent.every((message) => message.mergeKey !== null)).toBe(true);
    expect(new Set(sent.map((message) => message.mergeKey)).size).toBe(1);
  });
});

// Contrat, partie 9.4, point 33 : « Dans un champ numérique dont la valeur tapée n'est pas validée,
// le raccourci d'annulation abandonne la saisie, comme Échap : le champ reprend la valeur du
// document, et aucune annulation n'est envoyée au moteur. Le raccourci de rétablissement ne fait
// alors rien. Sans saisie en cours, les deux raccourcis agissent comme ailleurs. »
//
// Ce qui part vers le moteur est lu à la source : les requêtes « undo » et « redo » que la page
// envoie au Worker (contrat, partie 2.9).
test.describe('annuler pendant une saisie (contrat, partie 9.4, point 33)', () => {
  const UNDO_SHORTCUTS = ['Control+z', 'Meta+z'];
  const REDO_SHORTCUTS = ['Control+Shift+z', 'Control+y', 'Meta+Shift+z'];

  interface CabledInput {
    plateau: Plateau;
    input: string;
    cable: string;
    gain: Locator;
  }

  // Une entrée micro au gain de 20 dB, puis un câble posé : la dernière entrée de l'historique
  // est le câble. L'entrée micro est sélectionnée, son champ de gain affiche 20.
  async function cabledInput(page: Page): Promise<CabledInput> {
    await watchEngineWorker(page);
    const plateau = await openPlateau(page);
    const microphone = await plateau.poseDevice('mic-dynamic-vocal', { xM: 4, yM: 3 });
    const input = await plateau.poseDevice('input-mic', { xM: 9, yM: 3 });
    await plateau.selectDevice(input);
    await plateau.setNumber(plateau.param('gain'), 20);
    await expect.poll(() => storedGain(plateau, input)).toBe(20);
    const cable = await plateau.connect(
      { device: microphone, port: 'out' },
      { device: input, port: 'in' },
    );
    await plateau.selectDevice(input);
    const gain = plateau.param('gain');
    await expect(gain).toHaveValue('20');
    await plateau.expectSaveState('saved');
    return { plateau, input, cable, gain };
  }

  function storedGain(plateau: Plateau, input: string): Promise<unknown> {
    return plateau.stored(
      (d) => d.installation.devices.find((device) => device.id === input)?.params.gain ?? null,
    );
  }

  // Requêtes d'un type donné envoyées au moteur depuis l'ouverture de la page.
  async function requests(page: Page, type: 'undo' | 'redo'): Promise<number> {
    return (await sentToEngineWorker(page)).filter((message) => message.type === type).length;
  }

  for (const shortcut of UNDO_SHORTCUTS) {
    test(`« 35 » tapé sans valider, puis ${shortcut} : la saisie est abandonnée, rien n’est annulé`, async ({
      page,
    }) => {
      const { plateau, input, cable, gain } = await cabledInput(page);
      const undoBefore = await requests(page, 'undo');
      const sentBefore = (await dispatched(page)).length;
      await typeWithoutSending(page, plateau, gain, '35');
      await expect(gain).toHaveValue('35');

      await page.keyboard.press(shortcut);
      // Le champ reprend la valeur du document : 20.
      await expect(gain).toHaveValue('20');
      await twoFrames(page);
      // Aucune annulation n'est partie, aucune action non plus : le câble est toujours là.
      expect(await requests(page, 'undo'), 'requêtes « undo » envoyées').toBe(undoBefore);
      expect((await dispatched(page)).length).toBe(sentBefore);
      expect(await plateau.objectIds('cable')).toEqual([cable]);
      await expect(plateau.cable(cable)).toBeVisible();
      await expect(plateau.undo).toBeEnabled();
      await expect(plateau.redo).toBeDisabled();
      expect(await storedGain(plateau, input)).toBe(20);

      // La saisie est abandonnée pour de bon : la sortie du champ n'envoie rien.
      await gain.blur();
      await twoFrames(page);
      await plateau.expectSaveState('saved');
      expect((await dispatched(page)).length).toBe(sentBefore);
      expect(await requests(page, 'undo')).toBe(undoBefore);
      expect(await storedGain(plateau, input)).toBe(20);
      await expect(gain).toHaveValue('20');
      expect(await plateau.objectIds('cable')).toEqual([cable]);
    });
  }

  test('un second appui, la saisie abandonnée, annule comme ailleurs : une seule requête, le câble est retiré', async ({
    page,
  }) => {
    const { plateau, input, cable, gain } = await cabledInput(page);
    const undoBefore = await requests(page, 'undo');
    await typeWithoutSending(page, plateau, gain, '35');
    await page.keyboard.press('Control+z');
    await expect(gain).toHaveValue('20');
    await twoFrames(page);
    expect(await plateau.objectIds('cable')).toEqual([cable]);

    // Plus de saisie en cours : le même raccourci annule la dernière action, le câble.
    await page.keyboard.press('Control+z');
    await expect.poll(() => plateau.objectIds('cable')).toEqual([]);
    await expect(plateau.redo).toBeEnabled();
    await twoFrames(page);
    expect(await requests(page, 'undo'), 'requêtes « undo » envoyées').toBe(undoBefore + 1);
    // Le gain, réglé avant le câble, n'a pas bougé.
    expect(await storedGain(plateau, input)).toBe(20);
    await expect(gain).toHaveValue('20');
  });

  test('sans saisie en cours, le focus dans le champ, le raccourci annule comme ailleurs', async ({
    page,
  }) => {
    const { plateau, cable, gain } = await cabledInput(page);
    const undoBefore = await requests(page, 'undo');
    await gain.focus();
    await page.keyboard.press('Control+z');
    await expect.poll(() => plateau.objectIds('cable')).toEqual([]);
    expect(await requests(page, 'undo')).toBe(undoBefore + 1);
    // Et le rétablissement aussi.
    await page.keyboard.press('Control+y');
    await expect.poll(() => plateau.objectIds('cable')).toEqual([cable]);
    expect(await requests(page, 'redo')).toBe(1);
  });

  test('une saisie validée n’est plus une saisie en cours : le raccourci annule la valeur envoyée', async ({
    page,
  }) => {
    const { plateau, input, cable, gain } = await cabledInput(page);
    const undoBefore = await requests(page, 'undo');
    await typeWithoutSending(page, plateau, gain, '35');
    await page.keyboard.press('Enter');
    await expect.poll(() => storedGain(plateau, input)).toBe(35);

    await page.keyboard.press('Control+z');
    await expect.poll(() => storedGain(plateau, input)).toBe(20);
    await expect(gain).toHaveValue('20');
    expect(await requests(page, 'undo')).toBe(undoBefore + 1);
    expect(await plateau.objectIds('cable')).toEqual([cable]);
  });

  for (const shortcut of REDO_SHORTCUTS) {
    test(`pendant une saisie, ${shortcut} ne fait rien : la saisie reste, rien n’est rétabli`, async ({
      page,
    }) => {
      const { plateau, input, cable, gain } = await cabledInput(page);
      // Le câble est annulé : il y a quelque chose à rétablir.
      await plateau.click(plateau.undo);
      await expect.poll(() => plateau.objectIds('cable')).toEqual([]);
      await expect(plateau.redo).toBeEnabled();
      await expect(gain).toHaveValue('20');
      const sentBefore = (await dispatched(page)).length;
      await typeWithoutSending(page, plateau, gain, '35');

      await page.keyboard.press(shortcut);
      await twoFrames(page);
      // Rien n'est parti, rien n'est rétabli, et la saisie est restée.
      expect(await requests(page, 'redo'), 'requêtes « redo » envoyées').toBe(0);
      expect((await dispatched(page)).length).toBe(sentBefore);
      expect(await plateau.objectIds('cable')).toEqual([]);
      await expect(plateau.cable(cable)).toBeHidden();
      await expect(gain).toHaveValue('35');
      await expect(plateau.redo).toBeEnabled();
      expect(await storedGain(plateau, input)).toBe(20);

      // La saisie est toujours en cours : Entrée l'envoie.
      await page.keyboard.press('Enter');
      await expect.poll(() => storedGain(plateau, input)).toBe(35);
      const after = await dispatched(page);
      expect(after).toHaveLength(sentBefore + 1);
      expect(after.at(-1)?.action).toMatchObject({ type: 'set-param', param: 'gain', value: 35 });
      expect(await plateau.objectIds('cable')).toEqual([]);
    });
  }
});
