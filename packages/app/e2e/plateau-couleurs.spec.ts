// Fonds des boutons et contraste des câbles (contrat du lot L2, partie 9.3, points 25 et 26).
//
// Point 25 : « L'action principale d'un dialogue ("Poser le câble", "Mettre à jour maintenant") et
// l'état armé de "Nouveau plateau" se distinguent d'un bouton ordinaire par leur fond, en plus de
// leur texte. » Le fond de « Mettre à jour maintenant » est vérifié dans mise-a-jour.spec.ts, qui
// sait faire paraître le bandeau.
//
// Point 26 : « Le trait d'un câble a un contraste d'au moins 3 pour 1 avec le fond de chaque zone
// du plan, pour chaque état et dans les deux thèmes. »
//
// Lectures retenues, signalées au chef de projet :
// - le fond d'un bouton est sa propriété « background-color » calculée, lue sans survol ;
// - le trait d'un câble est le dernier tracé visible de son dessin, celui qui est peint au-dessus
//   des autres : un liseré ou une zone de clic transparente, dessous ou invisibles, ne comptent
//   pas ;
// - le fond d'une zone est la couleur réellement affichée à côté du câble, lue sur une capture
//   (la couleur la plus fréquente d'un petit rectangle de la zone, sans appareil) ;
// - les états sont ceux qu'un câble peut prendre au lot L2 : absent, trop faible, correct,
//   saturation.
import { expect, test } from '@playwright/test';
import type { Locator, Page } from '@playwright/test';
import {
  backgroundOf,
  chooseTheme,
  contrastRatio,
  describeColor,
  dominantColor,
  NON_TEXT_MINIMUM,
  over,
  resolveColors,
  sameColor,
  THEMES,
} from './support/colors';
import type { Rgb } from './support/colors';
import {
  buildAmplifiedLine,
  LINE_STATUSES,
  openPlateau,
  STATUS_WORDS,
  walkLineStatuses,
} from './support/plateau';
import type { AmplifiedLinePositions, Plateau, PlanPoint } from './support/plateau';

// Plusieurs états à faire défiler dans chaque zone : ces parcours sont plus longs.
test.describe.configure({ timeout: 60_000 });

// Le pointeur quitte les boutons : un fond de survol ne doit pas fausser la lecture.
async function pointerAway(page: Page): Promise<void> {
  await page.mouse.move(0, 0);
}

test.describe('fond des boutons (contrat, partie 9.3, point 25)', () => {
  for (const theme of THEMES) {
    test(`thème ${theme.label} : « Poser le câble » n’a pas le fond de « Annuler »`, async ({
      page,
    }) => {
      const plateau = await openPlateau(page);
      await chooseTheme(page, theme.id);
      const microphone = await plateau.poseDevice('mic-dynamic-vocal', { xM: 4, yM: 3 });
      const input = await plateau.poseDevice('input-mic', { xM: 9, yM: 3 });
      await plateau.link({ device: microphone, port: 'out' }, { device: input, port: 'in' });
      await expect(plateau.chooser).toBeVisible();
      await pointerAway(page);

      const confirm = page.getByTestId('cable-confirm');
      const cancel = page.getByTestId('cable-cancel');
      await expect
        .poll(async () =>
          sameColor(await backgroundOf(page, confirm), await backgroundOf(page, cancel)),
        )
        .toBe(false);
      // Le fond de l'action principale est une couleur, pas une absence de fond.
      expect((await backgroundOf(page, confirm)).a).toBeGreaterThan(0.5);
      // Et son texte la nomme toujours.
      await expect(confirm).toHaveAccessibleName(/Poser le câble/);
    });

    test(`thème ${theme.label} : « Nouveau plateau » armé n’a pas son fond ordinaire`, async ({
      page,
    }) => {
      const plateau = await openPlateau(page);
      await chooseTheme(page, theme.id);
      await plateau.poseDevice('input-mic', { xM: 8, yM: 6 });
      const button = page.getByTestId('new-document');
      // Fond ordinaire, lu avec le focus sur le bouton et sans survol : armer au clavier ne
      // changera ni l'un ni l'autre.
      await button.focus();
      await pointerAway(page);
      await expect(button).not.toContainText(/confirmer/i);
      const idle = await backgroundOf(page, button);

      await page.keyboard.press('Enter');
      await expect(button).toContainText(/confirmer/i);
      await expect.poll(async () => sameColor(await backgroundOf(page, button), idle)).toBe(false);
      expect((await backgroundOf(page, button)).a).toBeGreaterThan(0.5);

      // Désarmé par Échap : le fond ordinaire revient.
      await page.keyboard.press('Escape');
      await expect(button).not.toContainText(/confirmer/i);
      await expect.poll(async () => sameColor(await backgroundOf(page, button), idle)).toBe(true);
    });
  }
});

// --- Contraste des câbles -----------------------------------------------------------------------

interface ZoneCase {
  zone: 'stage' | 'audience' | 'control';
  label: string;
  // Le câble de ligne, entre l'entrée micro et l'ampli, est tout entier dans la zone.
  at: AmplifiedLinePositions;
  // Point de la zone sans appareil ni câble, où le fond est lu.
  background: PlanPoint;
}

// Zones du plan « Petite salle » (contrat, partie 7.3) : scène de (3 ; 0) à (13 ; 4), salle de
// (0 ; 4) à (16 ; 12), régie de (6,5 ; 10) à (9,5 ; 12).
const ZONE_CASES: ZoneCase[] = [
  {
    zone: 'stage',
    label: 'scène',
    at: {
      voice: { xM: 4, yM: 0.75 },
      microphone: { xM: 4, yM: 2.5 },
      input: { xM: 7, yM: 2.5 },
      amp: { xM: 11, yM: 2.5 },
    },
    background: { xM: 9, yM: 0.75 },
  },
  {
    zone: 'audience',
    label: 'salle',
    at: {
      voice: { xM: 2, yM: 5.5 },
      microphone: { xM: 2, yM: 7 },
      input: { xM: 6, yM: 7 },
      amp: { xM: 11, yM: 7 },
    },
    background: { xM: 13.5, yM: 5.25 },
  },
  {
    zone: 'control',
    label: 'régie',
    at: {
      voice: { xM: 3, yM: 9.5 },
      microphone: { xM: 3, yM: 11 },
      input: { xM: 7, yM: 10.75 },
      amp: { xM: 9, yM: 10.75 },
    },
    background: { xM: 8, yM: 11.75 },
  },
];

// Fond affiché d'une zone : couleur la plus fréquente d'un rectangle de 24 × 8 pixels centré sur
// le point donné.
async function zoneBackground(plateau: Plateau, point: PlanPoint): Promise<Rgb> {
  const center = await plateau.screenPoint(point);
  const { color, share } = await dominantColor(plateau.page, {
    x: Math.round(center.x) - 12,
    y: Math.round(center.y) - 4,
    width: 24,
    height: 8,
  });
  // Le rectangle est bien du fond : une couleur y domine (le quadrillage, s'il y passe, reste
  // minoritaire).
  expect(share, 'le rectangle de lecture du fond est couvert par autre chose').toBeGreaterThan(0.6);
  return color;
}

// Couleur du trait d'un câble : le dernier tracé visible de son dessin, posé sur le fond donné.
async function cableInk(page: Page, cable: Locator, background: Rgb): Promise<Rgb> {
  const strokes = await cable.evaluate((element) => {
    const shapes =
      element instanceof SVGGeometryElement
        ? [element]
        : [...element.querySelectorAll('path, line, polyline')];
    return shapes.map((shape) => {
      const style = getComputedStyle(shape);
      // Opacité du tracé et de tout ce qui le contient, jusqu'au plan.
      let opacity = Number(style.strokeOpacity);
      for (let node: Element | null = shape; node !== null; node = node.parentElement) {
        opacity *= Number(getComputedStyle(node).opacity);
        if (node instanceof SVGSVGElement) {
          break;
        }
      }
      return {
        stroke: style.stroke,
        width: Number.parseFloat(style.strokeWidth),
        shown: style.visibility !== 'hidden' && style.display !== 'none',
        opacity,
      };
    });
  });
  const candidates = strokes.filter(
    (stroke) => stroke.shown && stroke.stroke !== 'none' && stroke.width > 0,
  );
  const colors = await resolveColors(
    page,
    candidates.map((stroke) => stroke.stroke),
  );
  const visible = colors
    .map((color, index) => ({ ...color, a: color.a * (candidates[index]?.opacity ?? 0) }))
    .filter((color) => color.a > 0.05);
  const top = visible.at(-1);
  if (top === undefined) {
    throw new Error('le câble n’a aucun tracé visible');
  }
  return over(top, background);
}

test.describe('contraste des câbles (contrat, partie 9.3, point 26)', () => {
  // Témoin de la méthode : fond lu sur une capture, couleur du trait lue dans les styles.
  // Gris 119 sur blanc : 4,48 (calcul à la main dans accessibilite.spec.ts).
  test('la lecture des couleurs retrouve un contraste connu', async ({ page }) => {
    await openPlateau(page);
    await page.evaluate(() => {
      const swatch = document.createElement('div');
      swatch.id = 'contrast-witness';
      swatch.style.cssText =
        'position:fixed;left:0;top:0;width:60px;height:40px;background:#ffffff;z-index:99999';
      document.body.append(swatch);
    });
    const { color, share } = await dominantColor(page, { x: 10, y: 10, width: 24, height: 8 });
    expect(color).toEqual({ r: 255, g: 255, b: 255 });
    expect(share).toBe(1);
    const [gray] = await resolveColors(page, ['rgb(119 119 119)']);
    expect(gray).toEqual({ r: 119, g: 119, b: 119, a: 1 });
    expect(contrastRatio({ r: 119, g: 119, b: 119 }, color)).toBeCloseTo(4.48, 2);
    // À moitié transparent sur blanc : (119 + 255) / 2 = 187.
    const [half] = await resolveColors(page, ['rgba(119, 119, 119, 0.5)']);
    expect(over({ r: 119, g: 119, b: 119, a: half?.a ?? 0 }, color).r).toBeCloseTo(187, 0);
  });

  for (const theme of THEMES) {
    for (const zoneCase of ZONE_CASES) {
      test(`thème ${theme.label}, ${zoneCase.label} : le trait du câble contraste d’au moins 3:1 dans ses quatre états`, async ({
        page,
      }) => {
        const plateau = await openPlateau(page);
        await chooseTheme(page, theme.id);
        const line = await buildAmplifiedLine(plateau, zoneCase.at);
        const cable = plateau.cable(line.lineCable);
        await page.keyboard.press('Escape');
        await pointerAway(page);
        const background = await zoneBackground(plateau, zoneCase.background);

        const measured: string[] = [];
        const failures: string[] = [];
        await walkLineStatuses(plateau, line, async (status) => {
          await pointerAway(page);
          const ink = await cableInk(page, cable, background);
          const ratio = contrastRatio(ink, background);
          const report = `${status} : trait ${describeColor(ink)} sur fond ${describeColor(background)}, contraste ${ratio.toFixed(2)}`;
          measured.push(status);
          if (ratio < NON_TEXT_MINIMUM) {
            failures.push(report);
          }
          // L'état reste dit en toutes lettres, quel que soit le contraste.
          await expect(cable).toHaveAccessibleName(STATUS_WORDS[status]);
        });
        expect(measured).toEqual([...LINE_STATUSES]);
        expect(failures, `contraste minimal : ${NON_TEXT_MINIMUM}`).toEqual([]);
      });
    }
  }
});
