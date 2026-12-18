// Vue Plateau et pose des objets (contrat du lot L2, parties 4.2 et 4.3 ; PRD, section 9).
//
// « Trois zones : la palette à gauche, le plan au centre, l'inspecteur à droite ; une barre
// d'outils au-dessus du plan. Tout tient dans 1280 × 720 sans défilement de page. »
// « Poser : un clic sur un élément de la palette le pose au centre de la vue, en cascade ;
// glisser-déposer le pose à l'endroit lâché. »
import { expect, test } from '@playwright/test';
import type { Locator } from '@playwright/test';
import { GRID_M, PLAN, openPlateau } from './support/plateau';

// Équipements ajoutés au lot L2 (contrat, partie 3, point 4).
const L2_EQUIPMENT = [
  'input-instrument',
  'input-consumer',
  'computer',
  'stagebox-analog',
  'splitter-active',
  'amp-2ch',
  'speaker-passive',
  'speaker-active',
  'monitor-passive',
] as const;

// Équipements du lot L1 employés par la chaîne du critère (D-041).
const CHAIN_EQUIPMENT = [
  'mic-dynamic-vocal',
  'electric-guitar-passive',
  'di-passive',
  'input-mic',
] as const;

async function box(target: Locator): Promise<{
  x: number;
  y: number;
  width: number;
  height: number;
}> {
  const found = await target.boundingBox();
  if (found === null) {
    throw new Error("l'élément visé n'a pas de rectangle à l'écran");
  }
  return found;
}

test.describe('vue Plateau', () => {
  test("la vue montre la palette, le plan, l'inspecteur et la barre d'outils", async ({ page }) => {
    await openPlateau(page);
    // Le conteneur de la vue reste celui du lot L0.
    await expect(page.getByTestId('view-plateau')).toBeVisible();
    for (const id of ['plateau', 'plateau-toolbar', 'palette', 'plan', 'inspector']) {
      await expect(page.getByTestId(id)).toBeVisible();
    }
    for (const id of [
      'undo',
      'redo',
      'export-document',
      'import-document',
      'new-document',
      'zoom-in',
      'zoom-out',
      'zoom-fit',
    ]) {
      const button = page.getByTestId(id);
      await expect(button).toBeVisible();
      // Chaque bouton de la barre a un nom lisible par un lecteur d'écran.
      await expect(button).toHaveAccessibleName(/\S/);
    }
    await expect(page.getByTestId('import-file')).toHaveAttribute('type', 'file');
    // Rien n'est sélectionné, rien n'est à annuler.
    await expect(page.getByTestId('inspector')).toHaveAttribute('data-kind', 'none');
    await expect(page.getByTestId('undo')).toBeDisabled();
    await expect(page.getByTestId('redo')).toBeDisabled();
  });

  test('la palette est à gauche du plan, l’inspecteur à droite, la barre d’outils au-dessus', async ({
    page,
  }) => {
    await openPlateau(page);
    const palette = await box(page.getByTestId('palette'));
    const plan = await box(page.getByTestId('plan'));
    const inspector = await box(page.getByTestId('inspector'));
    const toolbar = await box(page.getByTestId('plateau-toolbar'));
    expect(palette.x + palette.width).toBeLessThanOrEqual(plan.x + 1);
    expect(plan.x + plan.width).toBeLessThanOrEqual(inspector.x + 1);
    expect(toolbar.y + toolbar.height).toBeLessThanOrEqual(plan.y + 1);
  });

  test('le plan est « small-venue », un élément SVG, avec son zoom', async ({ page }) => {
    await openPlateau(page);
    const plan = page.getByTestId('plan');
    await expect(plan).toHaveAttribute('data-plan', PLAN.id);
    expect(await plan.evaluate((element) => element.tagName.toLowerCase())).toBe('svg');
    const zoom = Number(await plan.getAttribute('data-zoom'));
    expect(Number.isFinite(zoom)).toBe(true);
    expect(zoom).toBeGreaterThan(0);
  });

  test('les trois zones du plan sont nommées et dessinées à l’échelle (contrat, partie 7.3)', async ({
    page,
  }) => {
    const plateau = await openPlateau(page);
    for (const zone of PLAN.zones) {
      await expect(page.getByTestId(`zone-${zone.id}`)).toBeVisible();
      await expect(plateau.plan).toContainText(zone.label);
    }
    // L'échelle est lue sur la zone « Salle » : 16 m de large, de 4 à 12 m en profondeur.
    const { originX, originY, pxPerM } = await plateau.scale();
    expect(pxPerM).toBeGreaterThan(0);
    for (const zone of PLAN.zones) {
      const found = await box(page.getByTestId(`zone-${zone.id}`));
      // Marge de 2 pixels : épaisseur du contour.
      expect(Math.abs(found.x - (originX + zone.xM * pxPerM)), `${zone.id} : x`).toBeLessThan(2);
      expect(Math.abs(found.y - (originY + zone.yM * pxPerM)), `${zone.id} : y`).toBeLessThan(2);
      expect(Math.abs(found.width - zone.widthM * pxPerM), `${zone.id} : largeur`).toBeLessThan(2);
      expect(Math.abs(found.height - zone.depthM * pxPerM), `${zone.id} : hauteur`).toBeLessThan(2);
    }
  });

  test("à l'ouverture, le plan entier est visible et la page ne défile pas", async ({ page }) => {
    const plateau = await openPlateau(page);
    // Le plan a été dimensionné pour tenir en entier dans la fenêtre (docs/lots/L2-hypotheses.md,
    // partie 9) : ses 16 m × 12 m sont dans l'élément « plan ».
    const frame = await box(plateau.plan);
    const topLeft = await plateau.screenPoint({ xM: 0, yM: 0 });
    const bottomRight = await plateau.screenPoint({ xM: PLAN.widthM, yM: PLAN.depthM });
    expect(topLeft.x).toBeGreaterThanOrEqual(frame.x - 1);
    expect(topLeft.y).toBeGreaterThanOrEqual(frame.y - 1);
    expect(bottomRight.x).toBeLessThanOrEqual(frame.x + frame.width + 1);
    expect(bottomRight.y).toBeLessThanOrEqual(frame.y + frame.height + 1);

    const viewport = page.viewportSize();
    const overflow = await page.evaluate(() => ({
      width: document.documentElement.scrollWidth,
      height: document.documentElement.scrollHeight,
    }));
    expect(overflow.width).toBeLessThanOrEqual(viewport?.width ?? 0);
    expect(overflow.height).toBeLessThanOrEqual(viewport?.height ?? 0);
  });

  test('la palette propose les équipements du catalogue et les sources acoustiques', async ({
    page,
  }) => {
    await openPlateau(page);
    const palette = page.getByTestId('palette');
    for (const def of [...CHAIN_EQUIPMENT, ...L2_EQUIPMENT]) {
      const item = palette.getByTestId(`palette-item-${def}`);
      await expect(item, def).toHaveCount(1);
      // Libellé français lisible, pas l'identifiant du catalogue.
      await expect(item).toHaveAccessibleName(/\S/);
      await expect(item).not.toHaveAccessibleName(def);
    }
    for (const profile of ['sung-voice', 'spoken-voice', 'guitar-amp', 'kick-drum']) {
      await expect(palette.getByTestId(`palette-source-${profile}`), profile).toHaveCount(1);
    }
    // Un profil électrique (niveau de sortie d'un appareil) n'est pas une source acoustique.
    await expect(palette.getByTestId('palette-source-electric-guitar-passive')).toHaveCount(0);
    await expect(palette.getByTestId('palette-source-computer')).toHaveCount(0);
    // Libellés du contrat (partie 7.1) et du catalogue.
    await expect(palette.getByTestId('palette-item-amp-2ch')).toContainText(
      'Amplificateur 2 canaux',
    );
    await expect(palette.getByTestId('palette-item-speaker-passive')).toContainText(
      'Enceinte passive',
    );
    await expect(palette.getByTestId('palette-source-sung-voice')).toContainText('Voix chantée');
  });
});

test.describe('pose par clic', () => {
  test('un clic sur un équipement de la palette le pose au centre de la vue', async ({ page }) => {
    const plateau = await openPlateau(page);
    const id = await plateau.poseDeviceByClick('input-mic');
    // Premier objet d'un plateau neuf : « d1 » (contrat, partie 2.3).
    expect(id).toBe('d1');
    await expect(plateau.device('d1')).toBeVisible();
    await expect(plateau.device('d1')).toHaveAttribute('data-def', 'input-mic');

    // Centre de la vue, en mètres, à un pas de grille près (la position est ramenée à la grille).
    const frame = await box(plateau.plan);
    const center = await plateau.planPoint({
      x: frame.x + frame.width / 2,
      y: frame.y + frame.height / 2,
    });
    await expect.poll(() => plateau.devicePosition('d1')).not.toBeNull();
    const position = await plateau.devicePosition('d1');
    expect(Math.abs((position?.xM ?? NaN) - center.xM)).toBeLessThanOrEqual(GRID_M);
    expect(Math.abs((position?.yM ?? NaN) - center.yM)).toBeLessThanOrEqual(GRID_M);
    // La pose est une action : elle s'annule.
    await expect(plateau.undo).toBeEnabled();
  });

  test('des clics successifs posent en cascade, sans empiler les appareils', async ({ page }) => {
    const plateau = await openPlateau(page);
    const first = await plateau.poseDeviceByClick('input-mic');
    const second = await plateau.poseDeviceByClick('input-mic');
    const third = await plateau.poseDeviceByClick('amp-2ch');
    expect([first, second, third]).toEqual(['d1', 'd2', 'd3']);

    await expect.poll(() => plateau.devicePosition(third)).not.toBeNull();
    const positions = [
      await plateau.devicePosition(first),
      await plateau.devicePosition(second),
      await plateau.devicePosition(third),
    ];
    const keys = positions.map((position) => `${position?.xM} ; ${position?.yM}`);
    expect(new Set(keys).size, keys.join(' | ')).toBe(3);
    for (const position of positions) {
      // Chaque position est sur la grille et dans le plan.
      expect(((position?.xM ?? NaN) / GRID_M) % 1).toBe(0);
      expect(((position?.yM ?? NaN) / GRID_M) % 1).toBe(0);
      expect(position?.xM).toBeGreaterThanOrEqual(0);
      expect(position?.xM).toBeLessThanOrEqual(PLAN.widthM);
      expect(position?.yM).toBeGreaterThanOrEqual(0);
      expect(position?.yM).toBeLessThanOrEqual(PLAN.depthM);
    }
  });

  test('un clic sur une source acoustique de la palette la pose', async ({ page }) => {
    const plateau = await openPlateau(page);
    const id = await plateau.poseSourceByClick('spoken-voice');
    expect(id).toBe('s1');
    await expect(plateau.source('s1')).toBeVisible();
    await expect(plateau.source('s1')).toHaveAttribute('data-profile', 'spoken-voice');
    await expect(plateau.source('s1')).toHaveAttribute('data-effort', /^(low|medium|high)$/);
    await expect.poll(() => plateau.sourcePosition('s1')).not.toBeNull();
  });
});

test.describe('pose par glisser-déposer', () => {
  test("l'appareil est posé à l'endroit lâché", async ({ page }) => {
    const plateau = await openPlateau(page);
    const id = await plateau.poseDevice('mic-dynamic-vocal', { xM: 4, yM: 2 });
    expect(id).toBe('d1');
    await expect(plateau.device('d1')).toHaveAttribute('data-def', 'mic-dynamic-vocal');
    await expect.poll(() => plateau.devicePosition('d1')).toEqual({ xM: 4, yM: 2 });

    // Le symbole est dessiné là où l'appareil est posé : son centre est à moins de 1,5 m du point
    // lâché, quel que soit le coin par lequel le symbole est ancré à sa position.
    const dropped = await plateau.screenPoint({ xM: 4, yM: 2 });
    const center = await plateau.center(plateau.device('d1'));
    const { pxPerM } = await plateau.scale();
    expect(Math.hypot(center.x - dropped.x, center.y - dropped.y)).toBeLessThan(1.5 * pxPerM);
  });

  test('la position est ramenée à la grille de 0,25 m', async ({ page }) => {
    const plateau = await openPlateau(page);
    // Lâché à 6 cm d'un nœud de la grille : le nœud le plus proche est (6 ; 3).
    const id = await plateau.poseDevice('input-mic', { xM: 6.06, yM: 3.06 });
    await expect.poll(() => plateau.devicePosition(id)).toEqual({ xM: 6, yM: 3 });
    // Lâché à 6 cm de (10,25 ; 7,75), de l'autre côté.
    const other = await plateau.poseDevice('input-mic', { xM: 10.19, yM: 7.69 });
    await expect.poll(() => plateau.devicePosition(other)).toEqual({ xM: 10.25, yM: 7.75 });
  });

  test('une source acoustique se pose de la même façon', async ({ page }) => {
    const plateau = await openPlateau(page);
    const id = await plateau.poseSource('sung-voice', { xM: 5, yM: 1 });
    expect(id).toBe('s1');
    await expect(plateau.source('s1')).toHaveAttribute('data-profile', 'sung-voice');
    await expect.poll(() => plateau.sourcePosition('s1')).toEqual({ xM: 5, yM: 1 });
  });

  test('les identifiants suivent le compteur du document : d1, s2, d3', async ({ page }) => {
    const plateau = await openPlateau(page);
    // Un seul compteur pour tous les objets : n vaut « seq + 1 » (contrat, partie 2.3).
    expect(await plateau.poseDevice('mic-dynamic-vocal', { xM: 4, yM: 2 })).toBe('d1');
    expect(await plateau.poseSource('sung-voice', { xM: 7, yM: 2 })).toBe('s2');
    expect(await plateau.poseDevice('input-mic', { xM: 10, yM: 2 })).toBe('d3');
    await expect.poll(() => plateau.stored((document) => document.seq)).toBe(3);
  });

  test('un boîtier de scène pose ses deux parties, côte à côte', async ({ page }) => {
    const plateau = await openPlateau(page);
    const before = await plateau.objectIds('device');
    expect(before).toEqual([]);
    const id = await plateau.poseDevice('stagebox-analog', { xM: 6, yM: 6 });
    // Un seul appareil, en deux parties : le boîtier et l'éclaté (contrat, parties 2.10 et 7.1).
    expect(id).toBe('d1');
    await expect(plateau.device('d1', 'box')).toBeVisible();
    await expect(plateau.device('d1', 'fan')).toBeVisible();
    await expect(plateau.device('d1', 'box')).toHaveAttribute('data-def', 'stagebox-analog');

    await expect
      .poll(() => plateau.stored((document) => Object.keys(document.layout.devices.d1 ?? {})))
      .toEqual(['box', 'fan']);
    // « Les parties sont posées côte à côte à partir de "at" » : la première est au point lâché,
    // la suivante 1 m plus à droite (contrat, partie 8.1, point 4).
    await expect.poll(() => plateau.devicePosition('d1', 'box')).toEqual({ xM: 6, yM: 6 });
    expect(await plateau.devicePosition('d1', 'fan')).toEqual({ xM: 7, yM: 6 });
    // Les ports de chaque partie sont sur sa partie : 8 départs et 4 retours de chaque côté.
    await expect(page.locator('[data-testid^="port-d1-box-send-"]')).toHaveCount(8);
    await expect(page.locator('[data-testid^="port-d1-fan-return-"]')).toHaveCount(4);
  });

  test("lâcher hors du plan, sur l'inspecteur, ne pose rien", async ({ page }) => {
    const plateau = await openPlateau(page);
    const from = await plateau.center(page.getByTestId('palette-item-input-mic'));
    const to = await plateau.center(plateau.inspector);
    await plateau.drag(from, to);
    // Une pose réussie ensuite reçoit le premier identifiant : rien n'a été créé entre-temps.
    expect(await plateau.poseDevice('input-mic', { xM: 8, yM: 6 })).toBe('d1');
    expect(await plateau.objectIds('device')).toEqual(['d1']);
    await expect.poll(() => plateau.stored((document) => document.seq)).toBe(1);
  });
});
