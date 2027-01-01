// Navigation au clavier de bout en bout sur le plateau (contrat du lot L2, partie 4.4 ; PRD,
// section 9 ; CLAUDE.md : « navigation au clavier »).
//
// « Tab, Maj + Tab : parcourir la palette, la barre d'outils, les appareils, leurs ports, les
// câbles, l'inspecteur. Entrée ou Espace sur un port : commencer ou terminer un câble. Flèches sur
// un appareil ou une source : déplacer d'un pas de grille. Suppr ou Retour arrière : retirer
// l'objet sélectionné. Échap : annuler le câble en cours, fermer le choix du câble, puis
// désélectionner. »
//
// Lectures retenues, signalées au chef de projet :
// - l'élément qui reçoit le focus est celui qui porte l'identifiant de test (palette-item-<def>,
//   device-<id>-<part>, port-<device>-<port>, cable-<id>, source-<id>) ;
// - Entrée sur un appareil, un câble ou une source qui a le focus le sélectionne : lecture retenue
//   à l'écriture de la partie 4.4, confirmée depuis par la partie 9.3, point 24, qui ajoute
//   Espace ;
// - dans ces parcours, aucun geste de souris après l'ouverture de la page.
import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import { focusedTestId, GRID_M, openPlateau, tabTo } from './support/plateau';
import type { Plateau } from './support/plateau';

// Pose au clavier : Tab jusqu'à l'élément de la palette, puis Entrée.
async function poseByKeyboard(
  plateau: Plateau,
  testId: string,
  kind: 'device' | 'source',
): Promise<string> {
  const before = await plateau.objectIds(kind);
  await tabTo(plateau.page, testId);
  await plateau.page.keyboard.press('Enter');
  return plateau.created(kind, before);
}

// Sélection au clavier : Tab jusqu'à l'objet, puis Entrée.
async function selectByKeyboard(
  plateau: Plateau,
  testId: string,
  kind: 'device' | 'cable' | 'source',
): Promise<void> {
  await tabTo(plateau.page, testId);
  await plateau.page.keyboard.press('Enter');
  await expect(plateau.inspector).toHaveAttribute('data-kind', kind);
}

// Câble posé au clavier, choix proposé validé par Entrée.
async function connectByKeyboard(
  plateau: Plateau,
  from: string,
  to: string,
  keys: { start: 'Enter' | 'Space'; finish: 'Enter' | 'Space' },
): Promise<string> {
  const { page } = plateau;
  const before = await plateau.objectIds('cable');
  await tabTo(page, from);
  await page.keyboard.press(keys.start);
  await tabTo(page, to);
  await page.keyboard.press(keys.finish);
  await expect(plateau.chooser).toBeVisible();
  await page.keyboard.press('Enter');
  await expect(plateau.chooser).toBeHidden();
  return plateau.created('cable', before);
}

// Identifiants de test qui reçoivent le focus pendant un tour complet de la touche Tab.
async function tabStops(page: Page, maxPresses = 400): Promise<string[]> {
  const stops: string[] = [];
  for (let count = 0; count < maxPresses; count += 1) {
    await page.keyboard.press('Tab');
    const testId = await focusedTestId(page);
    if (testId === null) {
      continue;
    }
    if (stops[0] === testId) {
      return stops;
    }
    stops.push(testId);
  }
  throw new Error(`le tour de la touche Tab ne revient pas à son départ en ${maxPresses} appuis`);
}

type Region = 'palette' | 'toolbar' | 'plan' | 'inspector';

interface TourStop {
  testId: string;
  // Zone de la vue qui contient l'élément, ou null s'il est ailleurs (navigation, barre d'état).
  region: Region | null;
}

// Tour complet de la touche donnée : chaque élément qui reçoit le focus, avec la zone de la vue
// qui le contient (identifiants de test du contrat, partie 4.2 : palette, plateau-toolbar, plan,
// inspector).
//
// Le tour est une boucle, et il commence là où le focus se trouvait. Pour le lire comme l'ordre
// de tabulation de la page, on le fait partir de l'élément placé le premier dans le document :
// sans « tabindex » positif (vérifié ici), l'ordre de tabulation suit l'ordre du document.
async function tabTour(
  page: Page,
  key: 'Tab' | 'Shift+Tab' = 'Tab',
  maxPresses = 400,
): Promise<TourStop[]> {
  expect(
    await page.evaluate(() =>
      [...document.querySelectorAll('[tabindex]')]
        .filter((element) => Number(element.getAttribute('tabindex')) > 0)
        .map((element) => element.getAttribute('data-testid') ?? element.tagName),
    ),
    'aucun « tabindex » positif : il changerait l’ordre de tabulation',
  ).toEqual([]);

  const stops: (TourStop & { order: number })[] = [];
  for (let count = 0; count < maxPresses; count += 1) {
    await page.keyboard.press(key);
    const stop = await page.evaluate(() => {
      const active = document.activeElement;
      const testId = active?.getAttribute('data-testid') ?? null;
      if (active === null || testId === null) {
        return null;
      }
      const containers: [string, string][] = [
        ['palette', '[data-testid="palette"]'],
        ['toolbar', '[data-testid="plateau-toolbar"]'],
        ['plan', '[data-testid="plan"]'],
        ['inspector', '[data-testid="inspector"]'],
      ];
      const found = containers.find(([, selector]) => active.closest(selector) !== null);
      return {
        testId,
        region: found?.[0] ?? null,
        // Rang de l'élément dans le document, parmi ceux qui portent un identifiant de test.
        order: [...document.querySelectorAll('[data-testid]')].indexOf(active),
      };
    });
    if (stop === null) {
      continue;
    }
    if (stops[0]?.testId === stop.testId) {
      const first = stops.reduce(
        (best, candidate, index) => (candidate.order < (stops[best]?.order ?? 0) ? index : best),
        0,
      );
      const ordered = key === 'Tab' ? first : (first + 1) % stops.length;
      return [...stops.slice(ordered), ...stops.slice(0, ordered)].map(({ testId, region }) => ({
        testId,
        region,
      }));
    }
    stops.push({ ...stop, region: stop.region as Region | null });
  }
  throw new Error(
    `le tour de la touche ${key} ne revient pas à son départ en ${maxPresses} appuis`,
  );
}

// Un tour complet de la touche Tab passe par toute la palette : ces parcours sont plus longs.
test.describe.configure({ timeout: 60_000 });

test.describe('de bout en bout, sans la souris', () => {
  test('poser, déplacer, câbler, régler puis supprimer, au clavier seul', async ({ page }) => {
    const pageErrors: string[] = [];
    page.on('pageerror', (error) => pageErrors.push(error.message));
    const plateau = await openPlateau(page);

    // Poser : deux appareils, en cascade.
    const microphone = await poseByKeyboard(plateau, 'palette-item-mic-dynamic-vocal', 'device');
    const input = await poseByKeyboard(plateau, 'palette-item-input-mic', 'device');
    expect([microphone, input]).toEqual(['d1', 'd2']);
    await expect.poll(() => plateau.devicePosition(input)).not.toBeNull();
    const posed = await plateau.devicePosition(input);

    // Déplacer : deux pas de grille vers la droite, un vers le bas.
    await tabTo(page, `device-${input}-main`);
    await page.keyboard.press('ArrowRight');
    await page.keyboard.press('ArrowRight');
    await page.keyboard.press('ArrowDown');
    // 2 × 0,25 m = 0,5 m en x ; 1 × 0,25 m en y.
    await expect
      .poll(() => plateau.devicePosition(input))
      .toEqual({ xM: (posed?.xM ?? NaN) + 2 * GRID_M, yM: (posed?.yM ?? NaN) + GRID_M });

    // Câbler : Entrée sur la sortie du micro, Espace sur l'entrée, Entrée pour valider le choix.
    const cable = await connectByKeyboard(plateau, `port-${microphone}-out`, `port-${input}-in`, {
      start: 'Enter',
      finish: 'Space',
    });
    await expect(plateau.cable(cable)).toHaveAttribute('data-def', 'xlr3-mf');
    await expect(plateau.port({ device: input, port: 'in' })).toHaveAttribute(
      'data-occupied',
      'true',
    );

    // Régler : l'alimentation fantôme (case à cocher), puis le gain (flèches).
    await selectByKeyboard(plateau, `device-${input}-main`, 'device');
    await tabTo(page, 'inspector-param-phantom');
    await page.keyboard.press('Space');
    await expect
      .poll(() =>
        plateau.stored(
          (d) => d.installation.devices.find((device) => device.id === input)?.params.phantom,
        ),
      )
      .toBe(true);
    await tabTo(page, 'inspector-param-gain', 'Shift+Tab');
    await page.keyboard.press('ArrowUp');
    await page.keyboard.press('ArrowUp');
    await expect
      .poll(async () =>
        Number(
          await plateau.stored(
            (d) => d.installation.devices.find((device) => device.id === input)?.params.gain ?? 0,
          ),
        ),
      )
      .toBeGreaterThan(0);

    // Supprimer : le câble par Suppr, puis le micro par Retour arrière.
    await selectByKeyboard(plateau, `cable-${cable}`, 'cable');
    await page.keyboard.press('Delete');
    await expect(plateau.cable(cable)).toBeHidden();
    await expect(plateau.device(input)).toBeVisible();

    await selectByKeyboard(plateau, `device-${microphone}-main`, 'device');
    await page.keyboard.press('Backspace');
    await expect(plateau.device(microphone)).toBeHidden();
    await expect(plateau.device(input)).toBeVisible();
    await expect
      .poll(() => plateau.stored((d) => d.installation.devices.map((device) => device.id)))
      .toEqual([input]);
    expect(pageErrors).toEqual([]);
  });

  test('une source se pose, se vise, se déplace et se retire au clavier', async ({ page }) => {
    const plateau = await openPlateau(page);
    const voice = await poseByKeyboard(plateau, 'palette-source-sung-voice', 'source');
    const microphone = await poseByKeyboard(plateau, 'palette-item-mic-dynamic-vocal', 'device');
    await expect.poll(() => plateau.sourcePosition(voice)).not.toBeNull();
    const posed = await plateau.sourcePosition(voice);

    // Viser : micro sélectionné, source choisie dans la liste par la flèche du bas.
    await selectByKeyboard(plateau, `device-${microphone}-main`, 'device');
    await tabTo(page, 'inspector-aim-source');
    await page.keyboard.press('ArrowDown');
    await expect(page.getByTestId(`aim-${microphone}`)).toBeVisible();
    await expect
      .poll(() => plateau.stored((d) => d.installation.placements.map((p) => p.source)))
      .toEqual([voice]);

    // Déplacer la source : un pas de grille vers la gauche, un vers le haut.
    await tabTo(page, `source-${voice}`);
    await page.keyboard.press('ArrowLeft');
    await page.keyboard.press('ArrowUp');
    await expect
      .poll(() => plateau.sourcePosition(voice))
      .toEqual({ xM: (posed?.xM ?? NaN) - GRID_M, yM: (posed?.yM ?? NaN) - GRID_M });

    // Retirer la source : sa visée part avec elle.
    await selectByKeyboard(plateau, `source-${voice}`, 'source');
    await page.keyboard.press('Delete');
    await expect(plateau.source(voice)).toBeHidden();
    await expect(page.getByTestId(`aim-${microphone}`)).toBeHidden();
  });

  test('un câble se commence par Espace et se termine par Entrée', async ({ page }) => {
    const plateau = await openPlateau(page);
    const microphone = await poseByKeyboard(plateau, 'palette-item-mic-dynamic-vocal', 'device');
    const input = await poseByKeyboard(plateau, 'palette-item-input-mic', 'device');
    const cable = await connectByKeyboard(plateau, `port-${input}-in`, `port-${microphone}-out`, {
      start: 'Space',
      finish: 'Enter',
    });
    await expect(plateau.cable(cable)).toHaveAttribute('data-def', 'xlr3-mf');
  });

  test('annuler et rétablir au clavier après une pose au clavier', async ({ page }) => {
    const plateau = await openPlateau(page);
    const input = await poseByKeyboard(plateau, 'palette-item-input-mic', 'device');
    await page.keyboard.press('Control+z');
    await expect(plateau.device(input)).toBeHidden();
    await page.keyboard.press('Control+Shift+z');
    await expect(plateau.device(input)).toBeVisible();
  });
});

test.describe('ordre de tabulation', () => {
  test('la touche Tab atteint la palette, la barre d’outils, les appareils, leurs ports, les câbles et l’inspecteur', async ({
    page,
  }) => {
    const plateau = await openPlateau(page);
    const microphone = await plateau.poseDevice('mic-dynamic-vocal', { xM: 4, yM: 3 });
    const input = await plateau.poseDevice('input-mic', { xM: 9, yM: 3 });
    const voice = await plateau.poseSource('sung-voice', { xM: 4, yM: 1 });
    const cable = await plateau.connect(
      { device: microphone, port: 'out' },
      { device: input, port: 'in' },
    );
    await plateau.selectDevice(input);

    const stops = await tabStops(page);
    for (const expected of [
      'palette-item-input-mic',
      'palette-item-amp-2ch',
      'palette-source-sung-voice',
      'undo',
      'export-document',
      'import-document',
      'new-document',
      'zoom-in',
      'zoom-out',
      'zoom-fit',
      `device-${microphone}-main`,
      `device-${input}-main`,
      `port-${microphone}-out`,
      `port-${input}-in`,
      `port-${input}-out`,
      `source-${voice}`,
      `cable-${cable}`,
      'inspector-param-gain',
      'inspector-param-phantom',
      'inspector-delete',
    ]) {
      expect(stops, `« ${expected} » doit recevoir le focus par la touche Tab`).toContain(expected);
    }
    // Chaque élément n'est visité qu'une fois par tour.
    expect(new Set(stops).size).toBe(stops.length);
  });

  // Contrat, partie 9.2, point 12 : « Ordre de tabulation : palette, barre d'outils, plan,
  // inspecteur. » Partie 9.3, point 24 : « chaque appareil suivi de ses ports, puis les sources,
  // puis les câbles. »
  //
  // Plateau du parcours : trois appareils (un micro à 1 port, une entrée micro à 2 ports, un ampli
  // à 4 ports), deux sources, deux câbles. L'ordre des appareils entre eux n'est pas fixé par le
  // contrat : il est relevé, et tout le reste en découle.
  async function buildTourPlateau(page: Page): Promise<{
    plateau: Plateau;
    ports: Record<string, string[]>;
    sources: string[];
    cables: string[];
  }> {
    const plateau = await openPlateau(page);
    const voice = await plateau.poseSource('sung-voice', { xM: 4, yM: 1 });
    const microphone = await plateau.poseDevice('mic-dynamic-vocal', { xM: 4, yM: 3 });
    const input = await plateau.poseDevice('input-mic', { xM: 9, yM: 3 });
    const amp = await plateau.poseDevice('amp-2ch', { xM: 13, yM: 3 });
    const second = await plateau.poseSource('sung-voice', { xM: 7, yM: 1 });
    const micCable = await plateau.connect(
      { device: microphone, port: 'out' },
      { device: input, port: 'in' },
    );
    const lineCable = await plateau.connect(
      { device: input, port: 'out' },
      { device: amp, port: 'in-1' },
    );
    // L'entrée micro est sélectionnée : l'inspecteur montre ses réglages.
    await plateau.selectDevice(input);
    return {
      plateau,
      // Ports du catalogue (contrat, partie 7.1).
      ports: {
        [microphone]: ['out'],
        [input]: ['in', 'out'],
        [amp]: ['in-1', 'in-2', 'out-1', 'out-2'],
      },
      sources: [voice, second],
      cables: [micCable, lineCable],
    };
  }

  test('les quatre zones se suivent : palette, barre d’outils, plan, inspecteur', async ({
    page,
  }) => {
    await buildTourPlateau(page);
    const tour = await tabTour(page);
    // Suite des zones traversées, sans répétition : chaque zone est parcourue d'un bloc.
    const regions: Region[] = [];
    for (const stop of tour) {
      if (stop.region !== null && regions.at(-1) !== stop.region) {
        regions.push(stop.region);
      }
    }
    expect(regions).toEqual(['palette', 'toolbar', 'plan', 'inspector']);

    // Chaque bouton est dans sa zone.
    const regionOf = (testId: string): Region | null | undefined =>
      tour.find((stop) => stop.testId === testId)?.region;
    expect(regionOf('palette-item-input-mic')).toBe('palette');
    expect(regionOf('palette-source-sung-voice')).toBe('palette');
    for (const tool of ['undo', 'export-document', 'import-document', 'new-document']) {
      expect(regionOf(tool), tool).toBe('toolbar');
    }
    expect(regionOf('inspector-param-gain')).toBe('inspector');
    expect(regionOf('inspector-delete')).toBe('inspector');
  });

  test('dans le plan : chaque appareil suivi de ses ports, puis les sources, puis les câbles', async ({
    page,
  }) => {
    const { ports, sources, cables } = await buildTourPlateau(page);
    const tour = await tabTour(page);
    const planStops = tour
      .map((stop) => stop.testId)
      .filter((testId) => /^(device|port|source|cable)-/.test(testId));

    // Ordre des appareils tel qu'il est parcouru : les trois y sont, une fois chacun.
    const deviceOrder = planStops
      .map((testId) => /^device-(.+)-main$/.exec(testId)?.[1])
      .filter((id): id is string => id !== undefined);
    expect([...deviceOrder].sort()).toEqual(Object.keys(ports).sort());

    // Forme attendue du parcours : appareil, ses ports, appareil suivant, ses ports, puis toutes
    // les sources, puis tous les câbles.
    const shape = planStops.map((testId) => {
      const device = /^device-(.+)-main$/.exec(testId)?.[1];
      if (device !== undefined) {
        return `appareil ${device}`;
      }
      const port = /^port-([a-z]+\d+)-/.exec(testId)?.[1];
      if (port !== undefined) {
        return `port de ${port}`;
      }
      return testId.startsWith('source-') ? 'source' : 'câble';
    });
    expect(shape).toEqual([
      ...deviceOrder.flatMap((device) => [
        `appareil ${device}`,
        ...(ports[device] ?? []).map(() => `port de ${device}`),
      ]),
      ...sources.map(() => 'source'),
      ...cables.map(() => 'câble'),
    ]);

    // Et ce sont bien tous les ports, toutes les sources et tous les câbles du plateau.
    expect([...planStops].sort()).toEqual(
      [
        ...Object.entries(ports).flatMap(([device, list]) => [
          `device-${device}-main`,
          ...list.map((port) => `port-${device}-${port}`),
        ]),
        ...sources.map((id) => `source-${id}`),
        ...cables.map((id) => `cable-${id}`),
      ].sort(),
    );
  });

  test('Maj + Tab fait le même tour, à l’envers', async ({ page }) => {
    await buildTourPlateau(page);
    const forward = (await tabTour(page)).map((stop) => stop.testId);
    const backward = (await tabTour(page, 'Shift+Tab')).map((stop) => stop.testId);
    // Les deux tours sont des boucles : on les fait partir du même élément pour les comparer.
    const from = (list: string[], start: string): string[] => {
      const index = list.indexOf(start);
      expect(index, `« ${start} » est dans le tour`).toBeGreaterThanOrEqual(0);
      return [...list.slice(index), ...list.slice(0, index)];
    };
    const reversed = [...backward].reverse();
    expect(from(reversed, 'undo')).toEqual(from(forward, 'undo'));
  });

  test('Maj + Tab parcourt les mêmes éléments, en sens inverse', async ({ page }) => {
    const plateau = await openPlateau(page);
    const input = await plateau.poseDevice('input-mic', { xM: 9, yM: 3 });
    await tabTo(page, `device-${input}-main`);
    await page.keyboard.press('Tab');
    const next = await focusedTestId(page);
    expect(next).not.toBeNull();
    await page.keyboard.press('Shift+Tab');
    expect(await focusedTestId(page)).toBe(`device-${input}-main`);
    await page.keyboard.press('Tab');
    expect(await focusedTestId(page)).toBe(next);
  });
});

test.describe('flèches', () => {
  test('chaque flèche déplace l’appareil d’un pas de grille de 0,25 m', async ({ page }) => {
    const plateau = await openPlateau(page);
    const id = await plateau.poseDevice('input-mic', { xM: 8, yM: 6 });
    await tabTo(page, `device-${id}-main`);
    // Départ (8 ; 6). Droite : (8,25 ; 6). Bas : (8,25 ; 6,25). Gauche deux fois : (7,75 ; 6,25).
    // Haut trois fois : (7,75 ; 5,5).
    const steps: [string, { xM: number; yM: number }][] = [
      ['ArrowRight', { xM: 8.25, yM: 6 }],
      ['ArrowDown', { xM: 8.25, yM: 6.25 }],
      ['ArrowLeft', { xM: 8, yM: 6.25 }],
      ['ArrowLeft', { xM: 7.75, yM: 6.25 }],
      ['ArrowUp', { xM: 7.75, yM: 6 }],
      ['ArrowUp', { xM: 7.75, yM: 5.75 }],
      ['ArrowUp', { xM: 7.75, yM: 5.5 }],
    ];
    for (const [key, expected] of steps) {
      await page.keyboard.press(key);
      await expect.poll(() => plateau.devicePosition(id), key).toEqual(expected);
    }
    // Le focus est resté sur l'appareil : on peut enchaîner les pas.
    expect(await focusedTestId(page)).toBe(`device-${id}-main`);
  });

  test('au bord du plan, la flèche est refusée et le motif est affiché', async ({ page }) => {
    const plateau = await openPlateau(page);
    // Le plan inclut ses bords (contrat, partie 8.1, point 5) : x va de 0 à 16 m.
    const id = await plateau.poseDevice('input-mic', { xM: 0.5, yM: 6 });
    await expect.poll(() => plateau.devicePosition(id)).toEqual({ xM: 0.5, yM: 6 });
    await tabTo(page, `device-${id}-main`);
    await page.keyboard.press('ArrowLeft');
    await expect.poll(() => plateau.devicePosition(id)).toEqual({ xM: 0.25, yM: 6 });
    await page.keyboard.press('ArrowLeft');
    await expect.poll(() => plateau.devicePosition(id)).toEqual({ xM: 0, yM: 6 });
    // Un pas de plus mènerait en x = -0,25, hors du plan : refus, l'appareil reste au bord.
    await page.keyboard.press('ArrowLeft');
    await plateau.expectRefusal('out-of-plan');
    expect(await plateau.devicePosition(id)).toEqual({ xM: 0, yM: 6 });
  });

  test('les flèches ne font pas défiler la page', async ({ page }) => {
    const plateau = await openPlateau(page);
    const id = await plateau.poseDevice('input-mic', { xM: 8, yM: 6 });
    await tabTo(page, `device-${id}-main`);
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('ArrowDown');
    await expect.poll(() => plateau.devicePosition(id)).toEqual({ xM: 8, yM: 6.5 });
    expect(await page.evaluate(() => [window.scrollX, window.scrollY])).toEqual([0, 0]);
  });
});

test.describe('suppression et Échap au clavier', () => {
  test('dans un champ de l’inspecteur, Retour arrière et Suppr corrigent la saisie et ne retirent pas l’objet', async ({
    page,
  }) => {
    const plateau = await openPlateau(page);
    const voice = await plateau.poseSource('sung-voice', { xM: 4, yM: 1 });
    const microphone = await plateau.poseDevice('mic-dynamic-vocal', { xM: 4, yM: 3 });
    await plateau.aim(microphone, voice);
    const distance = page.getByTestId('inspector-aim-distance');
    await distance.focus();
    await page.keyboard.press('ControlOrMeta+a');
    await page.keyboard.type('4');
    await page.keyboard.press('Backspace');
    await page.keyboard.press('Delete');
    await expect(plateau.device(microphone)).toBeVisible();
    await expect(plateau.inspector).toHaveAttribute('data-kind', 'device');
    await expect(page.getByTestId(`aim-${microphone}`)).toBeVisible();
    // Repère : une action de plus, acceptée, puis le document relu. Le micro et sa visée y sont.
    await plateau.poseDevice('input-mic', { xM: 9, yM: 3 });
    await expect
      .poll(() =>
        plateau.stored((d) => [
          d.installation.devices.map((device) => device.def),
          d.installation.placements.map((placement) => placement.microphone),
        ]),
      )
      .toEqual([['mic-dynamic-vocal', 'input-mic'], [microphone]]);
  });

  test('sans sélection, Suppr ne retire rien', async ({ page }) => {
    const plateau = await openPlateau(page);
    const id = await plateau.poseDevice('input-mic', { xM: 8, yM: 6 });
    await page.keyboard.press('Escape');
    await expect(plateau.inspector).toHaveAttribute('data-kind', 'none');
    await page.keyboard.press('Delete');
    await page.keyboard.press('Backspace');
    // Repère : une annulation retire la pose, donc rien d'autre n'avait été enregistré.
    await page.keyboard.press('Control+z');
    await expect(plateau.device(id)).toBeHidden();
    await expect(plateau.undo).toBeDisabled();
  });

  test('Échap annule le câble commencé au clavier : le port suivant en commence un autre', async ({
    page,
  }) => {
    const plateau = await openPlateau(page);
    const microphone = await plateau.poseDevice('mic-dynamic-vocal', { xM: 4, yM: 3 });
    const input = await plateau.poseDevice('input-mic', { xM: 9, yM: 3 });
    await tabTo(page, `port-${microphone}-out`);
    await page.keyboard.press('Enter');
    await page.keyboard.press('Escape');
    // Sans l'annulation, cet appui terminerait le câble et ouvrirait le choix.
    await tabTo(page, `port-${input}-in`);
    await page.keyboard.press('Enter');
    await expect(plateau.chooser).toBeHidden();
    // Il en commence un : le port de départ, tapé ensuite, le termine.
    await tabTo(page, `port-${microphone}-out`, 'Shift+Tab');
    await page.keyboard.press('Enter');
    await expect(plateau.chooser).toBeVisible();
    // Aucun câble n'a été posé en chemin.
    expect(await plateau.objectIds('cable')).toEqual([]);
  });

  test('Échap ferme le choix du câble, puis désélectionne', async ({ page }) => {
    const plateau = await openPlateau(page);
    const microphone = await plateau.poseDevice('mic-dynamic-vocal', { xM: 4, yM: 3 });
    const input = await plateau.poseDevice('input-mic', { xM: 9, yM: 3 });
    await tabTo(page, `port-${microphone}-out`);
    await page.keyboard.press('Enter');
    await tabTo(page, `port-${input}-in`);
    await page.keyboard.press('Enter');
    await expect(plateau.chooser).toBeVisible();

    await page.keyboard.press('Escape');
    await expect(plateau.chooser).toBeHidden();
    expect(await plateau.objectIds('cable')).toEqual([]);

    await selectByKeyboard(plateau, `device-${input}-main`, 'device');
    await expect(plateau.device(input)).toHaveAttribute('data-selected', 'true');
    await page.keyboard.press('Escape');
    await expect(plateau.inspector).toHaveAttribute('data-kind', 'none');
    await expect(plateau.device(input)).not.toHaveAttribute('data-selected', 'true');
    // L'appareil est toujours là : Échap ne retire rien.
    await expect(plateau.device(input)).toBeVisible();
  });

  test('après une suppression au clavier, le focus reste dans la page et Tab reprend', async ({
    page,
  }) => {
    const plateau = await openPlateau(page);
    const kept = await plateau.poseDevice('input-mic', { xM: 9, yM: 3 });
    const removed = await plateau.poseDevice('amp-2ch', { xM: 9, yM: 7 });
    await selectByKeyboard(plateau, `device-${removed}-main`, 'device');
    await page.keyboard.press('Delete');
    await expect(plateau.device(removed)).toBeHidden();
    await tabTo(page, `device-${kept}-main`);
    expect(await focusedTestId(page)).toBe(`device-${kept}-main`);
  });
});

// Contrat, partie 9.3, point 24 : « Entrée et Espace sélectionnent un appareil, une source ou un
// câble qui a le focus. »
test.describe('sélection au clavier (contrat, partie 9.3, point 24)', () => {
  for (const key of ['Enter', 'Space'] as const) {
    test(`${key} sélectionne un appareil, puis une source, puis un câble`, async ({ page }) => {
      const plateau = await openPlateau(page);
      const voice = await plateau.poseSource('sung-voice', { xM: 4, yM: 1 });
      const microphone = await plateau.poseDevice('mic-dynamic-vocal', { xM: 4, yM: 3 });
      const input = await plateau.poseDevice('input-mic', { xM: 9, yM: 3 });
      const cable = await plateau.connect(
        { device: microphone, port: 'out' },
        { device: input, port: 'in' },
      );
      // Rien n'est sélectionné au départ.
      await page.keyboard.press('Escape');
      await expect(plateau.inspector).toHaveAttribute('data-kind', 'none');

      await tabTo(page, `device-${microphone}-main`);
      await page.keyboard.press(key);
      await expect(plateau.inspector).toHaveAttribute('data-kind', 'device');
      await expect(plateau.device(microphone)).toHaveAttribute('data-selected', 'true');
      await expect(page.getByTestId('inspector-title')).toContainText('Micro dynamique chant');
      // Le focus n'a pas bougé, et rien n'a été posé ni retiré.
      expect(await focusedTestId(page)).toBe(`device-${microphone}-main`);

      await tabTo(page, `source-${voice}`);
      await page.keyboard.press(key);
      await expect(plateau.inspector).toHaveAttribute('data-kind', 'source');
      await expect(plateau.device(microphone)).not.toHaveAttribute('data-selected', 'true');
      await expect(page.getByTestId('inspector-effort')).toBeVisible();

      await tabTo(page, `cable-${cable}`);
      await page.keyboard.press(key);
      await expect(plateau.inspector).toHaveAttribute('data-kind', 'cable');
      await expect(plateau.cable(cable)).toHaveAttribute('data-selected', 'true');
      await expect(page.getByTestId('inspector-cable-length')).toBeVisible();

      expect(await plateau.objectIds('device')).toEqual([microphone, input]);
      expect(await plateau.objectIds('cable')).toEqual([cable]);
      await expect(plateau.toast).toBeHidden();
    });
  }

  test('Espace sur un appareil ne fait pas défiler la page', async ({ page }) => {
    const plateau = await openPlateau(page);
    const input = await plateau.poseDevice('input-mic', { xM: 9, yM: 3 });
    await page.keyboard.press('Escape');
    await tabTo(page, `device-${input}-main`);
    await page.keyboard.press('Space');
    await expect(plateau.device(input)).toHaveAttribute('data-selected', 'true');
    expect(await page.evaluate(() => [window.scrollX, window.scrollY])).toEqual([0, 0]);
  });
});
