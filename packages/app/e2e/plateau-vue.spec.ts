// Zoom et déplacement de la vue du plan (contrat du lot L2, parties 4.2, 4.3 et 4.6).
//
// « zoom-in, zoom-out, zoom-fit : zoom et cadrage » ; « plan : attributs data-plan et data-zoom ».
// « Zoomer et se déplacer : molette ou pincement du trackpad ; barre d'espace enfoncée et glisser,
// ou glisser le fond. »
// « L'état de présentation (zoom, sélection) n'est ni sauvegardé dans le document, ni exporté. »
//
// Lectures retenues, signalées au chef de projet :
// - l'élément « plan » est le cadre de la vue : son rectangle à l'écran ne change pas avec le zoom,
//   c'est son contenu qui grandit ;
// - « data-zoom » est un nombre proportionnel à l'échelle du dessin (pixels par mètre) ;
// - molette vers le haut : on agrandit ; le pincement du trackpad arrive au navigateur comme une
//   molette avec la touche Ctrl.
import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import { GRID_M, openPlateau, PLAN } from './support/plateau';
import type { Plateau, ScreenPoint } from './support/plateau';

interface View {
  // Attribut « data-zoom », tel qu'il est écrit, puis lu comme un nombre.
  zoomText: string;
  zoom: number;
  pxPerM: number;
  originX: number;
  originY: number;
}

async function readView(plateau: Plateau): Promise<View> {
  const zoomText = (await plateau.plan.getAttribute('data-zoom')) ?? '';
  const { originX, originY, pxPerM } = await plateau.scale();
  return { zoomText, zoom: Number(zoomText), pxPerM, originX, originY };
}

async function frameOf(plateau: Plateau): Promise<{
  x: number;
  y: number;
  width: number;
  height: number;
}> {
  const frame = await plateau.plan.boundingBox();
  if (frame === null) {
    throw new Error("le plan n'a pas de rectangle à l'écran");
  }
  return frame;
}

// Le plan entier (16 m × 12 m) tient dans le cadre de la vue.
async function expectWholePlanVisible(plateau: Plateau): Promise<void> {
  await expect
    .poll(async () => {
      const frame = await frameOf(plateau);
      const topLeft = await plateau.screenPoint({ xM: 0, yM: 0 });
      const bottomRight = await plateau.screenPoint({ xM: PLAN.widthM, yM: PLAN.depthM });
      return (
        topLeft.x >= frame.x - 1 &&
        topLeft.y >= frame.y - 1 &&
        bottomRight.x <= frame.x + frame.width + 1 &&
        bottomRight.y <= frame.y + frame.height + 1
      );
    })
    .toBe(true);
}

// Attend que le zoom affiché ait quitté une valeur, puis rend la vue.
async function viewAfterZoom(plateau: Plateau, before: View): Promise<View> {
  await expect(plateau.plan).not.toHaveAttribute('data-zoom', before.zoomText);
  await expect.poll(async () => (await plateau.scale()).pxPerM).not.toBeCloseTo(before.pxPerM, 3);
  return readView(plateau);
}

async function zoomInTimes(plateau: Plateau, times: number): Promise<View> {
  let view = await readView(plateau);
  for (let count = 0; count < times; count += 1) {
    await plateau.page.getByTestId('zoom-in').click();
    view = await viewAfterZoom(plateau, view);
  }
  return view;
}

// Centre du cadre de la vue : sur un plateau vide, c'est du fond.
async function frameCenter(plateau: Plateau): Promise<ScreenPoint> {
  const frame = await frameOf(plateau);
  return { x: frame.x + frame.width / 2, y: frame.y + frame.height / 2 };
}

// Le dessin s'est déplacé du nombre de pixels voulu, à 4 pixels près (seuil de départ d'un glisser).
async function expectPanned(plateau: Plateau, before: View, dx: number, dy: number): Promise<void> {
  await expect
    .poll(
      async () => {
        const { originX, originY } = await plateau.scale();
        return (
          Math.abs(originX - before.originX - dx) <= 4 &&
          Math.abs(originY - before.originY - dy) <= 4
        );
      },
      { message: `déplacement attendu du dessin : ${dx} px en x, ${dy} px en y` },
    )
    .toBe(true);
}

async function blurActive(page: Page): Promise<void> {
  await page.evaluate(() => {
    if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
  });
}

test.describe('zoom par la barre d’outils', () => {
  test('« zoom-in » agrandit le dessin, et data-zoom suit la même proportion', async ({ page }) => {
    const plateau = await openPlateau(page);
    const frame = await frameOf(plateau);
    const before = await readView(plateau);
    await page.getByTestId('zoom-in').click();
    const after = await viewAfterZoom(plateau, before);

    expect(after.zoom).toBeGreaterThan(before.zoom);
    expect(after.pxPerM).toBeGreaterThan(before.pxPerM);
    // Même rapport des deux côtés, à 2 % près (arrondi de l'attribut).
    const ratio = after.pxPerM / before.pxPerM;
    expect(Math.abs(after.zoom / before.zoom - ratio)).toBeLessThan(0.02 * ratio);
    // Le cadre de la vue, lui, n'a pas bougé.
    const frameAfter = await frameOf(plateau);
    expect(Math.abs(frameAfter.width - frame.width)).toBeLessThanOrEqual(1);
    expect(Math.abs(frameAfter.height - frame.height)).toBeLessThanOrEqual(1);
  });

  test('« zoom-out » réduit le dessin', async ({ page }) => {
    const plateau = await openPlateau(page);
    const before = await readView(plateau);
    await page.getByTestId('zoom-out').click();
    const after = await viewAfterZoom(plateau, before);
    expect(after.zoom).toBeLessThan(before.zoom);
    expect(after.pxPerM).toBeLessThan(before.pxPerM);
  });

  test('un zoom avant puis un zoom arrière rendent la taille de départ', async ({ page }) => {
    const plateau = await openPlateau(page);
    const before = await readView(plateau);
    await page.getByTestId('zoom-in').click();
    const zoomed = await viewAfterZoom(plateau, before);
    await page.getByTestId('zoom-out').click();
    const back = await viewAfterZoom(plateau, zoomed);
    // À 1 % près.
    expect(Math.abs(back.pxPerM - before.pxPerM)).toBeLessThan(0.01 * before.pxPerM);
  });

  test('« zoom-fit » recadre le plan entier, après un zoom et un déplacement', async ({ page }) => {
    const plateau = await openPlateau(page);
    const opening = await readView(plateau);
    await expectWholePlanVisible(plateau);

    const zoomed = await zoomInTimes(plateau, 3);
    const from = await frameCenter(plateau);
    await plateau.drag(from, { x: from.x - 60, y: from.y - 40 });

    await page.getByTestId('zoom-fit').click();
    await viewAfterZoom(plateau, zoomed);
    await expectWholePlanVisible(plateau);
    // Le cadrage est celui de l'ouverture, à 1 % près.
    const fitted = await readView(plateau);
    expect(Math.abs(fitted.pxPerM - opening.pxPerM)).toBeLessThan(0.01 * opening.pxPerM);
    expect(Math.abs(fitted.originX - opening.originX)).toBeLessThanOrEqual(2);
    expect(Math.abs(fitted.originY - opening.originY)).toBeLessThanOrEqual(2);
  });

  test('le zoom ne fait pas défiler la page', async ({ page }) => {
    const plateau = await openPlateau(page);
    await zoomInTimes(plateau, 3);
    const viewport = page.viewportSize();
    const overflow = await page.evaluate(() => ({
      width: document.documentElement.scrollWidth,
      height: document.documentElement.scrollHeight,
    }));
    expect(overflow.width).toBeLessThanOrEqual(viewport?.width ?? 0);
    expect(overflow.height).toBeLessThanOrEqual(viewport?.height ?? 0);
    // La palette et l'inspecteur restent visibles, le plan ne les recouvre pas.
    await expect(page.getByTestId('palette')).toBeVisible();
    await expect(page.getByTestId('inspector')).toBeVisible();
    await expect(page.getByTestId('palette-item-input-mic')).toBeVisible();
  });
});

test.describe('zoom à la molette', () => {
  test('molette vers le haut sur le plan : le dessin grandit ; vers le bas : il rétrécit', async ({
    page,
  }) => {
    const plateau = await openPlateau(page);
    const before = await readView(plateau);
    const center = await frameCenter(plateau);
    await page.mouse.move(center.x, center.y);
    await page.mouse.wheel(0, -120);
    const zoomed = await viewAfterZoom(plateau, before);
    expect(zoomed.pxPerM).toBeGreaterThan(before.pxPerM);

    await page.mouse.wheel(0, 120);
    const back = await viewAfterZoom(plateau, zoomed);
    expect(back.pxPerM).toBeLessThan(zoomed.pxPerM);
  });

  test('pincement du trackpad (molette avec Ctrl) : le dessin grandit, la page ne change pas d’échelle', async ({
    page,
  }) => {
    const plateau = await openPlateau(page);
    const before = await readView(plateau);
    const paletteWidth = (await page.getByTestId('palette').boundingBox())?.width ?? 0;
    const center = await frameCenter(plateau);
    await page.mouse.move(center.x, center.y);
    await page.keyboard.down('Control');
    await page.mouse.wheel(0, -120);
    await page.keyboard.up('Control');
    const zoomed = await viewAfterZoom(plateau, before);
    expect(zoomed.pxPerM).toBeGreaterThan(before.pxPerM);
    // Le zoom du navigateur n'a pas été déclenché : la palette garde sa largeur.
    expect((await page.getByTestId('palette').boundingBox())?.width ?? 0).toBe(paletteWidth);
  });

  test('la molette hors du plan, sur la palette, ne change pas le zoom du plan', async ({
    page,
  }) => {
    const plateau = await openPlateau(page);
    const before = await readView(plateau);
    const palette = await plateau.center(page.getByTestId('palette-item-input-mic'));
    await page.mouse.move(palette.x, palette.y);
    await page.mouse.wheel(0, -120);
    // Repère : un zoom au bouton, attendu, prouve que l'attribut n'avait pas bougé avant lui.
    await page.getByTestId('zoom-in').click();
    const zoomed = await viewAfterZoom(plateau, before);
    await page.getByTestId('zoom-out').click();
    const back = await viewAfterZoom(plateau, zoomed);
    expect(Math.abs(back.pxPerM - before.pxPerM)).toBeLessThan(0.01 * before.pxPerM);
  });
});

test.describe('déplacement de la vue', () => {
  test('glisser le fond déplace le dessin du même nombre de pixels, sans changer le zoom', async ({
    page,
  }) => {
    const plateau = await openPlateau(page);
    const before = await zoomInTimes(plateau, 3);
    const from = await frameCenter(plateau);
    // 60 pixels vers la gauche, 40 vers le haut.
    await plateau.drag(from, { x: from.x - 60, y: from.y - 40 });

    await expectPanned(plateau, before, -60, -40);
    const after = await readView(plateau);
    expect(after.zoomText).toBe(before.zoomText);
    expect(Math.abs(after.pxPerM - before.pxPerM)).toBeLessThan(0.01);
  });

  test('barre d’espace enfoncée, glisser déplace la vue, même au-dessus d’un appareil', async ({
    page,
  }) => {
    const plateau = await openPlateau(page);
    const id = await plateau.poseDevice('input-mic', { xM: 8, yM: 6 });
    await expect.poll(() => plateau.devicePosition(id)).toEqual({ xM: 8, yM: 6 });
    const before = await zoomInTimes(plateau, 2);
    // Le focus quitte le bouton de zoom : la barre d'espace ne doit pas l'actionner.
    await blurActive(page);

    const from = await plateau.center(plateau.device(id));
    await page.keyboard.down('Space');
    await plateau.drag(from, { x: from.x + 40, y: from.y + 30 });
    await page.keyboard.up('Space');

    await expectPanned(plateau, before, 40, 30);
    const after = await readView(plateau);
    expect(after.zoomText).toBe(before.zoomText);
    // L'appareil a suivi le dessin, mais n'a pas bougé sur le plan.
    expect(await plateau.devicePosition(id)).toEqual({ xM: 8, yM: 6 });
    // Une fois la barre relâchée, le même geste déplace de nouveau l'appareil.
    await plateau.dragBy(plateau.device(id), { xM: 0.5, yM: 0 });
    await expect.poll(() => plateau.devicePosition(id)).toEqual({ xM: 8.5, yM: 6 });
  });

  test('ni le zoom ni le déplacement de la vue ne sont des actions : rien à annuler', async ({
    page,
  }) => {
    const plateau = await openPlateau(page);
    await zoomInTimes(plateau, 3);
    const from = await frameCenter(plateau);
    await plateau.drag(from, { x: from.x - 60, y: from.y - 40 });
    await page.getByTestId('zoom-out').click();
    await expect(plateau.undo).toBeDisabled();
    await expect(plateau.redo).toBeDisabled();
    expect(await plateau.objectIds('device')).toEqual([]);
    // Aucun document n'a été écrit pour ces gestes.
    const stored = await plateau.storedDocument();
    expect(stored?.installation.devices ?? []).toEqual([]);
    expect(Object.keys(stored ?? {}).filter((key) => /zoom|pan|view|select/i.test(key))).toEqual(
      [],
    );
  });

  test('glisser le fond ne sélectionne rien et ne pose pas de câble', async ({ page }) => {
    const plateau = await openPlateau(page);
    await zoomInTimes(plateau, 2);
    const from = await frameCenter(plateau);
    await plateau.drag(from, { x: from.x - 30, y: from.y - 20 });
    await expect(plateau.inspector).toHaveAttribute('data-kind', 'none');
    await expect(page.getByTestId('cable-pending')).toBeHidden();
    await expect(plateau.chooser).toBeHidden();
  });
});

test.describe('gestes dans une vue zoomée et déplacée', () => {
  test("un appareil glissé depuis la palette est posé à l'endroit lâché, en mètres", async ({
    page,
  }) => {
    const plateau = await openPlateau(page);
    const zoomed = await zoomInTimes(plateau, 2);
    const from = await frameCenter(plateau);
    await plateau.drag(from, { x: from.x - 30, y: from.y - 20 });
    await expectPanned(plateau, zoomed, -30, -20);

    // Le centre du cadre, ramené à la grille de 0,25 m : c'est un point visible, quel que soit le
    // pas de zoom retenu par l'interface.
    const center = await plateau.planPoint(await frameCenter(plateau));
    const target = {
      xM: Math.round(center.xM / GRID_M) * GRID_M,
      yM: Math.round(center.yM / GRID_M) * GRID_M,
    };
    const id = await plateau.poseDevice('input-mic', target);
    await expect.poll(() => plateau.devicePosition(id)).toEqual(target);
  });

  test('un déplacement compte en mètres du plan, pas en pixels', async ({ page }) => {
    const plateau = await openPlateau(page);
    const id = await plateau.poseDevice('input-mic', { xM: 8, yM: 6 });
    await zoomInTimes(plateau, 2);
    // Un mètre vers la droite, à l'échelle du zoom courant.
    await plateau.dragBy(plateau.device(id), { xM: 1, yM: 0 });
    await expect.poll(() => plateau.devicePosition(id)).toEqual({ xM: 9, yM: 6 });
  });

  test('le câblage reste possible : les ports suivent le dessin', async ({ page }) => {
    const plateau = await openPlateau(page);
    const microphone = await plateau.poseDevice('mic-dynamic-vocal', { xM: 7, yM: 6 });
    const input = await plateau.poseDevice('input-mic', { xM: 9, yM: 6 });
    await zoomInTimes(plateau, 2);
    const cable = await plateau.connect(
      { device: microphone, port: 'out' },
      { device: input, port: 'in' },
    );
    // 2 m à couvrir : le câble XLR de 2,5 m est proposé (longueurs 1 ; 2,5 ; 5 ; ...).
    await expect(plateau.cable(cable)).toHaveAttribute('data-length', '2.5');
  });
});
