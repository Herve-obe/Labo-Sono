// Lecture de l'état sans la couleur (contrat du lot L2, partie 4.5 ; CLAUDE.md : « information
// jamais portée par la seule couleur »).
//
// « Un port montre son état par une forme et un libellé accessible, pas par la seule couleur. Un
// port en défaut ou en avertissement porte une marque ; l'inspecteur donne la phrase du moteur. »
// « Un câble montre l'état du signal qu'il transporte par son tracé (plein, tirets, pointillés)
// et, sélectionné, par son libellé. »
//
// Méthode pour « pas par la seule couleur » : la page est ramenée à deux tons (filtre gris, puis
// contraste poussé), et l'image du port est comparée d'un état à l'autre. Deux états qui ne
// différeraient que par la teinte donneraient la même image.
//
// Lectures retenues, signalées au chef de projet :
// - le nom accessible d'un port dit son libellé du catalogue et son état, avec les mots du PRD
//   (absent, correct, trop faible, saturation, coupure) ;
// - le nom accessible d'un port en défaut contient « défaut », celui d'un port en avertissement
//   « avertissement » ;
// - le nom accessible d'un câble dit l'état du signal qu'il transporte ;
// - la marque d'un port tient dans son rectangle élargi de 8 pixels.
import { expect, test } from '@playwright/test';
import type { Locator, Page } from '@playwright/test';
import {
  buildAmplifiedLine,
  buildVoiceLine,
  LINE_STATUSES,
  openPlateau,
  STATUS_WORDS,
  tabTo,
  walkLineStatuses,
} from './support/plateau';
import type { Plateau, PortRef, PortStatus, VoiceLine } from './support/plateau';
import { settle } from './support/screen';

const MARK_MARGIN_PX = 8;

// Image d'un élément et de ses abords, ramenée à deux tons.
async function twoToneClip(page: Page, target: Locator): Promise<Buffer> {
  await settle(page);
  const box = await target.boundingBox();
  if (box === null) {
    throw new Error("l'élément visé n'a pas de rectangle à l'écran");
  }
  await page.evaluate(() => {
    document.documentElement.style.filter = 'grayscale(1) contrast(1000%)';
  });
  const image = await page.screenshot({
    animations: 'disabled',
    caret: 'hide',
    scale: 'css',
    clip: {
      x: Math.floor(box.x - MARK_MARGIN_PX),
      y: Math.floor(box.y - MARK_MARGIN_PX),
      width: Math.ceil(box.width + 2 * MARK_MARGIN_PX),
      height: Math.ceil(box.height + 2 * MARK_MARGIN_PX),
    },
  });
  await page.evaluate(() => {
    document.documentElement.style.filter = '';
  });
  return image;
}

// Image d'un élément et de ses abords, en couleurs.
async function clip(page: Page, target: Locator): Promise<Buffer> {
  const box = await target.boundingBox();
  if (box === null) {
    throw new Error("l'élément visé n'a pas de rectangle à l'écran");
  }
  return page.screenshot({
    animations: 'disabled',
    caret: 'hide',
    scale: 'css',
    clip: {
      x: Math.floor(box.x - MARK_MARGIN_PX),
      y: Math.floor(box.y - MARK_MARGIN_PX),
      width: Math.ceil(box.width + 2 * MARK_MARGIN_PX),
      height: Math.ceil(box.height + 2 * MARK_MARGIN_PX),
    },
  });
}

// Fait passer la sortie de l'entrée micro, sans câble, par quatre états, l'entrée micro restant
// sélectionnée. Niveaux calculés à la main :
//   voix chantée au niveau moyen : 77 dB SPL moyens à 1 m, crête à 77 + 14 = 91 dB SPL ;
//   à 0,10 m : 91 + 20 log(1 / 0,10) = 111 dB SPL, soit 10^((111 - 94) / 20) = 7,08 Pa ;
//   micro chant, 1,85 mV/Pa : 13,10 mV, soit -35,44 dBu à vide ; chargé par 2 kΩ (300 Ω de
//   source) : -1,21 dB, soit -36,66 dBu à l'entrée micro ;
//   sortie ligne de l'entrée micro, à vide : -36,66 dBu + gain.
// - sans visée : aucun signal, « absent » ;
// - visée, gain 0 : -36,66 dBu, sous 0 dBu (seuil « trop faible » d'un point ligne), « low » ;
// - gain 40 : +3,34 dBu, dans la fenêtre de 0 à +9 dBu, « ok », sans avertissement ;
// - gain 70 : +33,34 dBu demandés pour +22 dBu au plus, « clipping ».
async function walkStatuses(
  plateau: Plateau,
  line: VoiceLine,
  visit: (status: PortStatus, port: PortRef) => Promise<void>,
): Promise<void> {
  const port: PortRef = { device: line.input, port: 'out' };
  await plateau.selectDevice(line.input);
  await plateau.expectStatus(port, 'absent');
  await visit('absent', port);

  await plateau.aim(line.microphone, line.voice);
  await plateau.selectDevice(line.input);
  await plateau.expectStatus(port, 'low');
  await visit('low', port);

  await plateau.setNumber(plateau.param('gain'), 40);
  await plateau.expectStatus(port, 'ok');
  await visit('ok', port);

  await plateau.setNumber(plateau.param('gain'), 70);
  await plateau.expectStatus(port, 'clipping');
  await visit('clipping', port);
}

// Tracés d'un câble : motif de tirets de chaque forme dessinée, dans l'ordre du document.
async function dashPattern(cable: Locator): Promise<string> {
  return cable.evaluate((element) => {
    const shapes =
      element instanceof SVGGeometryElement
        ? [element]
        : [...element.querySelectorAll('path, line, polyline')];
    return shapes.map((shape) => getComputedStyle(shape).strokeDasharray).join(' | ');
  });
}

// Plusieurs états à faire défiler, une image à chaque fois : ces parcours sont plus longs.
test.describe.configure({ timeout: 60_000 });

test.describe('ports', () => {
  test("le nom accessible d'un port dit son libellé et son état, en toutes lettres", async ({
    page,
  }) => {
    const plateau = await openPlateau(page);
    const line = await buildVoiceLine(plateau);
    const seen: PortStatus[] = [];
    await walkStatuses(plateau, line, async (status, port) => {
      const element = plateau.port(port);
      // Libellé du catalogue : « Sortie ligne ».
      await expect(element).toHaveAccessibleName(/sortie ligne/i);
      await expect(element).toHaveAccessibleName(STATUS_WORDS[status]);
      // Et pas le mot d'un autre état.
      for (const other of ['absent', 'ok', 'low', 'clipping'] as const) {
        if (other !== status) {
          await expect(element).not.toHaveAccessibleName(STATUS_WORDS[other]);
        }
      }
      seen.push(status);
    });
    expect(seen).toEqual(['absent', 'low', 'ok', 'clipping']);
  });

  test('les deux ports d’un appareil ont des noms accessibles différents', async ({ page }) => {
    const plateau = await openPlateau(page);
    const input = await plateau.poseDevice('input-mic', { xM: 8, yM: 6 });
    await expect(plateau.port({ device: input, port: 'in' })).toHaveAccessibleName(/entrée micro/i);
    await expect(plateau.port({ device: input, port: 'out' })).toHaveAccessibleName(
      /sortie ligne/i,
    );
    // Un port libre le dit aussi par son attribut.
    await expect(plateau.port({ device: input, port: 'in' })).toHaveAttribute(
      'data-occupied',
      'false',
    );
  });

  test('ramené à deux tons, un port se dessine autrement dans chacun de ses états', async ({
    page,
  }) => {
    const plateau = await openPlateau(page);
    const line = await buildVoiceLine(plateau);
    const images = new Map<PortStatus, Buffer>();
    await walkStatuses(plateau, line, async (status, port) => {
      images.set(status, await twoToneClip(page, plateau.port(port)));
    });
    const statuses = [...images.keys()];
    expect(statuses).toEqual(['absent', 'low', 'ok', 'clipping']);
    for (const [index, first] of statuses.entries()) {
      for (const second of statuses.slice(index + 1)) {
        const same = images.get(first)?.equals(images.get(second) ?? Buffer.alloc(0)) ?? true;
        expect(same, `« ${first} » et « ${second} » ne diffèrent que par la couleur`).toBe(false);
      }
    }
  });

  test('la même image deux fois de suite : la comparaison à deux tons est stable', async ({
    page,
  }) => {
    const plateau = await openPlateau(page);
    const input = await plateau.poseDevice('input-mic', { xM: 8, yM: 6 });
    const port = plateau.port({ device: input, port: 'out' });
    const first = await twoToneClip(page, port);
    const second = await twoToneClip(page, port);
    expect(first.equals(second)).toBe(true);
  });

  test('un port en défaut porte une marque, la dit dans son nom, et l’inspecteur donne la phrase', async ({
    page,
  }) => {
    const plateau = await openPlateau(page);
    // Micro statique (48 V requis) sur une entrée micro dont le 48 V est coupé : défaut
    // « phantom-missing » sur la sortie du micro (PRD, section 4).
    const microphone = await plateau.poseDevice('mic-condenser-small', { xM: 4, yM: 3 });
    const input = await plateau.poseDevice('input-mic', { xM: 9, yM: 3 });
    await plateau.connect({ device: microphone, port: 'out' }, { device: input, port: 'in' });
    const port = plateau.port({ device: microphone, port: 'out' });
    await expect(port).toHaveAttribute('data-faults', 'phantom-missing');
    await expect(port).toHaveAccessibleName(/défaut/i);

    await plateau.selectDevice(microphone);
    await expect(page.getByTestId('inspector-faults')).toContainText(
      /alimentation fantôme absente/i,
    );

    await plateau.selectDevice(input);
    const faulty = await twoToneClip(page, port);
    // Le 48 V est mis : le défaut disparaît, le câble et l'état du signal ne changent pas.
    await plateau.click(plateau.param('phantom'));
    await expect(port).toHaveAttribute('data-faults', '');
    await expect(port).not.toHaveAccessibleName(/défaut/i);
    const sound = await twoToneClip(page, port);
    expect(faulty.equals(sound), 'la marque du défaut ne tient qu’à la couleur').toBe(false);

    await plateau.selectDevice(microphone);
    await expect(
      page.getByTestId('inspector-faults').filter({ hasText: /alimentation fantôme/i }),
    ).toHaveCount(0);
  });

  test('un port en avertissement porte une marque, la dit dans son nom, et l’inspecteur l’explique', async ({
    page,
  }) => {
    const plateau = await openPlateau(page);
    const line = await buildVoiceLine(plateau, { aim: true });
    const ref: PortRef = { device: line.input, port: 'out' };
    const port = plateau.port(ref);
    await plateau.selectDevice(line.input);
    // Gain 40 : +3,34 dBu de crête, dans la fenêtre de 0 à +9 dBu (calcul en tête de fichier).
    await plateau.setNumber(plateau.param('gain'), 40);
    await plateau.expectStatus(ref, 'ok');
    await expect(port).toHaveAttribute('data-warnings', '');
    await expect(port).not.toHaveAccessibleName(/avertissement/i);
    const calm = await twoToneClip(page, port);

    // Gain 50 : +13,34 dBu, au-dessus de +9 dBu et sous les +22 dBu de la sortie : toujours
    // « ok », avec l'avertissement « reduced-headroom ».
    await plateau.setNumber(plateau.param('gain'), 50);
    await expect(port).toHaveAttribute('data-warnings', 'reduced-headroom');
    await plateau.expectStatus(ref, 'ok');
    await expect(port).toHaveAccessibleName(/avertissement/i);
    const warned = await twoToneClip(page, port);
    expect(calm.equals(warned), 'la marque de l’avertissement ne tient qu’à la couleur').toBe(
      false,
    );
    // « Marge réduite » (D-028) : la réserve de niveau est entamée, sans écrêtage.
    await expect(page.getByTestId('inspector-faults')).toContainText(/marge|réserve/i);
  });
});

// Contrat, partie 9.3, point 23 : « Celui d'un port donne, dans cet ordre : le libellé du port, le
// libellé de l'appareil, l'état en un mot, "occupé" ou "libre", puis "défaut" ou "avertissement"
// s'il en porte. »
//
// Libellés du catalogue : « Micro dynamique chant » (port « Sortie micro »), « Micro statique à
// petite membrane » (port « Sortie micro »), « Entrée micro générique » (ports « Entrée micro » et
// « Sortie ligne »).
test.describe('nom accessible d’un port (contrat, partie 9.3, point 23)', () => {
  // Les morceaux attendus, dans l'ordre, séparés par ce que l'interface veut.
  function inOrder(...parts: string[]): RegExp {
    return new RegExp(parts.join('.*'), 'i');
  }

  test('port libre : libellé du port, libellé de l’appareil, état, « libre »', async ({ page }) => {
    const plateau = await openPlateau(page);
    const input = await plateau.poseDevice('input-mic', { xM: 8, yM: 6 });
    const entry = plateau.port({ device: input, port: 'in' });
    const exit = plateau.port({ device: input, port: 'out' });
    // « Entrée micro » puis « Entrée micro générique » : le libellé du port, puis celui de
    // l'appareil, qui commence par les mêmes mots.
    await expect(entry).toHaveAccessibleName(
      inOrder('Entrée micro', 'Entrée micro générique', 'absent', 'libre'),
    );
    await expect(exit).toHaveAccessibleName(
      inOrder('Sortie ligne', 'Entrée micro générique', 'absent', 'libre'),
    );
    for (const port of [entry, exit]) {
      await expect(port).not.toHaveAccessibleName(/occupé/i);
      await expect(port).not.toHaveAccessibleName(/défaut|avertissement/i);
    }
  });

  test('port relié : « occupé », et l’état suit le signal', async ({ page }) => {
    const plateau = await openPlateau(page);
    const line = await buildVoiceLine(plateau);
    const micOut = plateau.port({ device: line.microphone, port: 'out' });
    const entry = plateau.port({ device: line.input, port: 'in' });
    const exit = plateau.port({ device: line.input, port: 'out' });
    await expect(micOut).toHaveAccessibleName(
      inOrder('Sortie micro', 'Micro dynamique chant', 'absent', 'occupé'),
    );
    await expect(entry).toHaveAccessibleName(
      inOrder('Entrée micro', 'Entrée micro générique', 'absent', 'occupé'),
    );
    await expect(exit).toHaveAccessibleName(
      inOrder('Sortie ligne', 'Entrée micro générique', 'absent', 'libre'),
    );
    await expect(micOut).not.toHaveAccessibleName(/libre/i);
    await expect(exit).not.toHaveAccessibleName(/occupé/i);

    // Le micro vise la voix : un signal de niveau micro passe, « correct » (un point micro n'est
    // jamais « trop faible »).
    await plateau.aim(line.microphone, line.voice);
    await expect(micOut).toHaveAccessibleName(
      inOrder('Sortie micro', 'Micro dynamique chant', 'correct', 'occupé'),
    );
    await expect(micOut).not.toHaveAccessibleName(/absent/i);
  });

  test('port en défaut : « défaut » vient en dernier, après « occupé »', async ({ page }) => {
    const plateau = await openPlateau(page);
    // Micro statique sur une entrée dont le 48 V est coupé : défaut « phantom-missing ».
    const microphone = await plateau.poseDevice('mic-condenser-small', { xM: 4, yM: 3 });
    const input = await plateau.poseDevice('input-mic', { xM: 9, yM: 3 });
    await plateau.connect({ device: microphone, port: 'out' }, { device: input, port: 'in' });
    const port = plateau.port({ device: microphone, port: 'out' });
    await expect(port).toHaveAttribute('data-faults', 'phantom-missing');
    const status = (await port.getAttribute('data-status')) ?? '';
    const word = { absent: 'absent', ok: 'correct', low: 'faible', clipping: 'saturation' }[status];
    expect(word, `état inattendu : « ${status} »`).toBeDefined();
    await expect(port).toHaveAccessibleName(
      inOrder('Sortie micro', 'Micro statique à petite membrane', word ?? '', 'occupé', 'défaut'),
    );
    await expect(port).not.toHaveAccessibleName(/avertissement/i);
  });

  test('port en avertissement : « avertissement » vient en dernier, après « libre »', async ({
    page,
  }) => {
    const plateau = await openPlateau(page);
    const line = await buildVoiceLine(plateau, { aim: true });
    await plateau.selectDevice(line.input);
    // Gain 50 : +13,34 dBu, au-dessus de +9 dBu et sous +22 dBu : « ok », avec l'avertissement
    // « reduced-headroom » (calcul en tête de fichier).
    await plateau.setNumber(plateau.param('gain'), 50);
    const port = plateau.port({ device: line.input, port: 'out' });
    await expect(port).toHaveAttribute('data-warnings', 'reduced-headroom');
    await expect(port).toHaveAccessibleName(
      inOrder('Sortie ligne', 'Entrée micro générique', 'correct', 'libre', 'avertissement'),
    );
    await expect(port).not.toHaveAccessibleName(/défaut/i);
  });
});

// Tracé d'un câble : pour chaque forme dessinée, motif de tirets et épaisseur du trait.
async function strokeSignature(cable: Locator): Promise<string> {
  return cable.evaluate((element) => {
    const shapes =
      element instanceof SVGGeometryElement
        ? [element]
        : [...element.querySelectorAll('path, line, polyline')];
    return shapes
      .map((shape) => {
        const style = getComputedStyle(shape);
        return `${style.strokeDasharray} / ${style.strokeWidth}`;
      })
      .join(' | ');
  });
}

test.describe('câbles', () => {
  // Les quatre états atteignables au lot L2 sur un câble de ligne : absent, trop faible, correct,
  // saturation. Chacun doit se reconnaître sans la couleur : deux états qui auraient le même
  // tracé (mêmes tirets, même épaisseur) ne se distingueraient que par elle.
  test('les quatre états d’un câble de ligne ont quatre tracés différents', async ({ page }) => {
    const plateau = await openPlateau(page);
    const line = await buildAmplifiedLine(plateau);
    const cable = plateau.cable(line.lineCable);
    const traces = new Map<string, string>();
    await walkLineStatuses(plateau, line, async (status) => {
      traces.set(status, await strokeSignature(cable));
    });
    expect([...traces.keys()]).toEqual([...LINE_STATUSES]);
    for (const first of LINE_STATUSES) {
      for (const second of LINE_STATUSES) {
        if (first < second) {
          expect(
            traces.get(first),
            `« ${first} » et « ${second} » ont le même tracé : seule la couleur les distingue`,
          ).not.toBe(traces.get(second));
        }
      }
    }
  });

  test('le nom accessible d’un câble de ligne suit ses quatre états', async ({ page }) => {
    const plateau = await openPlateau(page);
    const line = await buildAmplifiedLine(plateau);
    const cable = plateau.cable(line.lineCable);
    await walkLineStatuses(plateau, line, async (status) => {
      await expect(cable).toHaveAccessibleName(STATUS_WORDS[status]);
      for (const other of LINE_STATUSES) {
        if (other !== status) {
          await expect(cable).not.toHaveAccessibleName(STATUS_WORDS[other]);
        }
      }
    });
  });

  test('le tracé du câble change avec l’état du signal, pas seulement sa couleur', async ({
    page,
  }) => {
    const plateau = await openPlateau(page);
    const line = await buildVoiceLine(plateau);
    const cable = plateau.cable(line.cable);
    await expect(cable).toHaveAttribute('data-status', 'absent');
    const silent = await dashPattern(cable);

    // Le micro vise la voix : un signal de niveau micro passe, état « ok » (un point micro n'est
    // jamais « trop faible »).
    await plateau.aim(line.microphone, line.voice);
    await expect(cable).toHaveAttribute('data-status', 'ok');
    const carrying = await dashPattern(cable);
    expect(carrying, 'même motif de tirets avec et sans signal').not.toBe(silent);
  });

  test('le nom accessible du câble dit ce qu’il est et l’état du signal', async ({ page }) => {
    const plateau = await openPlateau(page);
    const line = await buildVoiceLine(plateau);
    const cable = plateau.cable(line.cable);
    await expect(cable).toHaveAccessibleName(/xlr/i);
    await expect(cable).toHaveAccessibleName(STATUS_WORDS.absent);
    await plateau.aim(line.microphone, line.voice);
    await expect(cable).toHaveAttribute('data-status', 'ok');
    await expect(cable).toHaveAccessibleName(STATUS_WORDS.ok);
    await expect(cable).not.toHaveAccessibleName(STATUS_WORDS.absent);
  });

  test('sélectionné, le câble dit son état par un libellé, dans l’inspecteur', async ({ page }) => {
    const plateau = await openPlateau(page);
    const line = await buildVoiceLine(plateau, { aim: true });
    await plateau.selectCable(line.cable);
    await expect(plateau.inspector).toContainText(STATUS_WORDS.ok);
    await expect(page.getByTestId('inspector-title')).toContainText(/xlr/i);
  });
});

test.describe('sélection et focus', () => {
  test('la sélection d’un appareil se voit aussi sans la couleur', async ({ page }) => {
    const plateau = await openPlateau(page);
    const id = await plateau.poseDevice('input-mic', { xM: 8, yM: 6 });
    await page.keyboard.press('Escape');
    await expect(plateau.device(id)).not.toHaveAttribute('data-selected', 'true');
    const idle = await twoToneClip(page, plateau.device(id));
    await plateau.selectDevice(id);
    const selected = await twoToneClip(page, plateau.device(id));
    expect(idle.equals(selected), 'la sélection ne tient qu’à la couleur').toBe(false);
  });

  for (const target of ['device', 'port', 'cable'] as const) {
    test(`le focus au clavier se voit sur un élément du plan : ${target}`, async ({ page }) => {
      const plateau = await openPlateau(page);
      const line = await buildVoiceLine(plateau);
      await page.keyboard.press('Escape');
      const testId = {
        device: `device-${line.input}-main`,
        port: `port-${line.input}-out`,
        cable: `cable-${line.cable}`,
      }[target];
      const element = page.getByTestId(testId);
      await settle(page);
      const idle = await clip(page, element);
      await tabTo(page, testId);
      const focused = await clip(page, element);
      expect(idle.equals(focused), `aucun indicateur de focus sur « ${testId} »`).toBe(false);
    });
  }
});
