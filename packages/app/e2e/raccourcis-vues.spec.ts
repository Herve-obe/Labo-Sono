// Changement de vue par les touches 1 à 5 (contrat du lot L2, partie 4.4 ; clôt O-8).
//
// « 1 à 5, hors d'un champ de saisie : changer de vue. »
// Les cinq vues suivent l'ordre du PRD (section 9) : Plateau, Console, Racks, Exercices et examen,
// Mémo.
import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import { openPlateau } from './support/plateau';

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
