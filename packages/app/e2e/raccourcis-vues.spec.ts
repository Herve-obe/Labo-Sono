// Changement de vue par les touches 1 à 5 (contrat du lot L2, partie 4.4 ; clôt O-8).
//
// « 1 à 5, hors d'un champ de saisie : changer de vue. »
// Les cinq vues suivent l'ordre du PRD (section 9) : Plateau, Console, Racks, Exercices et examen,
// Mémo.
import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import { buildVoiceLine, openPlateau } from './support/plateau';

const VIEWS = [
  { key: '1', id: 'plateau' },
  { key: '2', id: 'console' },
  { key: '3', id: 'racks' },
  { key: '4', id: 'exercices' },
  { key: '5', id: 'memo' },
] as const;

// Une vue, et elle seule, est affichée et signalée comme active.
async function expectActiveView(page: Page, id: string): Promise<void> {
  const views = page.locator('[data-testid^="view-"]');
  await expect(views).toHaveCount(1);
  await expect(views).toHaveAttribute('data-testid', `view-${id}`);
  const current = page.locator('[data-testid^="nav-"][aria-current="page"]');
  await expect(current).toHaveCount(1);
  await expect(current).toHaveAttribute('data-testid', `nav-${id}`);
}

test.describe('touches 1 à 5', () => {
  for (const view of VIEWS) {
    test(`la touche ${view.key} ouvre la vue « ${view.id} »`, async ({ page }) => {
      await openPlateau(page);
      // Départ d'une autre vue que celle visée, ouverte à la souris.
      const start = view.id === 'memo' ? 'console' : 'memo';
      await page.getByTestId(`nav-${start}`).click();
      await expectActiveView(page, start);
      // Le focus quitte le bouton : la touche est tapée « dans la page ».
      await page.evaluate(() => {
        if (document.activeElement instanceof HTMLElement) {
          document.activeElement.blur();
        }
      });
      await page.keyboard.press(view.key);
      await expectActiveView(page, view.id);
    });
  }

  test("les cinq touches s'enchaînent, dans un sens puis dans l'autre", async ({ page }) => {
    await openPlateau(page);
    for (const key of ['2', '3', '4', '5', '4', '3', '2', '1']) {
      await page.keyboard.press(key);
      const view = VIEWS.find((candidate) => candidate.key === key);
      await expectActiveView(page, view?.id ?? '');
    }
  });

  test('le focus sur un bouton ne bloque pas le raccourci', async ({ page }) => {
    await openPlateau(page);
    await page.getByTestId('nav-console').focus();
    await page.keyboard.press('5');
    await expectActiveView(page, 'memo');
    await page.getByTestId('nav-memo').focus();
    await page.keyboard.press('1');
    await expectActiveView(page, 'plateau');
  });

  test('les autres chiffres ne changent pas de vue', async ({ page }) => {
    await openPlateau(page);
    for (const key of ['0', '6', '7', '8', '9']) {
      await page.keyboard.press(key);
    }
    // Repère : la touche 2, tapée ensuite, prouve que les précédentes avaient été lues sans effet.
    await expectActiveView(page, 'plateau');
    await page.keyboard.press('2');
    await expectActiveView(page, 'console');
  });

  test('le plateau est retrouvé tel quel après un passage par une autre vue', async ({ page }) => {
    const plateau = await openPlateau(page);
    const microphone = await plateau.poseDevice('mic-dynamic-vocal', { xM: 4, yM: 3 });
    const input = await plateau.poseDevice('input-mic', { xM: 9, yM: 3 });
    const cable = await plateau.connect(
      { device: microphone, port: 'out' },
      { device: input, port: 'in' },
    );
    await page.keyboard.press('Escape');

    await page.keyboard.press('3');
    await expectActiveView(page, 'racks');
    await page.keyboard.press('1');
    await expectActiveView(page, 'plateau');

    await expect(plateau.device(microphone)).toBeVisible();
    await expect(plateau.device(input)).toBeVisible();
    await expect(plateau.cable(cable)).toHaveAttribute('data-length', '5');
    // L'historique n'a pas été perdu : le câble s'annule encore.
    await expect(plateau.undo).toBeEnabled();
    await plateau.click(plateau.undo);
    await expect(plateau.cable(cable)).toBeHidden();
  });
});

test.describe('dans un champ de saisie', () => {
  test('un chiffre tapé dans la distance de visée reste dans le champ', async ({ page }) => {
    const plateau = await openPlateau(page);
    const voice = await plateau.poseSource('sung-voice', { xM: 4, yM: 1 });
    const microphone = await plateau.poseDevice('mic-dynamic-vocal', { xM: 4, yM: 3 });
    await plateau.aim(microphone, voice);
    const distance = page.getByTestId('inspector-aim-distance');
    await distance.focus();
    await page.keyboard.press('ControlOrMeta+a');
    await page.keyboard.type('2');
    await expectActiveView(page, 'plateau');
    await expect(distance).toHaveValue('2');
    await distance.blur();
    await expect.poll(() => plateau.stored((d) => d.installation.placements[0]?.distanceM)).toBe(2);
  });

  test('une fois le champ quitté, le raccourci agit de nouveau', async ({ page }) => {
    const plateau = await openPlateau(page);
    const input = await plateau.poseDevice('input-mic', { xM: 8, yM: 6 });
    await plateau.selectDevice(input);
    const gain = plateau.param('gain');
    await gain.focus();
    await page.keyboard.type('4');
    await expectActiveView(page, 'plateau');
    await gain.blur();
    await page.keyboard.press('4');
    await expectActiveView(page, 'exercices');
  });
});

// Contrat, partie 9.3, point 29 : « les touches 1 à 5 de la rangée de chiffres changent de vue
// sans Maj, quelle que soit la disposition du clavier ».
//
// Sur un clavier français (AZERTY), la rangée de chiffres donne sans Maj : & é " ' (. La touche
// physique, elle, est la même : « Digit1 » à « Digit5 ». Playwright ne sait pas changer la
// disposition du clavier : la frappe est envoyée au navigateur par son protocole de commande, avec
// le code de la touche physique et le caractère qu'un clavier français produit.
test.describe('rangée de chiffres, quelle que soit la disposition du clavier', () => {
  const AZERTY = [
    { code: 'Digit1', key: '&', id: 'plateau' },
    { code: 'Digit2', key: 'é', id: 'console' },
    { code: 'Digit3', key: '"', id: 'racks' },
    { code: 'Digit4', key: "'", id: 'exercices' },
    { code: 'Digit5', key: '(', id: 'memo' },
  ] as const;

  // Frappe d'une touche physique, sans Maj, avec le caractère donné.
  async function pressPhysicalKey(page: Page, code: string, key: string): Promise<void> {
    const session = await page.context().newCDPSession(page);
    // Code de touche virtuel de la rangée de chiffres : 49 pour « Digit1 », jusqu'à 53.
    const virtualKeyCode = 48 + Number(code.slice(-1));
    await session.send('Input.dispatchKeyEvent', {
      type: 'keyDown',
      code,
      key,
      text: key,
      windowsVirtualKeyCode: virtualKeyCode,
      nativeVirtualKeyCode: virtualKeyCode,
      modifiers: 0,
    });
    await session.send('Input.dispatchKeyEvent', {
      type: 'keyUp',
      code,
      key,
      windowsVirtualKeyCode: virtualKeyCode,
      nativeVirtualKeyCode: virtualKeyCode,
      modifiers: 0,
    });
    await session.detach();
  }

  for (const view of AZERTY) {
    test(`clavier français : la touche « ${view.code} », qui donne « ${view.key} », ouvre la vue « ${view.id} »`, async ({
      page,
    }) => {
      await openPlateau(page);
      const start = view.id === 'memo' ? 'console' : 'memo';
      await page.getByTestId(`nav-${start}`).click();
      await expectActiveView(page, start);
      await page.evaluate(() => {
        if (document.activeElement instanceof HTMLElement) {
          document.activeElement.blur();
        }
      });
      await pressPhysicalKey(page, view.code, view.key);
      await expectActiveView(page, view.id);
    });
  }

  test('clavier français : les cinq touches s’enchaînent', async ({ page }) => {
    await openPlateau(page);
    for (const index of [1, 2, 3, 4, 3, 2, 1, 0]) {
      const view = AZERTY[index];
      if (view === undefined) {
        throw new Error(`vue absente au rang ${index}`);
      }
      await pressPhysicalKey(page, view.code, view.key);
      await expectActiveView(page, view.id);
    }
  });

  // Témoin de la méthode : la même frappe, avec le caractère d'un clavier américain, fait ce que
  // fait déjà page.keyboard.press('3').
  test('clavier américain, par le même moyen : « Digit3 », qui donne « 3 », ouvre la vue « racks »', async ({
    page,
  }) => {
    await openPlateau(page);
    await pressPhysicalKey(page, 'Digit3', '3');
    await expectActiveView(page, 'racks');
  });

  test('clavier français : dans la distance de visée, la touche reste dans le champ', async ({
    page,
  }) => {
    const plateau = await openPlateau(page);
    const line = await buildVoiceLine(plateau, { aim: true });
    await plateau.selectDevice(line.microphone);
    await page.getByTestId('inspector-aim-distance').focus();
    await pressPhysicalKey(page, 'Digit2', 'é');
    await expectActiveView(page, 'plateau');
    await expect(page.getByTestId('inspector-aim-distance')).toBeVisible();
  });
});
