// Sauvegarde locale, export, import et nouveau plateau (contrat du lot L2, parties 4.2 et 4.6).
//
// « Sauvegarde locale : le document reçu du moteur est écrit dans le stockage du navigateur (clé
// labo-sono:document) après chaque action acceptée. À l'ouverture, il est relu [...]. Un document
// illisible ou refusé est écarté, un plateau neuf s'ouvre, et un message le dit. »
// « Export : fichier labo-sono-plateau.json, le document tel quel, indenté. »
// « Import : [...] Un refus laisse le plateau en place et affiche le motif. Un import s'annule par
// Ctrl + Z. »
//
// Lectures retenues, signalées au chef de projet :
// - la sauvegarde suit aussi une annulation et un rétablissement (sinon un rechargement ferait
//   revenir ce qui vient d'être annulé) ;
// - un fichier ou une sauvegarde que le contrôle de forme refuse (texte qui n'est pas du JSON,
//   autre format, autre version) est signalé avec le motif « invalid-document », celui que le
//   moteur donne à un document de format ou de version inattendus (contrat, partie 8.1, point 3) ;
// - la confirmation du nouveau plateau suit la convention de la référence : le premier clic arme
//   le bouton, qui affiche « Confirmer », le second exécute. Aucune boîte de dialogue du
//   navigateur.
import { readFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import {
  buildVoiceLine,
  DOCUMENT_FORMAT,
  DOCUMENT_KEYS,
  DOCUMENT_VERSION,
  EXPORT_FILE_NAME,
  openPlateau,
  PLAN,
  reloadPlateau,
  STORAGE_KEY,
} from './support/plateau';
import type { Plateau, StoredDocument } from './support/plateau';

// Document écrit à la main, à la forme du contrat (partie 2.2) : une entrée micro en (6 ; 5).
function handDocument(overrides: Partial<StoredDocument> = {}): StoredDocument {
  return {
    format: DOCUMENT_FORMAT,
    version: DOCUMENT_VERSION,
    plan: PLAN.id,
    seq: 1,
    installation: {
      devices: [{ id: 'd1', def: 'input-mic', params: {} }],
      cables: [],
      acousticSources: [],
      placements: [],
    },
    layout: { devices: { d1: { main: { xM: 6, yM: 5 } } }, sources: {} },
    probes: [],
    ...overrides,
  };
}

// Document de forme juste, mais que le moteur refuse : l'appareil est à 40 m, hors d'un plan de
// 16 m de large (motif « out-of-plan », contrat, partie 2.1).
const OUT_OF_PLAN = handDocument({
  layout: { devices: { d1: { main: { xM: 40, yM: 5 } } }, sources: {} },
});

// Micro en (2 ; 6) et entrée en (14 ; 6) : 12 m à couvrir, pour un câble de 5 m (motif
// « cable-too-short », contrat, partie 2.4). Le document est juste en tout sauf la longueur :
// « ends[i] reçoit l'extrémité i de la description du câble » (contrat, partie 2.3), et
// l'extrémité 0 du câble XLR est femelle (partie 7.2). Elle va donc sur la sortie du micro, une
// embase mâle, et l'extrémité 1, mâle, sur l'entrée, une embase femelle. Écrit dans l'autre sens,
// le document serait refusé pour ses branchements (« gender-mismatch »), contrôlés avant les
// longueurs.
const CABLE_TOO_SHORT = handDocument({
  seq: 3,
  installation: {
    devices: [
      { id: 'd1', def: 'mic-dynamic-vocal', params: {} },
      { id: 'd2', def: 'input-mic', params: {} },
    ],
    cables: [
      {
        id: 'c3',
        def: 'xlr3-mf',
        lengthM: 5,
        ends: [
          { device: 'd1', port: 'out' },
          { device: 'd2', port: 'in' },
        ],
      },
    ],
    acousticSources: [],
    placements: [],
  },
  layout: {
    devices: { d1: { main: { xM: 2, yM: 6 } }, d2: { main: { xM: 14, yM: 6 } } },
    sources: {},
  },
});

// Fichiers refusés avant le moteur, par le contrôle de forme.
const MALFORMED_FILES = [
  { name: "n'est pas du JSON", text: 'ceci est un texte, pas un plateau' },
  { name: 'est un JSON sans rapport', text: JSON.stringify({ titre: 'liste de courses' }) },
  {
    name: 'porte un autre nom de format',
    text: JSON.stringify(handDocument({ format: 'autre-format' })),
  },
  {
    name: 'porte une version inconnue',
    text: JSON.stringify(handDocument({ version: DOCUMENT_VERSION + 1 })),
  },
  { name: 'est vide', text: '' },
] as const;

async function importText(page: Page, text: string, name = 'plateau.json'): Promise<void> {
  await page.getByTestId('import-file').setInputFiles({
    name,
    mimeType: 'application/json',
    buffer: Buffer.from(text, 'utf8'),
  });
}

async function exportText(page: Page): Promise<{ name: string; text: string }> {
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.getByTestId('export-document').click(),
  ]);
  return { name: download.suggestedFilename(), text: readFileSync(await download.path(), 'utf8') };
}

// Remplace la sauvegarde par un texte donné, puis recharge la page.
async function reopenWith(plateau: Plateau, text: string): Promise<Plateau> {
  await plateau.page.evaluate(
    ([key, value]) => {
      localStorage.setItem(key, value);
    },
    [STORAGE_KEY, text] as const,
  );
  return reloadPlateau(plateau);
}

// Motif d'un document refusé pour sa forme (contrat, partie 8.1, point 3).
const INVALID_DOCUMENT = 'invalid-document';

// Micro en (4 ; 3) et entrée en (7 ; 3) : 3 m à couvrir. Le câble de 4 m suffirait, mais le câble
// XLR n'existe qu'en 1 ; 2,5 ; 5 ; 10 ; 15 ; 20 et 30 m (contrat, partie 7.2) : « invalid-value »
// (partie 8.1, point 7). Les extrémités sont dans le sens du câble, comme ci-dessus : seule la
// longueur est en cause.
const LENGTH_OUT_OF_LIST = handDocument({
  seq: 3,
  installation: {
    devices: [
      { id: 'd1', def: 'mic-dynamic-vocal', params: {} },
      { id: 'd2', def: 'input-mic', params: {} },
    ],
    cables: [
      {
        id: 'c3',
        def: 'xlr3-mf',
        lengthM: 4,
        ends: [
          { device: 'd1', port: 'out' },
          { device: 'd2', port: 'in' },
        ],
      },
    ],
    acousticSources: [],
    placements: [],
  },
  layout: {
    devices: { d1: { main: { xM: 4, yM: 3 } }, d2: { main: { xM: 7, yM: 3 } } },
    sources: {},
  },
});

// Documents de forme juste que le moteur refuse, avec le motif attendu (contrat, parties 2.1 et
// 8.1, points 3 et 7). Ordre des contrôles : forme, références, valeurs, positions, branchements,
// longueurs.
const REFUSED_DOCUMENTS: { name: string; document: StoredDocument; code: string }[] = [
  { name: 'un appareil hors du plan', document: OUT_OF_PLAN, code: 'out-of-plan' },
  { name: 'un câble trop court', document: CABLE_TOO_SHORT, code: 'cable-too-short' },
  {
    name: 'une longueur de câble hors de la liste du modèle',
    document: LENGTH_OUT_OF_LIST,
    code: 'invalid-value',
  },
  {
    name: 'un modèle absent du catalogue',
    document: handDocument({
      installation: {
        devices: [{ id: 'd1', def: 'appareil-inconnu', params: {} }],
        cables: [],
        acousticSources: [],
        placements: [],
      },
    }),
    code: 'unknown-reference',
  },
  {
    name: 'un plan inconnu',
    document: handDocument({ plan: 'plan-inconnu' }),
    code: 'unknown-reference',
  },
  {
    // « seq » est le dernier numéro attribué : 0 ne couvre pas « d1 ».
    name: 'un compteur trop bas',
    document: handDocument({ seq: 0 }),
    code: INVALID_DOCUMENT,
  },
  {
    name: 'un appareil sans position',
    document: handDocument({ layout: { devices: {}, sources: {} } }),
    code: INVALID_DOCUMENT,
  },
  {
    name: 'une position sans objet',
    document: handDocument({
      layout: {
        devices: { d1: { main: { xM: 6, yM: 5 } } },
        sources: { s7: { xM: 2, yM: 2 } },
      },
    }),
    code: INVALID_DOCUMENT,
  },
  {
    name: 'un identifiant en double',
    document: handDocument({
      seq: 2,
      installation: {
        devices: [
          { id: 'd1', def: 'input-mic', params: {} },
          { id: 'd1', def: 'amp-2ch', params: {} },
        ],
        cables: [],
        acousticSources: [],
        placements: [],
      },
    }),
    code: INVALID_DOCUMENT,
  },
];

test.describe('sauvegarde locale', () => {
  test('une action acceptée est écrite sous la clé du contrat, à la forme du document', async ({
    page,
  }) => {
    const plateau = await openPlateau(page);
    const id = await plateau.poseDevice('input-mic', { xM: 6, yM: 5 });
    expect(id).toBe('d1');

    await expect.poll(() => plateau.stored((d) => d.seq)).toBe(1);
    const stored = await plateau.storedDocument();
    expect(Object.keys(stored ?? {}).sort()).toEqual([...DOCUMENT_KEYS]);
    expect(stored).toMatchObject({
      format: DOCUMENT_FORMAT,
      version: DOCUMENT_VERSION,
      plan: PLAN.id,
      seq: 1,
      layout: { devices: { d1: { main: { xM: 6, yM: 5 } } }, sources: {} },
      probes: [],
    });
    expect(stored?.installation.devices.map((device) => [device.id, device.def])).toEqual([
      ['d1', 'input-mic'],
    ]);
  });

  test('le plateau est relu après un rechargement : appareils, câble, visée, sonde et réglage', async ({
    page,
  }) => {
    const first = await openPlateau(page);
    const line = await buildVoiceLine(first, { aim: true });
    const probe = await first.addProbe(line.cable);
    await first.selectSource(line.voice);
    await first.choose(page.getByTestId('inspector-effort'), 'high');
    await first.selectDevice(line.input);
    await first.setNumber(first.param('gain'), 35);
    await expect
      .poll(() => first.stored((d) => d.installation.devices.map((device) => device.params.gain)))
      .toContain(35);
    const before = await first.storedDocument();

    const plateau = await reloadPlateau(first);
    await expect(plateau.source(line.voice)).toHaveAttribute('data-effort', 'high');
    await expect(plateau.device(line.microphone)).toHaveAttribute('data-def', 'mic-dynamic-vocal');
    await expect(plateau.device(line.input)).toHaveAttribute('data-def', 'input-mic');
    await expect(plateau.cable(line.cable)).toHaveAttribute('data-length', '5');
    await expect(page.getByTestId(`aim-${line.microphone}`)).toBeVisible();
    await expect(plateau.probe(probe)).toBeVisible();
    // L'état est recalculé par le moteur : -29,66 dBu de crête sur le câble du micro (voix forte à
    // 0,10 m, calcul détaillé dans plateau-sonde.spec.ts).
    await plateau.expectLevel(page.getByTestId(`probe-${probe}-peak`), -29.66, 'dBu');
    await plateau.expectStatus({ device: line.input, port: 'out' }, 'ok');
    // Le document sauvegardé est le même qu'avant le rechargement.
    expect(await plateau.storedDocument()).toEqual(before);
  });

  test("après un rechargement, l'historique repart de zéro et les identifiants continuent", async ({
    page,
  }) => {
    const first = await openPlateau(page);
    const line = await buildVoiceLine(first);
    await expect.poll(() => first.stored((d) => d.seq)).toBe(4);

    const plateau = await reloadPlateau(first);
    await expect(plateau.cable(line.cable)).toBeVisible();
    await expect(plateau.undo).toBeDisabled();
    await expect(plateau.redo).toBeDisabled();
    // s1, d2, d3, c4 sont pris : le compteur du document donne d5.
    expect(await plateau.poseDevice('amp-2ch', { xM: 8, yM: 8 })).toBe('d5');
  });

  test('une annulation est sauvegardée elle aussi', async ({ page }) => {
    const first = await openPlateau(page);
    const kept = await first.poseDevice('input-mic', { xM: 6, yM: 5 });
    const undone = await first.poseDevice('amp-2ch', { xM: 10, yM: 5 });
    await first.click(first.undo);
    await expect(first.device(undone)).toBeHidden();

    const plateau = await reloadPlateau(first);
    await expect(plateau.device(kept)).toBeVisible();
    await expect(plateau.device(undone)).toBeHidden();
  });

  test('un refus ne change pas la sauvegarde', async ({ page }) => {
    const plateau = await openPlateau(page);
    const amp = await plateau.poseDevice('amp-2ch', { xM: 6, yM: 6 });
    const input = await plateau.poseDevice('input-mic', { xM: 10, yM: 6 });
    await expect.poll(() => plateau.stored((d) => d.seq)).toBe(2);
    const before = await plateau.storedText();
    // Sortie speakON d'ampli vers entrée XLR : aucun câble du catalogue ne les relie.
    await plateau.link({ device: amp, port: 'out-1' }, { device: input, port: 'in' });
    await plateau.expectRefusal('no-cable-fits');
    expect(await plateau.storedText()).toBe(before);
  });

  test('ni le zoom ni la sélection ne sont sauvegardés', async ({ page }) => {
    const first = await openPlateau(page);
    const id = await first.poseDevice('input-mic', { xM: 6, yM: 5 });
    await expect.poll(() => first.stored((d) => d.seq)).toBe(1);
    const before = await first.storedText();

    await first.selectDevice(id);
    const zoomBefore = (await first.plan.getAttribute('data-zoom')) ?? '';
    await page.getByTestId('zoom-in').click();
    await expect(first.plan).not.toHaveAttribute('data-zoom', zoomBefore);
    // Ni l'un ni l'autre n'est une action : la sauvegarde n'a pas bougé.
    expect(await first.storedText()).toBe(before);
    expect(Object.keys((await first.storedDocument()) ?? {}).sort()).toEqual([...DOCUMENT_KEYS]);

    const plateau = await reloadPlateau(first);
    await expect(plateau.device(id)).toBeVisible();
    await expect(plateau.inspector).toHaveAttribute('data-kind', 'none');
    await expect(plateau.device(id)).not.toHaveAttribute('data-selected', 'true');
  });

  // Une sauvegarde vide n'est pas dans la liste : une clé vide peut se lire comme une absence de
  // sauvegarde, et le contrat ne tranche pas.
  for (const file of MALFORMED_FILES.filter((candidate) => candidate.text !== '')) {
    test(`une sauvegarde qui ${file.name} est écartée : plateau neuf, et un message le dit`, async ({
      page,
    }) => {
      const pageErrors: string[] = [];
      page.on('pageerror', (error) => pageErrors.push(error.message));
      const plateau = await reopenWith(await openPlateau(page), file.text);

      await plateau.expectRefusal(INVALID_DOCUMENT);
      expect(await plateau.objectIds('device')).toEqual([]);
      await expect(plateau.undo).toBeDisabled();
      // Le plateau neuf est utilisable : la première pose porte le premier identifiant.
      expect(await plateau.poseDevice('input-mic', { xM: 6, yM: 5 })).toBe('d1');
      expect(pageErrors).toEqual([]);
    });
  }

  test('une sauvegarde que le moteur refuse est écartée, avec le motif du moteur', async ({
    page,
  }) => {
    const plateau = await reopenWith(await openPlateau(page), JSON.stringify(OUT_OF_PLAN));
    await plateau.expectRefusal('out-of-plan');
    expect(await plateau.objectIds('device')).toEqual([]);
    expect(await plateau.poseDevice('input-mic', { xM: 6, yM: 5 })).toBe('d1');
  });

  test('une sauvegarde valide écrite à la main est relue telle quelle', async ({ page }) => {
    const plateau = await reopenWith(await openPlateau(page), JSON.stringify(handDocument()));
    await expect(plateau.device('d1')).toHaveAttribute('data-def', 'input-mic');
    await expect(plateau.toast).toBeHidden();
    // Position lue : (6 ; 5), à 0,5 m près (le symbole est centré sur sa position).
    const at = await plateau.planPoint(await plateau.center(plateau.device('d1')));
    expect(Math.hypot(at.xM - 6, at.yM - 5)).toBeLessThan(1.5);
  });
});

test.describe('export', () => {
  test('le fichier exporté porte le nom du contrat et contient le document, indenté', async ({
    page,
  }) => {
    const plateau = await openPlateau(page);
    await buildVoiceLine(plateau, { aim: true });
    await expect.poll(() => plateau.stored((d) => d.installation.placements.length)).toBe(1);

    const exported = await exportText(page);
    expect(exported.name).toBe(EXPORT_FILE_NAME);
    // Le document tel quel : le même que celui de la sauvegarde locale.
    expect(JSON.parse(exported.text)).toEqual(await plateau.storedDocument());
    // Indenté : une clé par ligne, en retrait.
    expect(exported.text).toMatch(/^\{\r?\n[ \t]+"/);
    expect(exported.text.split('\n').length).toBeGreaterThan(20);
  });

  test("l'export d'un plateau vide est un document valide du plan", async ({ page }) => {
    await openPlateau(page);
    const exported = await exportText(page);
    const document = JSON.parse(exported.text) as StoredDocument;
    expect(Object.keys(document).sort()).toEqual([...DOCUMENT_KEYS]);
    expect(document).toMatchObject({
      format: DOCUMENT_FORMAT,
      version: DOCUMENT_VERSION,
      plan: PLAN.id,
      installation: { devices: [], cables: [], acousticSources: [], placements: [] },
      layout: { devices: {}, sources: {} },
      probes: [],
    });
  });

  test("l'export ne contient ni le zoom ni la sélection, et ne change pas le plateau", async ({
    page,
  }) => {
    const plateau = await openPlateau(page);
    const id = await plateau.poseDevice('input-mic', { xM: 6, yM: 5 });
    await plateau.selectDevice(id);
    await page.getByTestId('zoom-in').click();
    const exported = await exportText(page);
    expect(Object.keys(JSON.parse(exported.text) as object).sort()).toEqual([...DOCUMENT_KEYS]);
    expect(exported.text).not.toMatch(/zoom|select/i);
    await expect(plateau.device(id)).toHaveAttribute('data-selected', 'true');
  });
});

test.describe('import', () => {
  test('un plateau exporté, puis importé sur un plateau neuf, est retrouvé à l’identique', async ({
    page,
  }) => {
    const plateau = await openPlateau(page);
    const line = await buildVoiceLine(plateau, { aim: true });
    const probe = await plateau.addProbe(line.cable);
    await expect.poll(() => plateau.stored((d) => d.probes.length)).toBe(1);
    const exported = await exportText(page);
    const original = JSON.parse(exported.text) as StoredDocument;

    // Nouveau plateau : premier clic, puis confirmation.
    await page.getByTestId('new-document').click();
    await page.getByTestId('new-document').click();
    await expect(plateau.device(line.input)).toBeHidden();

    await importText(page, exported.text, EXPORT_FILE_NAME);
    await expect(plateau.device(line.microphone)).toHaveAttribute('data-def', 'mic-dynamic-vocal');
    await expect(plateau.cable(line.cable)).toHaveAttribute('data-def', 'xlr3-mf');
    await expect(page.getByTestId(`aim-${line.microphone}`)).toBeVisible();
    await expect(plateau.probe(probe)).toBeVisible();
    await expect.poll(() => plateau.storedDocument()).toEqual(original);
  });

  test('le bouton « Importer » ouvre le choix d’un fichier', async ({ page }) => {
    const plateau = await openPlateau(page);
    const [chooser] = await Promise.all([
      page.waitForEvent('filechooser'),
      page.getByTestId('import-document').click(),
    ]);
    expect(chooser.isMultiple()).toBe(false);
    await chooser.setFiles({
      name: 'plateau.json',
      mimeType: 'application/json',
      buffer: Buffer.from(JSON.stringify(handDocument()), 'utf8'),
    });
    await expect(plateau.device('d1')).toHaveAttribute('data-def', 'input-mic');
  });

  test("l'import remplace le plateau en place, et s'annule par Ctrl + Z", async ({ page }) => {
    const plateau = await openPlateau(page);
    await plateau.poseDevice('amp-2ch', { xM: 10, yM: 8 });
    await expect(plateau.device('d1')).toHaveAttribute('data-def', 'amp-2ch');

    await importText(page, JSON.stringify(handDocument()));
    await expect(plateau.device('d1')).toHaveAttribute('data-def', 'input-mic');
    await expect.poll(() => plateau.devicePosition('d1')).toEqual({ xM: 6, yM: 5 });

    await page.keyboard.press('Control+z');
    await expect(plateau.device('d1')).toHaveAttribute('data-def', 'amp-2ch');
    await expect.poll(() => plateau.devicePosition('d1')).toEqual({ xM: 10, yM: 8 });
    await page.keyboard.press('Control+y');
    await expect(plateau.device('d1')).toHaveAttribute('data-def', 'input-mic');
  });

  for (const file of MALFORMED_FILES) {
    test(`un fichier qui ${file.name} est refusé : le plateau reste en place, un message le dit`, async ({
      page,
    }) => {
      const pageErrors: string[] = [];
      page.on('pageerror', (error) => pageErrors.push(error.message));
      const plateau = await openPlateau(page);
      const id = await plateau.poseDevice('amp-2ch', { xM: 10, yM: 8 });
      await expect.poll(() => plateau.stored((d) => d.seq)).toBe(1);
      const before = await plateau.storedText();

      await importText(page, file.text, 'fichier.json');
      await plateau.expectRefusal(INVALID_DOCUMENT);
      await expect(plateau.device(id)).toHaveAttribute('data-def', 'amp-2ch');
      expect(await plateau.storedText()).toBe(before);
      // Rien de plus à annuler que la pose.
      await plateau.click(plateau.undo);
      await expect(plateau.undo).toBeDisabled();
      expect(pageErrors).toEqual([]);
    });
  }

  for (const refused of REFUSED_DOCUMENTS) {
    test(`un document refusé par le moteur (${refused.name}) laisse le plateau en place et affiche le motif`, async ({
      page,
    }) => {
      const plateau = await openPlateau(page);
      const id = await plateau.poseDevice('amp-2ch', { xM: 10, yM: 8 });
      await expect.poll(() => plateau.stored((d) => d.seq)).toBe(1);
      const before = await plateau.storedText();

      await importText(page, JSON.stringify(refused.document));
      await plateau.expectRefusal(refused.code);
      await expect(plateau.device(id)).toHaveAttribute('data-def', 'amp-2ch');
      expect(await plateau.storedText()).toBe(before);
    });
  }

  test('après un refus, le même champ accepte un fichier valide', async ({ page }) => {
    const plateau = await openPlateau(page);
    await importText(page, 'ceci est un texte, pas un plateau');
    await plateau.expectRefusal(INVALID_DOCUMENT);
    await importText(page, JSON.stringify(handDocument()));
    await expect(plateau.device('d1')).toHaveAttribute('data-def', 'input-mic');
  });

  test('le même fichier refusé deux fois de suite est signalé deux fois', async ({ page }) => {
    const plateau = await openPlateau(page);
    await importText(page, JSON.stringify(OUT_OF_PLAN));
    await plateau.expectRefusal('out-of-plan');
    // Une action acceptée entre les deux : le second refus est bien un nouveau message.
    const id = await plateau.poseDevice('input-mic', { xM: 6, yM: 5 });
    await importText(page, JSON.stringify(OUT_OF_PLAN));
    await plateau.expectRefusal('out-of-plan');
    await expect(plateau.device(id)).toBeVisible();
  });
});

test.describe('nouveau plateau', () => {
  test('sur un plateau vide, rien à confirmer et rien à annuler', async ({ page }) => {
    const plateau = await openPlateau(page);
    const button = page.getByTestId('new-document');
    await expect(button).toBeEnabled();
    await button.click();
    await expect(button).not.toContainText(/confirmer/i);
    await expect(plateau.undo).toBeDisabled();
    expect(await plateau.poseDevice('input-mic', { xM: 6, yM: 5 })).toBe('d1');
  });

  test('sur un plateau garni, le premier clic demande confirmation et ne retire rien', async ({
    page,
  }) => {
    const dialogs: string[] = [];
    page.on('dialog', (dialog) => {
      dialogs.push(dialog.type());
      void dialog.dismiss();
    });
    const plateau = await openPlateau(page);
    const id = await plateau.poseDevice('input-mic', { xM: 6, yM: 5 });
    await expect.poll(() => plateau.stored((d) => d.seq)).toBe(1);
    const before = await plateau.storedText();

    const button = page.getByTestId('new-document');
    await expect(button).not.toContainText(/confirmer/i);
    await button.click();
    await expect(button).toContainText(/confirmer/i);
    await expect(plateau.device(id)).toBeVisible();
    expect(await plateau.storedText()).toBe(before);
    // La demande est dans la page : aucune boîte de dialogue du navigateur.
    expect(dialogs).toEqual([]);
  });

  test('le second clic vide le plateau, sur le même plan', async ({ page }) => {
    const plateau = await openPlateau(page);
    const line = await buildVoiceLine(plateau, { aim: true });
    const button = page.getByTestId('new-document');
    await button.click();
    await button.click();

    await expect(plateau.device(line.microphone)).toBeHidden();
    await expect(plateau.device(line.input)).toBeHidden();
    await expect(plateau.source(line.voice)).toBeHidden();
    await expect(plateau.cable(line.cable)).toBeHidden();
    await expect(plateau.plan).toHaveAttribute('data-plan', PLAN.id);
    await expect(plateau.inspector).toHaveAttribute('data-kind', 'none');
    await expect(button).not.toContainText(/confirmer/i);
    await expect
      .poll(() =>
        plateau.stored((d) => [
          d.plan,
          d.installation.devices.length,
          d.installation.cables.length,
          d.installation.acousticSources.length,
          d.installation.placements.length,
          Object.keys(d.layout.devices).length,
          Object.keys(d.layout.sources).length,
        ]),
      )
      .toEqual([PLAN.id, 0, 0, 0, 0, 0, 0]);
  });

  test("un nouveau plateau s'annule comme une autre action", async ({ page }) => {
    const plateau = await openPlateau(page);
    const line = await buildVoiceLine(plateau);
    const button = page.getByTestId('new-document');
    await button.click();
    await button.click();
    await expect(plateau.cable(line.cable)).toBeHidden();

    await page.keyboard.press('Control+z');
    await expect(plateau.cable(line.cable)).toHaveAttribute('data-length', '5');
    await expect(plateau.device(line.microphone)).toBeVisible();
    await expect(plateau.source(line.voice)).toBeVisible();
  });

  test('après un rechargement, le plateau vidé reste vide', async ({ page }) => {
    const first = await openPlateau(page);
    await first.poseDevice('input-mic', { xM: 6, yM: 5 });
    await page.getByTestId('new-document').click();
    await page.getByTestId('new-document').click();
    await expect(first.device('d1')).toBeHidden();

    const plateau = await reloadPlateau(first);
    expect(await plateau.objectIds('device')).toEqual([]);
    await expect(plateau.toast).toBeHidden();
  });
});
