// Sauvegarde locale, export, import et nouveau plateau (contrat du lot L2, parties 4.2 et 4.6 ;
// partie 9.3, points 13, 14 et 16, qui priment : la sauvegarde est dans IndexedDB, base
// « labo-sono », magasin « state », clé « document », et non plus dans le stockage simple).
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
  releaseEngineWorker,
  sentToEngineWorker,
  setEngineWorkerMode,
  watchEngineWorker,
} from './support/engine-worker';
import {
  buildVoiceLine,
  DOCUMENT_FORMAT,
  DOCUMENT_KEYS,
  DOCUMENT_VERSION,
  EXPORT_FILE_NAME,
  openPlateau,
  PLAN,
  legacyStoredText,
  LEGACY_STORAGE_KEY,
  reloadPlateau,
  SAVE_DB,
  writeSavedText,
} from './support/plateau';
import type { Plateau, StoredDocument } from './support/plateau';
import {
  failFirstReadAfterReload,
  refuseWrites,
  storageCounts,
  watchStorage,
} from './support/storage-faults';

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

// Remplace la sauvegarde par un texte donné (null : la retire), puis recharge la page. On attend
// d'abord que l'application ait fini d'écrire la sienne, pour qu'elle ne recouvre pas le texte.
async function reopenWith(plateau: Plateau, text: string | null): Promise<Plateau> {
  await plateau.expectSaveState('saved');
  await writeSavedText(plateau.page, text);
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

  // Une sauvegarde vide n'est pas dans la liste : elle vaut absence de sauvegarde, sans message
  // (contrat, partie 9.2, point 9 ; voir plus bas).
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

// ---------------------------------------------------------------------------------------------
// Partie 9.3, points 13 et 14 : sauvegarde dans IndexedDB et état de la sauvegarde
// ---------------------------------------------------------------------------------------------

test.describe('sauvegarde dans IndexedDB (contrat, partie 9.3, point 13)', () => {
  test('le document est écrit dans la base « labo-sono », version 1, magasin « state », clé « document », en texte JSON', async ({
    page,
  }) => {
    const plateau = await openPlateau(page);
    expect(await plateau.poseDevice('input-mic', { xM: 6, yM: 5 })).toBe('d1');
    await plateau.expectSaveState('saved');

    // La base et son magasin, lus sans passer par les outils du parcours.
    const found = await page.evaluate(async ({ name, store, key }) => {
      const known = (await indexedDB.databases()).find((entry) => entry.name === name);
      if (known === undefined) {
        return { version: null, stores: [], kind: 'base absente', value: null };
      }
      const db = await new Promise<IDBDatabase>((resolve, reject) => {
        const request = indexedDB.open(name);
        request.onsuccess = () => {
          resolve(request.result);
        };
        request.onerror = () => {
          reject(new Error(String(request.error)));
        };
      });
      const stores = [...db.objectStoreNames];
      const value = stores.includes(store)
        ? await new Promise<unknown>((resolve, reject) => {
            const request = db.transaction(store, 'readonly').objectStore(store).get(key);
            request.onsuccess = () => {
              resolve(request.result);
            };
            request.onerror = () => {
              reject(new Error(String(request.error)));
            };
          })
        : undefined;
      db.close();
      return {
        version: known.version ?? null,
        stores,
        kind: typeof value,
        value: typeof value === 'string' ? value : null,
      };
    }, SAVE_DB);

    expect(found.version).toBe(SAVE_DB.version);
    expect(found.stores).toContain(SAVE_DB.store);
    // La valeur est un texte, celui de JSON.stringify(document) : sans retrait ni saut de ligne.
    expect(found.kind).toBe('string');
    const text = found.value ?? '';
    const document = JSON.parse(text) as StoredDocument;
    expect(text).toBe(JSON.stringify(document));
    expect(Object.keys(document).sort()).toEqual([...DOCUMENT_KEYS]);
    expect(document.seq).toBe(1);
    expect(document.installation.devices).toEqual([{ id: 'd1', def: 'input-mic', params: {} }]);
    expect(document.layout.devices).toEqual({ d1: { main: { xM: 6, yM: 5 } } });
  });

  test('plus rien n’est écrit sous la clé « labo-sono:document » du stockage simple', async ({
    page,
  }) => {
    const plateau = await openPlateau(page);
    await plateau.expectSaveState('saved');
    expect(await legacyStoredText(page)).toBeNull();
    // Action acceptée, annulation, rétablissement : toujours rien.
    await plateau.poseDevice('input-mic', { xM: 6, yM: 5 });
    await plateau.click(plateau.undo);
    await plateau.click(plateau.redo);
    await expect.poll(() => plateau.stored((d) => d.installation.devices.length)).toBe(1);
    await plateau.expectSaveState('saved');
    expect(await legacyStoredText(page)).toBeNull();
    // Ni après un rechargement.
    await reloadPlateau(plateau);
    expect(await legacyStoredText(page)).toBeNull();
    expect(
      await page.evaluate(() => Object.keys(localStorage).filter((key) => key.includes(':'))),
      `clé attendue absente : ${LEGACY_STORAGE_KEY}`,
    ).not.toContain(LEGACY_STORAGE_KEY);
  });

  // La préférence de thème reste où le lot L0 l'a mise (point 13, dernière phrase) : un plateau
  // écrit dans l'ancien stockage n'est, lui, plus relu.
  test('un plateau resté sous l’ancienne clé du stockage simple n’est pas relu', async ({
    page,
  }) => {
    const first = await openPlateau(page);
    await first.expectSaveState('saved');
    await page.evaluate(
      ([key, value]) => {
        localStorage.setItem(key, value);
      },
      [LEGACY_STORAGE_KEY, JSON.stringify(handDocument())] as const,
    );
    const plateau = await reloadPlateau(first);
    expect(await plateau.objectIds('device')).toEqual([]);
    await expect(plateau.toast).toBeHidden();
  });

  // Partie 9.2, point 9 : « une sauvegarde vide (aucun texte) vaut absence de sauvegarde, sans
  // message » ; point 13 : « texte vide ou clé absente sans message ».
  test('première visite, aucune sauvegarde : plateau neuf, sans message', async ({ page }) => {
    const pageErrors: string[] = [];
    page.on('pageerror', (error) => pageErrors.push(error.message));
    const plateau = await openPlateau(page);
    await plateau.expectSaveState('saved');
    await expect(plateau.toast).toBeHidden();
    expect(await plateau.objectIds('device')).toEqual([]);
    expect(pageErrors).toEqual([]);
  });

  for (const saved of [
    { name: 'clé absente', text: null },
    { name: 'texte vide', text: '' },
  ]) {
    test(`sauvegarde sans contenu (${saved.name}) : plateau neuf, sans message`, async ({
      page,
    }) => {
      const pageErrors: string[] = [];
      page.on('pageerror', (error) => pageErrors.push(error.message));
      const first = await openPlateau(page);
      await first.poseDevice('input-mic', { xM: 6, yM: 5 });
      const plateau = await reopenWith(first, saved.text);

      expect(await plateau.objectIds('device')).toEqual([]);
      await plateau.expectSaveState('saved');
      await expect(plateau.toast).toBeHidden();
      await expect(plateau.undo).toBeDisabled();
      // Plateau neuf et utilisable : la première pose porte le premier identifiant.
      expect(await plateau.poseDevice('amp-2ch', { xM: 6, yM: 5 })).toBe('d1');
      expect(pageErrors).toEqual([]);
    });
  }
});

// États de « data-save » vus depuis la dernière lecture : un observateur note chaque changement de
// l'attribut sur le conteneur « plateau ».
async function watchSaveStates(page: Page): Promise<void> {
  await page.evaluate(() => {
    const container = document.querySelector('[data-testid="plateau"]');
    if (container === null) {
      throw new Error('conteneur « plateau » introuvable');
    }
    const seen: string[] = [];
    Reflect.set(window, 'laboSonoSaveStates', seen);
    new MutationObserver(() => {
      seen.push(container.getAttribute('data-save') ?? 'attribut absent');
    }).observe(container, { attributes: true, attributeFilter: ['data-save'] });
  });
}

async function seenSaveStates(page: Page): Promise<string[]> {
  return page.evaluate(
    () => (Reflect.get(window, 'laboSonoSaveStates') as string[] | undefined) ?? [],
  );
}

test.describe('état de la sauvegarde : « data-save » (contrat, partie 9.3, point 14)', () => {
  test('« saved » à l’ouverture, puis « pending » et « saved » à chaque action acceptée', async ({
    page,
  }) => {
    const plateau = await openPlateau(page);
    await plateau.expectSaveState('saved');
    await watchSaveStates(page);

    await plateau.poseDevice('input-mic', { xM: 6, yM: 5 });
    await expect.poll(() => plateau.stored((d) => d.seq)).toBe(1);
    await plateau.expectSaveState('saved');
    // Le document présent a changé avant d'être écrit : « pending », puis « saved ». Jamais
    // « failed ».
    const seen = await seenSaveStates(page);
    expect(seen).toContain('pending');
    expect(seen.at(-1)).toBe('saved');
    expect(seen).not.toContain('failed');
    expect(seen.every((state) => ['pending', 'saved'].includes(state))).toBe(true);
  });

  test('« saved » veut dire écrit : le texte sauvegardé est celui du document présent', async ({
    page,
  }) => {
    const plateau = await openPlateau(page);
    const id = await plateau.poseDevice('input-mic', { xM: 6, yM: 5 });
    await plateau.selectDevice(id);
    await plateau.setNumber(plateau.param('gain'), 12);
    await expect(plateau.undo).toBeEnabled();
    await expect
      .poll(async () => {
        // Lu seulement quand l'état dit « saved » : la sauvegarde doit alors déjà porter le gain.
        await plateau.expectSaveState('saved');
        return plateau.stored((d) => d.installation.devices[0]?.params.gain);
      })
      .toBe(12);
  });

  // Base inutilisable ou écriture impossible, injectées avant les scripts de la page.
  const BROKEN_STORAGE: { name: string; install: (page: Page) => Promise<unknown> }[] = [
    {
      name: 'l’ouverture de la base lève une exception',
      install: (page) =>
        page.addInitScript(() => {
          IDBFactory.prototype.open = function refused(): IDBOpenDBRequest {
            throw new DOMException('Base indisponible (parcours).', 'SecurityError');
          };
        }),
    },
    {
      name: 'l’ouverture de la base échoue (événement « error »)',
      install: (page) =>
        page.addInitScript(() => {
          IDBFactory.prototype.open = function failing(): IDBOpenDBRequest {
            const request = new EventTarget();
            Object.assign(request, {
              error: new DOMException('Base indisponible (parcours).', 'UnknownError'),
              result: undefined,
              readyState: 'done',
              source: null,
              transaction: null,
              onerror: null,
              onsuccess: null,
              onupgradeneeded: null,
              onblocked: null,
            });
            setTimeout(() => {
              const event = new Event('error');
              request.dispatchEvent(event);
              const handler: unknown = Reflect.get(request, 'onerror');
              if (typeof handler === 'function') {
                Reflect.apply(handler, request, [event]);
              }
            }, 0);
            return request as unknown as IDBOpenDBRequest;
          };
        }),
    },
    {
      name: 'chaque écriture échoue',
      install: (page) =>
        page.addInitScript(() => {
          const refuse = function refused(): IDBRequest<IDBValidKey> {
            throw new DOMException('Écriture impossible (parcours).', 'QuotaExceededError');
          };
          IDBObjectStore.prototype.put = refuse;
          IDBObjectStore.prototype.add = refuse;
        }),
    },
  ];

  for (const broken of BROKEN_STORAGE) {
    test(`sauvegarde impossible (${broken.name}) : « failed », message « storage-unavailable », plateau utilisable`, async ({
      page,
    }) => {
      const pageErrors: string[] = [];
      page.on('pageerror', (error) => pageErrors.push(error.message));
      await broken.install(page);
      const plateau = await openPlateau(page);

      await plateau.expectSaveState('failed');
      const unavailable = page.locator('[data-testid="toast"][data-code="storage-unavailable"]');
      const note = page.getByTestId('save-failed-note');
      await expect(unavailable).toBeVisible();
      await expect(unavailable).toHaveAttribute('role', 'status');
      // « qui invite à exporter le plateau pour le garder ».
      await expect(unavailable).toContainText(/export/i);
      await expect(unavailable).toHaveCount(1);
      // Le moteur n'y est pour rien.
      await expect(page.getByTestId('engine-status')).toHaveAttribute('data-state', 'ready');

      // Le plateau reste utilisable : poser, annuler, rétablir, exporter.
      const id = await plateau.poseDevice('input-mic', { xM: 6, yM: 5 });
      expect(id).toBe('d1');
      await expect(plateau.device(id)).toHaveAttribute('data-def', 'input-mic');
      await plateau.expectSaveState('failed');
      // Point 19 : le message reste « jusqu'à la prochaine action acceptée ». La pose en est une :
      // il est parti, sans condition. Point 31 : le rappel prend sa place, tant que l'état vaut
      // « failed ».
      await expect(unavailable).toBeHidden();
      await expect(note).toBeVisible();
      await expect(note).toContainText(/export/i);
      await plateau.click(plateau.undo);
      await expect(plateau.device(id)).toBeHidden();
      await plateau.click(plateau.redo);
      await expect(plateau.device(id)).toBeVisible();

      // « Un échec affiche une fois le message » : il ne revient pas aux échecs suivants. Chaque
      // action acceptée qui suit est un nouvel essai d'écriture, qui échoue : une pose, une
      // annulation, un rétablissement, puis l'export, qui laisse aux échecs le temps d'être dits.
      await plateau.poseDevice('amp-2ch', { xM: 10, yM: 8 });
      await plateau.click(plateau.undo);
      await expect(plateau.undo).toBeEnabled();
      await plateau.click(plateau.redo);
      await expect(plateau.redo).toBeDisabled();
      const exported = JSON.parse((await exportText(page)).text) as StoredDocument;
      expect(exported.installation.devices.map((device) => device.def)).toEqual([
        'input-mic',
        'amp-2ch',
      ]);
      await plateau.expectSaveState('failed');
      await expect(unavailable).toBeHidden();
      await expect(plateau.toast).toBeHidden();
      await expect(note).toBeVisible();
      expect(pageErrors).toEqual([]);
    });

    // Point 19 : le message se ferme aussi par « Fermer » (toast-close). Aucune action n'a encore
    // été acceptée : le message est là, le clic est ferme.
    test(`sauvegarde impossible (${broken.name}) : message fermé par « Fermer », il ne revient pas, le rappel reste`, async ({
      page,
    }) => {
      await broken.install(page);
      const plateau = await openPlateau(page);
      await plateau.expectSaveState('failed');
      const unavailable = page.locator('[data-testid="toast"][data-code="storage-unavailable"]');
      const note = page.getByTestId('save-failed-note');
      await expect(unavailable).toBeVisible();

      await page.getByTestId('toast-close').click();
      await expect(unavailable).toBeHidden();
      await expect(page.getByTestId('toast-close')).toBeHidden();
      // Fermer le message n'a rien écrit : l'état n'a pas changé, le rappel le dit.
      await plateau.expectSaveState('failed');
      await expect(note).toBeVisible();
      await expect(note).toContainText(/export/i);

      const id = await plateau.poseDevice('input-mic', { xM: 6, yM: 5 });
      await plateau.click(plateau.undo);
      await expect(plateau.device(id)).toBeHidden();
      await plateau.click(plateau.redo);
      await expect(plateau.device(id)).toBeVisible();
      await plateau.expectSaveState('failed');
      await expect(unavailable).toBeHidden();
      await expect(note).toBeVisible();
    });
  }

  // Contrat, partie 9.3, point 13 : « La préférence de thème reste dans le stockage simple. »
  // Clé « labo-sono-theme » (lot L0, theme.spec.ts). Elle ne dépend donc pas d'IndexedDB : base
  // inutilisable, le thème choisi est gardé au rechargement, et le plateau, lui, ne l'est pas.
  test('la préférence de thème reste dans le stockage simple : gardée même sans IndexedDB', async ({
    page,
  }) => {
    const [broken] = BROKEN_STORAGE;
    if (broken === undefined) {
      throw new Error('aucune panne de stockage décrite');
    }
    await broken.install(page);
    const plateau = await openPlateau(page);
    await plateau.poseDevice('input-mic', { xM: 6, yM: 5 });
    await plateau.expectSaveState('failed');
    await page.getByTestId('theme-select').selectOption('dark');
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
    expect(await page.evaluate(() => window.localStorage.getItem('labo-sono-theme'))).toBe('dark');

    await page.reload();
    await expect(page.getByTestId('engine-status')).toHaveAttribute('data-state', 'ready');
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
    await expect(page.getByTestId('theme-select')).toHaveValue('dark');
    // Le plateau n'a pas pu être écrit : il est neuf.
    expect(await plateau.objectIds('device')).toEqual([]);
  });

  test('plateau sauvegardé dans IndexedDB : la préférence de thème n’y est pas, elle est dans le stockage simple', async ({
    page,
  }) => {
    const plateau = await openPlateau(page);
    await page.getByTestId('theme-select').selectOption('dark');
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
    await plateau.poseDevice('input-mic', { xM: 6, yM: 5 });
    await plateau.expectSaveState('saved');
    expect(await page.evaluate(() => window.localStorage.getItem('labo-sono-theme'))).toBe('dark');
    // Le magasin « state » ne porte que la clé « document ».
    const keys = await page.evaluate(
      ({ name, store }) =>
        new Promise<string[]>((resolve, reject) => {
          const open = indexedDB.open(name);
          open.onerror = () => {
            reject(new Error('base illisible'));
          };
          open.onsuccess = () => {
            const db = open.result;
            const request = db.transaction(store, 'readonly').objectStore(store).getAllKeys();
            request.onerror = () => {
              reject(new Error('magasin illisible'));
            };
            request.onsuccess = () => {
              db.close();
              resolve(request.result.map(String));
            };
          };
        }),
      { name: 'labo-sono', store: 'state' },
    );
    expect(keys).toEqual(['document']);
    // Et le document sauvegardé ne parle pas du thème.
    expect(await plateau.storedText()).not.toMatch(/theme|dark/i);
  });
});

// ---------------------------------------------------------------------------------------------
// Partie 9.4, points 30 et 31 : état « failed », rappel de sauvegarde
// ---------------------------------------------------------------------------------------------

// États vus, sans les répétitions qui se suivent.
function withoutRepeats(states: string[]): string[] {
  return states.filter((state, index) => index === 0 || state !== states[index - 1]);
}

// Contrat, partie 9.4, point 30 : « Après un échec, data-save reste failed jusqu'à ce qu'une
// écriture aboutisse : il ne repasse pas par pending entre deux essais. Une écriture réussie le
// remet à saved. Après une lecture en échec à l'ouverture, rien n'est écrit avant la première
// action acceptée : le plateau neuf ne recouvre pas une sauvegarde que l'on n'a pas pu lire. »
test.describe('état « failed » : il tient jusqu’à une écriture réussie (contrat, partie 9.4, point 30)', () => {
  test('deux échecs de suite puis une écriture réussie : « failed », toujours « failed », puis « saved », sans « pending » entre deux', async ({
    page,
  }) => {
    await watchStorage(page);
    const plateau = await openPlateau(page);
    await plateau.expectSaveState('saved');
    const opening = (await storageCounts(page)).writes;

    // Premier essai : l'écriture est refusée.
    await refuseWrites(page, true);
    await watchSaveStates(page);
    await plateau.poseDevice('input-mic', { xM: 6, yM: 5 });
    await plateau.expectSaveState('failed');
    const afterFirst = (await storageCounts(page)).writes;
    expect(afterFirst).toBeGreaterThan(opening);

    // Deuxième essai, refusé lui aussi. Il a bien eu lieu : une écriture de plus a été tentée.
    await plateau.poseDevice('amp-2ch', { xM: 10, yM: 8 });
    await expect.poll(async () => (await storageCounts(page)).writes).toBeGreaterThan(afterFirst);
    await plateau.expectSaveState('failed');
    // La base n'a rien reçu depuis l'ouverture : le plateau sauvegardé est vide.
    expect(await plateau.stored((d) => d.installation.devices.length)).toBe(0);

    // Troisième essai : l'écriture passe.
    await refuseWrites(page, false);
    await plateau.poseDevice('speaker-passive', { xM: 12, yM: 8 });
    await plateau.expectSaveState('saved');
    // « saved » veut dire écrit : la base porte le document présent, ses trois appareils.
    expect(await plateau.stored((d) => d.installation.devices.map((device) => device.def))).toEqual(
      ['input-mic', 'amp-2ch', 'speaker-passive'],
    );

    // Depuis le premier « failed » : « failed » jusqu'au bout, puis « saved ». Pas de « pending ».
    const seen = await seenSaveStates(page);
    const fromFailure = withoutRepeats(seen.slice(seen.indexOf('failed')));
    expect(seen).toContain('failed');
    expect(fromFailure).toEqual(['failed', 'saved']);

    // Et la suite est celle d'un plateau sain (point 14) : « pending », puis « saved ».
    await plateau.click(plateau.undo);
    await expect.poll(() => plateau.stored((d) => d.installation.devices.length)).toBe(2);
    await plateau.expectSaveState('saved');
    expect(withoutRepeats((await seenSaveStates(page)).slice(seen.length))).toEqual([
      'pending',
      'saved',
    ]);
  });

  // Une sauvegarde valide est dans la base. Au rechargement, la première lecture échoue, et elle
  // seule : une écriture, elle, passerait. Le plateau neuf ne doit pas recouvrir la sauvegarde
  // tant que l'utilisateur n'a rien fait.
  test('lecture en échec à l’ouverture : le plateau neuf ne recouvre pas la sauvegarde avant la première action acceptée', async ({
    page,
  }) => {
    await watchStorage(page);
    const plateau = await openPlateau(page);
    await plateau.poseDevice('input-mic', { xM: 6, yM: 5 });
    await plateau.expectSaveState('saved');
    const kept = await plateau.storedText();
    expect(kept).not.toBeNull();
    expect((JSON.parse(kept ?? '{}') as StoredDocument).installation.devices).toHaveLength(1);

    await failFirstReadAfterReload(page);
    await page.reload();
    await expect(page.getByTestId('engine-status')).toHaveAttribute('data-state', 'ready');
    await expect(page.getByTestId('plan')).toHaveAttribute('data-plan', PLAN.id);
    // La lecture a échoué une fois, celle de l'application à l'ouverture.
    expect((await storageCounts(page)).failedReads).toBe(1);
    // Plateau neuf, et le message de la sauvegarde.
    expect(await plateau.objectIds('device')).toEqual([]);
    const unavailable = page.locator('[data-testid="toast"][data-code="storage-unavailable"]');
    await expect(unavailable).toBeVisible();
    await expect(unavailable).toContainText(/export/i);
    // La session est ouverte (point 16 : l'import est actif), et rien n'est parti vers la base.
    await expect(page.getByTestId('import-document')).toBeEnabled();
    expect(await plateau.storedText(), 'sauvegarde recouverte à l’ouverture').toBe(kept);
    expect((await storageCounts(page)).writes, 'écritures tentées avant toute action').toBe(0);
    // Le plateau présent n'est pas écrit : l'état ne peut pas dire « saved ».
    await expect(page.getByTestId('plateau')).not.toHaveAttribute('data-save', 'saved');

    // Des gestes qui ne sont pas des actions acceptées n'y changent rien : fermer le message,
    // puis Échap.
    await page.getByTestId('toast-close').click();
    await expect(unavailable).toBeHidden();
    await page.keyboard.press('Escape');
    await expect(plateau.undo).toBeDisabled();
    expect(await plateau.storedText(), 'sauvegarde recouverte sans action acceptée').toBe(kept);
    expect((await storageCounts(page)).writes, 'écritures tentées sans action acceptée').toBe(0);

    // Une action que le moteur refuse n'est pas une action acceptée : l'import d'un document dont
    // un appareil est hors du plan (« out-of-plan »). Le plateau ne change pas, rien n'est écrit.
    await importText(page, JSON.stringify(OUT_OF_PLAN));
    await plateau.expectRefusal('out-of-plan');
    expect(await plateau.objectIds('device')).toEqual([]);
    expect(await plateau.storedText(), 'sauvegarde recouverte par une action refusée').toBe(kept);
    expect((await storageCounts(page)).writes, 'écritures tentées après un refus').toBe(0);

    // Première action acceptée : le plateau présent est écrit, et il remplace l'ancien.
    await plateau.poseDevice('amp-2ch', { xM: 10, yM: 8 });
    await plateau.expectSaveState('saved');
    expect(await plateau.stored((d) => d.installation.devices.map((device) => device.def))).toEqual(
      ['amp-2ch'],
    );
    expect((await storageCounts(page)).writes).toBeGreaterThanOrEqual(1);
    await expect(unavailable).toBeHidden();
    await expect(page.getByTestId('save-failed-note')).toHaveCount(0);
  });
});

// Contrat, partie 9.4, point 31 : « Tant que data-save vaut failed, le bandeau sous le plan affiche
// le rappel save-failed-note, qui invite à exporter le plateau. Il disparaît quand data-save
// revient à saved. »
//
// Lecture retenue : le bandeau n'affiche qu'un texte à la fois. Tant qu'un message (toast) l'occupe,
// le rappel n'est pas exigé ; il l'est dès que le message est parti.
test.describe('rappel de sauvegarde : « save-failed-note » (contrat, partie 9.4, point 31)', () => {
  test('absent sur un plateau sauvegardé, affiché sous le plan tant que l’état vaut « failed », retiré au retour à « saved »', async ({
    page,
  }) => {
    await watchStorage(page);
    const plateau = await openPlateau(page);
    const note = page.getByTestId('save-failed-note');
    const unavailable = page.locator('[data-testid="toast"][data-code="storage-unavailable"]');
    await plateau.expectSaveState('saved');
    await expect(note).toHaveCount(0);
    // Une action acceptée sur un plateau sain ne le fait pas apparaître.
    await plateau.poseDevice('input-mic', { xM: 6, yM: 5 });
    await plateau.expectSaveState('saved');
    await expect(note).toHaveCount(0);

    // L'écriture échoue : le message s'affiche une fois (point 14) ; fermé, le rappel reste.
    await refuseWrites(page, true);
    await plateau.poseDevice('amp-2ch', { xM: 10, yM: 8 });
    await plateau.expectSaveState('failed');
    await expect(unavailable).toBeVisible();
    await page.getByTestId('toast-close').click();
    await expect(unavailable).toBeHidden();
    await expect(note).toBeVisible();
    await expect(note).toContainText(/export/i);
    // « Le bandeau sous le plan » : le rappel est sous le plan, dans la fenêtre.
    const box = await note.boundingBox();
    const plan = await plateau.plan.boundingBox();
    if (box === null || plan === null) {
      throw new Error('le rappel et le plan doivent être affichés');
    }
    expect(box.y).toBeGreaterThanOrEqual(plan.y + plan.height - 1);
    expect(box.y + box.height).toBeLessThanOrEqual(page.viewportSize()?.height ?? 0);

    // Un nouvel échec : le message ne revient pas, le rappel est toujours là.
    const before = (await storageCounts(page)).writes;
    await plateau.poseDevice('speaker-passive', { xM: 12, yM: 8 });
    await expect.poll(async () => (await storageCounts(page)).writes).toBeGreaterThan(before);
    await plateau.expectSaveState('failed');
    await expect(unavailable).toBeHidden();
    await expect(note).toBeVisible();
    // Le rappel ne gêne pas l'export qu'il conseille.
    const exported = JSON.parse((await exportText(page)).text) as StoredDocument;
    expect(exported.installation.devices).toHaveLength(3);
    await expect(note).toBeVisible();

    // L'écriture passe de nouveau : l'état revient à « saved », le rappel disparaît.
    await refuseWrites(page, false);
    await plateau.click(plateau.undo);
    await plateau.expectSaveState('saved');
    await expect(note).toHaveCount(0);
    expect(await plateau.stored((d) => d.installation.devices.length)).toBe(2);
  });

  // Le rappel n'attend pas « Fermer » : il succède au message dès que celui-ci part, et revient
  // après un refus qui a occupé le bandeau.
  test('le rappel succède au message de la sauvegarde, et revient après un refus fermé', async ({
    page,
  }) => {
    await watchStorage(page);
    const plateau = await openPlateau(page);
    await refuseWrites(page, true);
    const input = await plateau.poseDevice('input-mic', { xM: 9, yM: 6 });
    await plateau.expectSaveState('failed');
    const unavailable = page.locator('[data-testid="toast"][data-code="storage-unavailable"]');
    const note = page.getByTestId('save-failed-note');
    await expect(unavailable).toBeVisible();
    // Point 19 : une action acceptée retire le message. Point 31 : le rappel lui succède.
    const amp = await plateau.poseDevice('amp-2ch', { xM: 5, yM: 6 });
    await expect(unavailable).toBeHidden();
    await plateau.expectSaveState('failed');
    await expect(note).toBeVisible();
    // Un refus occupe le bandeau (speakON vers XLR : aucun câble ne convient, contrat, partie
    // 2.5) ; fermé, le rappel est de nouveau là.
    await plateau.link({ device: amp, port: 'out-1' }, { device: input, port: 'in' });
    await plateau.expectRefusal('no-cable-fits');
    await plateau.expectSaveState('failed');
    await page.getByTestId('toast-close').click();
    await expect(plateau.toast).toBeHidden();
    await expect(note).toBeVisible();
  });
});

// ---------------------------------------------------------------------------------------------
// Partie 9.3, point 16 : import borné
// ---------------------------------------------------------------------------------------------

// Taille maximale d'un fichier importé : 1 000 000 octets (HYPOTHÈSE DE L'INTERFACE).
const MAX_IMPORT_BYTES = 1_000_000;

// Document valide, allongé par des espaces jusqu'à « bytes » octets : des espaces après un document
// JSON ne changent pas sa lecture. Le texte n'a que des caractères d'un octet.
function paddedDocument(bytes: number): string {
  const text = JSON.stringify(handDocument());
  expect(Buffer.byteLength(text, 'utf8')).toBe(text.length);
  expect(text.length).toBeLessThan(bytes);
  return text + ' '.repeat(bytes - text.length);
}

// Compte les lectures de fichiers faites par la page (Blob et FileReader).
async function countFileReads(page: Page): Promise<void> {
  await page.addInitScript(() => {
    let reads = 0;
    Reflect.set(window, 'laboSonoFileReads', () => reads);
    for (const [owner, names] of [
      [Blob.prototype, ['text', 'arrayBuffer', 'stream', 'bytes']],
      [
        FileReader.prototype,
        ['readAsText', 'readAsArrayBuffer', 'readAsDataURL', 'readAsBinaryString'],
      ],
    ] as const) {
      for (const name of names) {
        const original: unknown = Reflect.get(owner, name);
        if (typeof original !== 'function') {
          continue;
        }
        Reflect.set(owner, name, function counted(this: unknown, ...args: unknown[]): unknown {
          reads += 1;
          return Reflect.apply(original, this, args);
        });
      }
    }
  });
}

async function fileReads(page: Page): Promise<number> {
  return page.evaluate(() => (Reflect.get(window, 'laboSonoFileReads') as () => number)());
}

test.describe('import borné (contrat, partie 9.3, point 16)', () => {
  test('un fichier de 1 000 001 octets est refusé sans être lu : « invalid-document », plateau en place', async ({
    page,
  }) => {
    await countFileReads(page);
    const plateau = await openPlateau(page);
    const id = await plateau.poseDevice('amp-2ch', { xM: 10, yM: 8 });
    await expect.poll(() => plateau.stored((d) => d.seq)).toBe(1);
    await plateau.expectSaveState('saved');
    const before = await plateau.storedText();
    const readsBefore = await fileReads(page);

    // Le même document, à 1 000 000 octets, est accepté (test suivant) : seul l'octet de trop le
    // fait refuser.
    const text = paddedDocument(MAX_IMPORT_BYTES + 1);
    expect(Buffer.byteLength(text, 'utf8')).toBe(1_000_001);
    await importText(page, text);

    await plateau.expectRefusal(INVALID_DOCUMENT);
    await expect(plateau.device(id)).toHaveAttribute('data-def', 'amp-2ch');
    expect(await plateau.objectIds('device')).toEqual([id]);
    expect(await plateau.storedText()).toBe(before);
    // « Sans être lu » : aucune lecture du fichier.
    expect(await fileReads(page)).toBe(readsBefore);
  });

  test('un fichier de 1 000 000 octets juste est lu : un document valide de cette taille est importé', async ({
    page,
  }) => {
    await countFileReads(page);
    const plateau = await openPlateau(page);
    const readsBefore = await fileReads(page);
    const text = paddedDocument(MAX_IMPORT_BYTES);
    expect(Buffer.byteLength(text, 'utf8')).toBe(1_000_000);
    await importText(page, text);

    await expect(plateau.device('d1')).toHaveAttribute('data-def', 'input-mic');
    await expect(plateau.toast).toBeHidden();
    expect(await fileReads(page)).toBeGreaterThan(readsBefore);
  });

  test('un fichier de 1 000 000 octets juste, de forme fausse, est refusé pour sa forme après lecture', async ({
    page,
  }) => {
    await countFileReads(page);
    const plateau = await openPlateau(page);
    const readsBefore = await fileReads(page);
    await importText(page, 'x'.repeat(MAX_IMPORT_BYTES));
    await plateau.expectRefusal(INVALID_DOCUMENT);
    expect(await fileReads(page)).toBeGreaterThan(readsBefore);
  });

  test('« import-document » est inactif tant que la session n’est pas ouverte', async ({
    page,
  }) => {
    // Le Worker ne reçoit rien : la session ne s'ouvre pas.
    await watchEngineWorker(page, 'mute');
    await page.goto('./');
    await expect(page.getByTestId('plateau')).toBeVisible();
    await expect.poll(async () => (await sentToEngineWorker(page)).length).toBeGreaterThan(0);
    await expect(page.getByTestId('import-document')).toBeDisabled();
  });

  test('« import-document » est actif une fois la session ouverte', async ({ page }) => {
    await openPlateau(page);
    await expect(page.getByTestId('import-document')).toBeEnabled();
  });

  // « Un refus de forme passe par la même file que les réponses du moteur : une réponse plus
  // ancienne encore en attente ne l'efface pas. » Une pose est demandée, sa réponse est retenue ;
  // un fichier de forme fausse est importé ; la réponse de la pose arrive ensuite. Cette réponse
  // est plus ancienne que le refus : elle ne doit pas l'effacer.
  test('un refus de forme n’est pas effacé par la réponse, plus ancienne, d’une action encore en attente', async ({
    page,
  }) => {
    await watchEngineWorker(page);
    const plateau = await openPlateau(page);
    const first = await plateau.poseDevice('input-mic', { xM: 6, yM: 5 });
    await plateau.expectSaveState('saved');

    await setEngineWorkerMode(page, 'hold');
    const sentBefore = (await sentToEngineWorker(page)).length;
    await page.getByTestId('palette-item-amp-2ch').click();
    await expect.poll(async () => (await sentToEngineWorker(page)).length).toBe(sentBefore + 1);
    await importText(page, 'ceci est un texte, pas un plateau');

    expect(await releaseEngineWorker(page)).toBe(1);
    // La pose, plus ancienne, est acceptée : deux appareils.
    await expect.poll(() => plateau.objectIds('device')).toHaveLength(2);
    await expect.poll(() => plateau.stored((d) => d.installation.devices.length)).toBe(2);
    await plateau.expectSaveState('saved');
    // Le refus de forme, plus récent, est toujours affiché.
    await plateau.expectRefusal(INVALID_DOCUMENT);
    await expect(plateau.device(first)).toBeVisible();
  });

  // Contrat, partie 8.5, point 32 : « un fichier qui porte un champ en trop est refusé avec son
  // motif, et le plateau en place est gardé ».
  for (const extra of [
    {
      name: 'au premier niveau',
      document: { ...handDocument(), comment: 'note du formateur' },
    },
    {
      name: 'dans un appareil',
      document: {
        ...handDocument(),
        installation: {
          ...handDocument().installation,
          devices: [{ id: 'd1', def: 'input-mic', params: {}, comment: 'note' }],
        },
      },
    },
  ]) {
    test(`un fichier qui porte un champ en trop (${extra.name}) est refusé : plateau en place`, async ({
      page,
    }) => {
      const plateau = await openPlateau(page);
      const id = await plateau.poseDevice('amp-2ch', { xM: 10, yM: 8 });
      await expect.poll(() => plateau.stored((d) => d.seq)).toBe(1);
      await plateau.expectSaveState('saved');
      const before = await plateau.storedText();
      await importText(page, JSON.stringify(extra.document));
      await plateau.expectRefusal(INVALID_DOCUMENT);
      await expect(plateau.device(id)).toHaveAttribute('data-def', 'amp-2ch');
      expect(await plateau.storedText()).toBe(before);
    });

    test(`une sauvegarde qui porte un champ en trop (${extra.name}) est écartée, et un message le dit`, async ({
      page,
    }) => {
      const plateau = await reopenWith(await openPlateau(page), JSON.stringify(extra.document));
      await plateau.expectRefusal(INVALID_DOCUMENT);
      expect(await plateau.objectIds('device')).toEqual([]);
    });
  }
});

// ---------------------------------------------------------------------------------------------
// Partie 9.1, point 5 : « Échap ou un clic ailleurs désarme »
// ---------------------------------------------------------------------------------------------

test.describe('nouveau plateau : désarmement (contrat, partie 9.1, point 5)', () => {
  // Plateau garni, bouton armé par un premier clic.
  async function armed(page: Page): Promise<{ plateau: Plateau; id: string }> {
    const plateau = await openPlateau(page);
    const id = await plateau.poseDevice('input-mic', { xM: 6, yM: 5 });
    await expect.poll(() => plateau.stored((d) => d.seq)).toBe(1);
    await page.getByTestId('new-document').click();
    await expect(page.getByTestId('new-document')).toContainText(/confirmer/i);
    return { plateau, id };
  }

  // Après le désarmement, un clic arme de nouveau au lieu de vider le plateau.
  async function expectDisarmed(page: Page, plateau: Plateau, id: string): Promise<void> {
    const button = page.getByTestId('new-document');
    await expect(button).not.toContainText(/confirmer/i);
    await expect(plateau.device(id)).toBeVisible();
    await button.click();
    await expect(button).toContainText(/confirmer/i);
    await expect(plateau.device(id)).toBeVisible();
    expect(await plateau.stored((d) => d.installation.devices.length)).toBe(1);
  }

  test('Échap désarme le bouton : le plateau reste garni', async ({ page }) => {
    const { plateau, id } = await armed(page);
    await page.keyboard.press('Escape');
    await expectDisarmed(page, plateau, id);
  });

  test('un clic ailleurs, dans l’inspecteur, désarme le bouton', async ({ page }) => {
    const { plateau, id } = await armed(page);
    await plateau.inspector.click({ position: { x: 8, y: 8 } });
    await expectDisarmed(page, plateau, id);
  });

  test('un clic sur un autre bouton de la barre d’outils désarme le bouton', async ({ page }) => {
    const { plateau, id } = await armed(page);
    await page.getByTestId('zoom-in').click();
    await expectDisarmed(page, plateau, id);
  });

  test('un clic dans le vide du plan désarme le bouton', async ({ page }) => {
    const { plateau, id } = await armed(page);
    // (14 ; 11) : dans la salle, loin de l'appareil posé en (6 ; 5) et hors de la régie.
    await plateau.clickAt(await plateau.screenPoint({ xM: 14, yM: 11 }));
    await expectDisarmed(page, plateau, id);
  });
});
