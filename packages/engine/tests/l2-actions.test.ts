// Tests d'acceptation du lot L2 : actions sur le document (contrat du lot L2, parties 2.2 et 2.3,
// et précisions de la partie 8, points 2 à 7).
//
// Chaque action est essayée sur un petit plateau écrit à la main (BASE_ACTIONS). L'effet attendu est
// posé d'après le contrat : le document d'avant, modifié à la main, est comparé au document rendu.
// Un refus laisse le document tel quel et porte un motif de ACTION_REJECTIONS et une phrase en
// français.
//
// Motifs couverts ici : unknown-reference, connector-mismatch, gender-mismatch, port-occupied,
// out-of-plan, invalid-value, not-a-microphone, invalid-document. Les autres : cable-too-short
// (l2-cable-length), link-too-short (l2-parts), no-cable-fits (l2-list-cables).
import { describe, expect, it } from 'vitest';
import { applyAction, createDocument, validateDocument } from '@labo-sono/engine';
import type {
  Action,
  ActionRejection,
  ActionResult,
  Catalog,
  Effort,
  Point,
  ProjectDocument,
} from '@labo-sono/engine';
import { ENGLISH_WORDS, deepFreeze } from './support/l1-fixtures';
import {
  BASE_ACTIONS,
  EXPECTED_REJECTIONS,
  accepted,
  at,
  baseDocument,
  clone,
  emptyDocument,
  expectFrenchSentence,
  expectPoint,
  expectRejected,
  l2Catalog,
  partPosition,
  refuse,
  run,
  sourcePosition,
} from './support/l2-fixtures';

const port = (device: string, portId: string): { device: string; port: string } => ({
  device,
  port: portId,
});

function cable(
  def: string,
  lengthM: number,
  first: [string, string],
  second: [string, string],
): Action {
  return { type: 'add-cable', def, lengthM, ends: [port(...first), port(...second)] };
}

// Paires « identifiant, modèle » des appareils, dans l'ordre du document.
function devicesOf(document: ProjectDocument): string[] {
  return document.installation.devices.map((device) => `${device.id}:${device.def}`);
}

// ---------------------------------------------------------------------------------------------
// Document neuf
// ---------------------------------------------------------------------------------------------

describe('createDocument et « new-document »', () => {
  it('createDocument rend un document vide du plan demandé, compteur à zéro', () => {
    expect(createDocument(l2Catalog(), 'hall')).toEqual(emptyDocument('hall'));
    expect(createDocument(l2Catalog(), 'club')).toEqual(emptyDocument('club'));
  });

  it('createDocument rend chaque fois un nouvel objet', () => {
    const catalog = l2Catalog();
    const first = createDocument(catalog, 'hall');
    const second = createDocument(catalog, 'hall');
    expect(first).not.toBe(second);
    expect(first.installation).not.toBe(second.installation);
    expect(first.layout).not.toBe(second.layout);
  });

  it('createDocument lève une EngineError en français si le plan est inconnu', () => {
    let caught: unknown;
    try {
      createDocument(l2Catalog(), 'stadium');
    } catch (error) {
      caught = error;
    }
    expect(caught).toBeInstanceOf(Error);
    if (!(caught instanceof Error)) {
      throw new Error('une erreur est attendue');
    }
    expect(caught.name).toBe('EngineError');
    expect(caught.message.trim().length).toBeGreaterThan(0);
    expect(caught.message).not.toMatch(ENGLISH_WORDS);
  });

  it('« new-document » remplace un plateau garni par un document vide du plan demandé', () => {
    const catalog = l2Catalog();
    const result = applyAction(catalog, baseDocument(catalog), {
      type: 'new-document',
      plan: 'club',
    });
    expect(accepted(result)).toEqual(emptyDocument('club'));
  });

  it('« new-document » sur un plan inconnu : refus « unknown-reference »', () => {
    const catalog = l2Catalog();
    refuse(
      catalog,
      baseDocument(catalog),
      { type: 'new-document', plan: 'stadium' },
      'unknown-reference',
    );
  });
});

// ---------------------------------------------------------------------------------------------
// Appareils
// ---------------------------------------------------------------------------------------------

describe('« add-device »', () => {
  it('pose l’appareil : identifiant « d1 », modèle, position de sa partie « main », compteur à 1', () => {
    const catalog = l2Catalog();
    const document = accepted(
      applyAction(catalog, emptyDocument(), { type: 'add-device', def: 'pre', at: at(5, 6) }),
    );
    expect(document.seq).toBe(1);
    expect(devicesOf(document)).toEqual(['d1:pre']);
    expect(Object.keys(document.layout.devices)).toEqual(['d1']);
    expect(Object.keys(document.layout.devices.d1 ?? {})).toEqual(['main']);
    expectPoint(partPosition(document, 'd1'), 5, 6, 'd1');
    // Rien d'autre n'a changé.
    const rest = clone(document);
    rest.installation.devices = [];
    rest.layout.devices = {};
    rest.seq = 0;
    expect(rest).toEqual(emptyDocument());
  });

  // Partie 8, point 4 : « params » vaut {} ; les valeurs par défaut de la description s'appliquent.
  it('l’appareil posé ne porte aucun réglage : « params » vaut {}', () => {
    const catalog = l2Catalog();
    const document = run(catalog, emptyDocument(), [
      { type: 'add-device', def: 'pre', at: at(5, 6) },
      { type: 'add-device', def: 'line', at: at(1, 1) },
    ]);
    expect(document.installation.devices).toEqual([
      { id: 'd1', def: 'pre', params: {} },
      { id: 'd2', def: 'line', params: {} },
    ]);
  });

  // Grille de 0,25 m : 3,1 / 0,25 = 12,4, arrondi à 12, soit 3 m ; 2,37 / 0,25 = 9,48, arrondi à 9,
  // soit 2,25 m.
  it('ramène la position à la grille de 0,25 m', () => {
    const catalog = l2Catalog();
    const document = run(catalog, emptyDocument(), [
      { type: 'add-device', def: 'mic', at: at(3.1, 2.37) },
    ]);
    expectPoint(partPosition(document, 'd1'), 3, 2.25, 'd1');
  });

  // Grille de 0,5 m : 3,1 / 0,5 = 6,2, arrondi à 6, soit 3 m ; 2,37 / 0,5 = 4,74, arrondi à 5, soit
  // 2,5 m. Le pas est lu dans les réglages, pas écrit en dur.
  it('lit le pas de la grille dans les réglages : avec 0,5 m, (3,1 ; 2,37) devient (3 ; 2,5)', () => {
    const catalog = l2Catalog({ gridM: 0.5 });
    const document = run(catalog, emptyDocument(), [
      { type: 'add-device', def: 'mic', at: at(3.1, 2.37) },
    ]);
    expectPoint(partPosition(document, 'd1'), 3, 2.5, 'd1');
  });

  // Partie 8, point 5 : arrondi au plus proche multiple du pas, la moitié vers le haut.
  //   3,125 / 0,25 = 12,5, arrondi à 13, soit 3,25 m ; 2,375 / 0,25 = 9,5, arrondi à 10, soit 2,5 m ;
  //   3,124 / 0,25 = 12,496, arrondi à 12, soit 3 m.
  // Ces valeurs s'écrivent exactement en binaire (multiples de 1/8) : pas d'erreur d'arrondi.
  it('à mi-chemin entre deux points de la grille, la position monte : (3,125 ; 2,375) devient (3,25 ; 2,5)', () => {
    const catalog = l2Catalog();
    const document = run(catalog, emptyDocument(), [
      { type: 'add-device', def: 'mic', at: at(3.125, 2.375) },
      { type: 'add-device', def: 'mic', at: at(3.124, 2.374) },
    ]);
    expectPoint(partPosition(document, 'd1'), 3.25, 2.5, 'd1');
    expectPoint(partPosition(document, 'd2'), 3, 2.25, 'd2');
  });

  // Plan de 20 m sur 12 m, bords compris (partie 8, point 5).
  it.each([
    ['coin en haut à gauche', 0, 0],
    ['coin en bas à droite', 20, 12],
    ['bord droit', 20, 6],
    ['bord bas', 5, 12],
  ])('le plan inclut ses bords : %s, accepté', (_where, xM, yM) => {
    const catalog = l2Catalog();
    const document = run(catalog, emptyDocument(), [
      { type: 'add-device', def: 'mic', at: at(xM, yM) },
    ]);
    expectPoint(partPosition(document, 'd1'), xM, yM, 'd1');
  });

  // La position est ramenée à la grille AVANT le contrôle (partie 8, point 5) :
  //   -0,1 / 0,25 = -0,4, arrondi à 0 : dans le plan ; 20,1 / 0,25 = 80,4, arrondi à 80, soit 20 m ;
  //   -0,125 / 0,25 = -0,5, la moitié vers le haut : 0 ; 12,12 / 0,25 = 48,48, soit 12 m.
  it('une position juste hors du plan, que la grille ramène sur le bord, est acceptée', () => {
    const catalog = l2Catalog();
    const document = run(catalog, emptyDocument(), [
      { type: 'add-device', def: 'mic', at: at(-0.1, 12) },
      { type: 'add-device', def: 'mic', at: at(20.1, 12.12) },
      { type: 'add-device', def: 'mic', at: at(-0.125, 6) },
    ]);
    expectPoint(partPosition(document, 'd1'), 0, 12, 'd1');
    expectPoint(partPosition(document, 'd2'), 20, 12, 'd2');
    expectPoint(partPosition(document, 'd3'), 0, 6, 'd3');
  });

  //   20,13 / 0,25 = 80,52, arrondi à 81, soit 20,25 m : hors du plan ;
  //   -0,13 / 0,25 = -0,52, arrondi à -1, soit -0,25 m : hors du plan ;
  //   12,125 / 0,25 = 48,5, la moitié vers le haut : 49, soit 12,25 m : hors du plan.
  it.each([
    ['à droite', 20.13, 6],
    ['à gauche', -0.13, 6],
    ['en bas, à mi-chemin', 5, 12.125],
  ])(
    'une position que la grille laisse hors du plan (%s) : refus « out-of-plan »',
    (_side, xM, yM) => {
      const catalog = l2Catalog();
      refuse(
        catalog,
        emptyDocument(),
        { type: 'add-device', def: 'mic', at: at(xM, yM) },
        'out-of-plan',
      );
    },
  );

  it('ajoute les appareils à la suite, dans l’ordre de pose', () => {
    const catalog = l2Catalog();
    expect(devicesOf(baseDocument(catalog))).toEqual(['d1:mic', 'd2:pre', 'd4:gtr', 'd5:di']);
  });

  it('modèle inconnu : refus « unknown-reference »', () => {
    const catalog = l2Catalog();
    refuse(
      catalog,
      emptyDocument(),
      { type: 'add-device', def: 'theremin', at: at(5, 6) },
      'unknown-reference',
    );
  });

  // Plan de 20 m sur 12 m.
  it.each([
    ['à gauche', -1, 6],
    ['à droite', 21, 6],
    ['en haut', 5, -1],
    ['en bas', 5, 13],
  ])('position hors du plan, %s : refus « out-of-plan »', (_side, xM, yM) => {
    const catalog = l2Catalog();
    refuse(
      catalog,
      baseDocument(catalog),
      { type: 'add-device', def: 'mic', at: at(xM, yM) },
      'out-of-plan',
    );
  });

  // Partie 8, point 20 : « position non finie (ni nombre fini) : invalid-value ».
  it.each([
    ['xM qui n’est pas un nombre', Number.NaN, 2],
    ['yM qui n’est pas un nombre', 2, Number.NaN],
    ['xM infini', Number.POSITIVE_INFINITY, 2],
    ['yM infini négatif', 2, Number.NEGATIVE_INFINITY],
  ])(
    'position non finie (%s) : refus « invalid-value », quelle que soit l’action',
    (_what, xM, yM) => {
      const catalog = l2Catalog();
      const document = baseDocument(catalog);
      const actions: Action[] = [
        { type: 'add-device', def: 'mic', at: at(xM, yM) },
        { type: 'move-device', device: 'd4', part: 'main', to: at(xM, yM) },
        { type: 'add-source', profile: 'voice', effort: 'medium', at: at(xM, yM) },
        { type: 'move-source', source: 's3', to: at(xM, yM) },
      ];
      for (const action of actions) {
        refuse(catalog, document, action, 'invalid-value');
      }
    },
  );
});

describe('« move-device »', () => {
  it('déplace la partie désignée, sur la grille, et ne change rien d’autre', () => {
    const catalog = l2Catalog();
    const before = baseDocument(catalog);
    // d4 (guitare) est relié à d5 en (10 ; 3) par un jack de 1,5 m : (10,5 ; 2) en est à
    // racine(0,5² + 1²) = 1,118 m.
    const after = accepted(
      applyAction(catalog, before, {
        type: 'move-device',
        device: 'd4',
        part: 'main',
        to: at(10.45, 2.1),
      }),
    );
    expectPoint(partPosition(after, 'd4'), 10.5, 2, 'd4');
    const expected = clone(before);
    expected.layout.devices.d4 = { main: partPosition(after, 'd4') };
    expect(after).toEqual(expected);
    expect(after.seq).toBe(before.seq);
  });

  it('appareil inconnu : refus « unknown-reference »', () => {
    const catalog = l2Catalog();
    refuse(
      catalog,
      baseDocument(catalog),
      { type: 'move-device', device: 'd99', part: 'main', to: at(1, 1) },
      'unknown-reference',
    );
  });

  it('partie inconnue : refus « unknown-reference »', () => {
    const catalog = l2Catalog();
    refuse(
      catalog,
      baseDocument(catalog),
      { type: 'move-device', device: 'd4', part: 'lid', to: at(10, 2) },
      'unknown-reference',
    );
  });

  it('destination hors du plan : refus « out-of-plan »', () => {
    const catalog = l2Catalog();
    refuse(
      catalog,
      baseDocument(catalog),
      { type: 'move-device', device: 'd4', part: 'main', to: at(10, 12.5) },
      'out-of-plan',
    );
  });

  // Bord compris (partie 8, point 5). d2 (préampli) en (5 ; 6) est relié à d1 en (2 ; 2) par un câble
  // de 5 m : on déplace donc un appareil sans câble, posé pour l'essai.
  it('destination sur le bord du plan : acceptée', () => {
    const catalog = l2Catalog();
    const before = run(catalog, baseDocument(catalog), [
      { type: 'add-device', def: 'mic', at: at(1, 1) },
    ]);
    const after = run(catalog, before, [
      { type: 'move-device', device: 'd8', part: 'main', to: at(20, 12) },
    ]);
    expectPoint(partPosition(after, 'd8'), 20, 12, 'd8');
    const corner = run(catalog, before, [
      { type: 'move-device', device: 'd8', part: 'main', to: at(0, 0) },
    ]);
    expectPoint(partPosition(corner, 'd8'), 0, 0, 'd8');
  });
});

describe('« remove-device »', () => {
  // Plateau de base, plus une sonde sur chaque câble : p8 sur c6, p9 sur c7.
  function probed(catalog: Catalog): ProjectDocument {
    return run(catalog, baseDocument(catalog), [
      { type: 'add-probe', cable: 'c6' },
      { type: 'add-probe', cable: 'c7' },
    ]);
  }

  it('retire l’appareil, sa position, ses câbles, sa visée et les sondes de ses câbles', () => {
    const catalog = l2Catalog();
    const before = probed(catalog);
    const after = accepted(applyAction(catalog, before, { type: 'remove-device', device: 'd1' }));
    const expected = clone(before);
    expected.installation.devices = expected.installation.devices.filter((d) => d.id !== 'd1');
    expected.installation.cables = expected.installation.cables.filter((c) => c.id !== 'c6');
    expected.installation.placements = [];
    delete expected.layout.devices.d1;
    expected.probes = [{ id: 'p9', cable: 'c7' }];
    expect(after).toEqual(expected);
    // Le compteur ne recule pas, la source visée reste posée.
    expect(after.seq).toBe(9);
    expect(after.installation.acousticSources.map((source) => source.id)).toEqual(['s3']);
  });

  it('retire les câbles branchés à l’autre bout aussi', () => {
    const catalog = l2Catalog();
    const after = accepted(
      applyAction(catalog, probed(catalog), { type: 'remove-device', device: 'd5' }),
    );
    expect(after.installation.cables.map((c) => c.id)).toEqual(['c6']);
    expect(after.probes).toEqual([{ id: 'p8', cable: 'c6' }]);
    expect(devicesOf(after)).toEqual(['d1:mic', 'd2:pre', 'd4:gtr']);
  });

  it('appareil inconnu : refus « unknown-reference »', () => {
    const catalog = l2Catalog();
    refuse(
      catalog,
      baseDocument(catalog),
      { type: 'remove-device', device: 'd99' },
      'unknown-reference',
    );
    // « s3 » est une source, pas un appareil.
    refuse(
      catalog,
      baseDocument(catalog),
      { type: 'remove-device', device: 's3' },
      'unknown-reference',
    );
  });
});

// ---------------------------------------------------------------------------------------------
// Réglages
// ---------------------------------------------------------------------------------------------

describe('« set-param »', () => {
  // d2 : préampli, gain de -20 à 80 dB, booléens « pad », « polarity », « mute », « phantom ».
  it.each<[string, boolean | number]>([
    ['gain', 40],
    ['gain', -20],
    ['gain', 80],
    ['gain', 12.5],
    ['phantom', true],
    ['mute', true],
  ])('règle « %s » à %s et ne change rien d’autre', (param, value) => {
    const catalog = l2Catalog();
    const before = baseDocument(catalog);
    const after = accepted(
      applyAction(catalog, before, { type: 'set-param', device: 'd2', param, value }),
    );
    const expected = clone(before);
    const target = expected.installation.devices.find((device) => device.id === 'd2');
    if (target === undefined) {
      throw new Error('d2 attendu');
    }
    target.params = { ...target.params, [param]: value };
    expect(after).toEqual(expected);
  });

  it('règle un choix dans une liste : niveau de jeu « high » de la source ligne', () => {
    const catalog = l2Catalog();
    const before = run(catalog, emptyDocument(), [
      { type: 'add-device', def: 'line', at: at(1, 1) },
    ]);
    const after = accepted(
      applyAction(catalog, before, {
        type: 'set-param',
        device: 'd1',
        param: 'effort',
        value: 'high',
      }),
    );
    expect(after.installation.devices[0]?.params.effort).toBe('high');
  });

  it.each<[string, string, boolean | number | string]>([
    ['gain au-dessus du maximum', 'gain', 80.5],
    ['gain sous le minimum', 'gain', -21],
    ['gain qui n’est pas un nombre fini', 'gain', Number.NaN],
    ['gain infini', 'gain', Number.POSITIVE_INFINITY],
    ['texte pour un nombre', 'gain', 'fort'],
    ['booléen pour un nombre', 'gain', true],
    ['nombre pour un booléen', 'phantom', 1],
    ['texte pour un booléen', 'phantom', 'true'],
  ])('%s : refus « invalid-value »', (_what, param, value) => {
    const catalog = l2Catalog();
    refuse(
      catalog,
      baseDocument(catalog),
      { type: 'set-param', device: 'd2', param, value },
      'invalid-value',
    );
  });

  it('choix hors de la liste : refus « invalid-value »', () => {
    const catalog = l2Catalog();
    const before = run(catalog, emptyDocument(), [
      { type: 'add-device', def: 'line', at: at(1, 1) },
    ]);
    refuse(
      catalog,
      before,
      { type: 'set-param', device: 'd1', param: 'effort', value: 'extreme' },
      'invalid-value',
    );
    refuse(
      catalog,
      before,
      { type: 'set-param', device: 'd1', param: 'effort', value: 2 },
      'invalid-value',
    );
  });

  it('appareil inconnu : refus « unknown-reference »', () => {
    const catalog = l2Catalog();
    refuse(
      catalog,
      baseDocument(catalog),
      { type: 'set-param', device: 'd99', param: 'gain', value: 3 },
      'unknown-reference',
    );
  });

  // Partie 8, point 6 : un réglage introuvable est une référence inconnue.
  it('réglage inconnu de l’appareil : refus « unknown-reference »', () => {
    const catalog = l2Catalog();
    refuse(
      catalog,
      baseDocument(catalog),
      { type: 'set-param', device: 'd2', param: 'tilt', value: 3 },
      'unknown-reference',
    );
  });
});

// ---------------------------------------------------------------------------------------------
// Câbles
// ---------------------------------------------------------------------------------------------

describe('« add-cable »', () => {
  it('pose le câble : identifiant « c<n> », modèle, longueur, extrémités dans l’ordre donné', () => {
    const catalog = l2Catalog();
    const before = run(catalog, emptyDocument(), BASE_ACTIONS.slice(0, 5));
    expect(before.seq).toBe(5);
    const after = accepted(
      applyAction(catalog, before, cable('xlr', 5, ['d1', 'out'], ['d2', 'in'])),
    );
    const expected = clone(before);
    expected.seq = 6;
    expected.installation.cables = [
      { id: 'c6', def: 'xlr', lengthM: 5, ends: [port('d1', 'out'), port('d2', 'in')] },
    ];
    expect(after).toEqual(expected);
  });

  it('un câble sans genre garde le sens demandé : ends[0] reçoit l’extrémité 0', () => {
    const catalog = l2Catalog();
    const before = run(catalog, emptyDocument(), BASE_ACTIONS.slice(0, 5));
    const after = accepted(
      applyAction(catalog, before, cable('jack-ts', 3, ['d5', 'in'], ['d4', 'out'])),
    );
    expect(after.installation.cables[0]?.ends).toEqual([port('d5', 'in'), port('d4', 'out')]);
  });

  it('deux sorties se relient : erreur plausible, acceptée', () => {
    const catalog = l2Catalog();
    const before = run(catalog, emptyDocument(), [
      { type: 'add-device', def: 'gtr', at: at(1, 1) },
      { type: 'add-device', def: 'gtr', at: at(2, 1) },
    ]);
    const after = accepted(
      applyAction(catalog, before, cable('jack-ts', 1.5, ['d1', 'out'], ['d2', 'out'])),
    );
    expect(after.installation.cables.map((c) => c.id)).toEqual(['c3']);
  });

  it.each<[string, Action]>([
    ['modèle de câble inconnu', cable('fiber', 5, ['d5', 'out'], ['d8', 'in'])],
    ['appareil inconnu', cable('xlr', 5, ['d99', 'out'], ['d8', 'in'])],
    ['port inconnu', cable('xlr', 5, ['d5', 'out'], ['d8', 'aux'])],
  ])('%s : refus « unknown-reference »', (_what, action) => {
    const catalog = l2Catalog();
    // d8 : second préampli, en (10 ; 6), à 3 m de la boîte de direct d5.
    const before = run(catalog, baseDocument(catalog), [
      { type: 'add-device', def: 'pre', at: at(10, 6) },
    ]);
    refuse(catalog, before, action, 'unknown-reference');
  });

  it('refus repris de checkConnection : connecteur, genre, port occupé', () => {
    const catalog = l2Catalog();
    const before = run(catalog, baseDocument(catalog), [
      { type: 'add-device', def: 'pre', at: at(10, 6) },
    ]);
    // Jack sur une embase XLR.
    refuse(catalog, before, cable('jack-ts', 6, ['d5', 'out'], ['d8', 'in']), 'connector-mismatch');
    // XLR à l'envers : la fiche femelle (extrémité 0) sur l'embase femelle de l'entrée.
    refuse(catalog, before, cable('xlr', 5, ['d8', 'in'], ['d5', 'out']), 'gender-mismatch');
    // La sortie du micro d1 porte déjà le câble c6.
    refuse(catalog, before, cable('xlr', 10, ['d1', 'out'], ['d8', 'in']), 'port-occupied');
    // Le bon branchement, lui, passe : d5 en (10 ; 3), d8 en (10 ; 6), 3 m, câble de 5 m.
    expect(applyAction(catalog, before, cable('xlr', 5, ['d5', 'out'], ['d8', 'in'])).ok).toBe(
      true,
    );
  });

  it('le branchement est contrôlé avant la longueur', () => {
    const catalog = l2Catalog();
    const before = run(catalog, baseDocument(catalog), [
      { type: 'add-device', def: 'pre', at: at(10, 6) },
    ]);
    // Jack de 1,5 m pour 3 m, sur des embases XLR : le motif est celui du connecteur.
    refuse(
      catalog,
      before,
      cable('jack-ts', 1.5, ['d5', 'out'], ['d8', 'in']),
      'connector-mismatch',
    );
  });

  it.each([0, -5, Number.NaN, Number.POSITIVE_INFINITY])(
    'longueur inutilisable (%s) : refus « invalid-value »',
    (lengthM) => {
      const catalog = l2Catalog();
      const before = run(catalog, baseDocument(catalog), [
        { type: 'add-device', def: 'pre', at: at(10, 6) },
      ]);
      refuse(catalog, before, cable('xlr', lengthM, ['d5', 'out'], ['d8', 'in']), 'invalid-value');
    },
  );

  // Partie 8, point 7 : la longueur figure dans la liste du modèle (XLR de test : 1, 2,5, 5, 10 et
  // 20 m). d5 en (10 ; 3) et d8 en (10 ; 6) sont à 3 m : 4, 7 et 15 m suffiraient, mais ne sont pas
  // proposés ; 3 m est une longueur du câble jack, pas du câble XLR.
  it.each([3, 4, 7, 15, 5.5, 40])(
    'longueur absente de la liste du modèle (%s m) : refus « invalid-value »',
    (lengthM) => {
      const catalog = l2Catalog();
      const before = run(catalog, baseDocument(catalog), [
        { type: 'add-device', def: 'pre', at: at(10, 6) },
      ]);
      refuse(catalog, before, cable('xlr', lengthM, ['d5', 'out'], ['d8', 'in']), 'invalid-value');
    },
  );

  it.each([5, 10, 20])('longueur de la liste qui couvre les 3 m (%s m) : acceptée', (lengthM) => {
    const catalog = l2Catalog();
    const before = run(catalog, baseDocument(catalog), [
      { type: 'add-device', def: 'pre', at: at(10, 6) },
    ]);
    const after = accepted(
      applyAction(catalog, before, cable('xlr', lengthM, ['d5', 'out'], ['d8', 'in'])),
    );
    expect(after.installation.cables.at(-1)?.lengthM).toBe(lengthM);
  });
});

describe('« set-cable-length » et « remove-cable »', () => {
  it('change la longueur du câble et rien d’autre', () => {
    const catalog = l2Catalog();
    const before = baseDocument(catalog);
    const after = accepted(
      applyAction(catalog, before, { type: 'set-cable-length', cable: 'c6', lengthM: 10 }),
    );
    const expected = clone(before);
    const target = expected.installation.cables.find((c) => c.id === 'c6');
    if (target === undefined) {
      throw new Error('c6 attendu');
    }
    target.lengthM = 10;
    expect(after).toEqual(expected);
  });

  it('câble inconnu : refus « unknown-reference »', () => {
    const catalog = l2Catalog();
    refuse(
      catalog,
      baseDocument(catalog),
      { type: 'set-cable-length', cable: 'c99', lengthM: 10 },
      'unknown-reference',
    );
    refuse(
      catalog,
      baseDocument(catalog),
      { type: 'remove-cable', cable: 'c99' },
      'unknown-reference',
    );
  });

  it.each([0, -1, Number.NaN])(
    'longueur inutilisable (%s) : refus « invalid-value »',
    (lengthM) => {
      const catalog = l2Catalog();
      refuse(
        catalog,
        baseDocument(catalog),
        { type: 'set-cable-length', cable: 'c6', lengthM },
        'invalid-value',
      );
    },
  );

  // Partie 8, point 7. c6 est un câble XLR (1, 2,5, 5, 10 et 20 m) qui couvre 5 m : 6, 7,5 et 15 m
  // suffiraient, mais ne sont pas proposés.
  it.each([6, 7.5, 15])(
    'longueur absente de la liste du modèle (%s m) : refus « invalid-value »',
    (lengthM) => {
      const catalog = l2Catalog();
      refuse(
        catalog,
        baseDocument(catalog),
        { type: 'set-cable-length', cable: 'c6', lengthM },
        'invalid-value',
      );
    },
  );

  it('« remove-cable » retire le câble et ses sondes, pas celles des autres câbles', () => {
    const catalog = l2Catalog();
    const before = run(catalog, baseDocument(catalog), [
      { type: 'add-probe', cable: 'c6' },
      { type: 'add-probe', cable: 'c7' },
      { type: 'add-probe', cable: 'c6' },
    ]);
    const after = accepted(applyAction(catalog, before, { type: 'remove-cable', cable: 'c6' }));
    const expected = clone(before);
    expected.installation.cables = expected.installation.cables.filter((c) => c.id !== 'c6');
    expected.probes = [{ id: 'p9', cable: 'c7' }];
    expect(after).toEqual(expected);
  });

  it('un port libéré par « remove-cable » se recâble', () => {
    const catalog = l2Catalog();
    const after = run(catalog, baseDocument(catalog), [
      { type: 'remove-cable', cable: 'c6' },
      cable('xlr', 10, ['d1', 'out'], ['d2', 'in']),
    ]);
    expect(after.installation.cables.map((c) => `${c.id}:${c.lengthM}`)).toEqual([
      'c7:1.5',
      'c8:10',
    ]);
  });
});

// ---------------------------------------------------------------------------------------------
// Sources acoustiques
// ---------------------------------------------------------------------------------------------

describe('sources acoustiques', () => {
  it('« add-source » pose la source : identifiant « s<n> », profil, niveau de jeu, position sur la grille', () => {
    const catalog = l2Catalog();
    const before = baseDocument(catalog);
    const after = accepted(
      applyAction(catalog, before, {
        type: 'add-source',
        profile: 'voice',
        effort: 'high',
        at: at(6.1, 1.9),
      }),
    );
    const expected = clone(before);
    expected.seq = 8;
    expected.installation.acousticSources.push({ id: 's8', profile: 'voice', effort: 'high' });
    // 6,1 / 0,25 = 24,4, arrondi à 24, soit 6 m ; 1,9 / 0,25 = 7,6, arrondi à 8, soit 2 m.
    expected.layout.sources.s8 = { xM: 6, yM: 2 };
    expectPoint(sourcePosition(after, 's8'), 6, 2, 's8');
    expected.layout.sources.s8 = sourcePosition(after, 's8');
    expect(after).toEqual(expected);
  });

  it('« add-source » : profil inconnu, refus « unknown-reference » ; hors du plan, refus « out-of-plan »', () => {
    const catalog = l2Catalog();
    refuse(
      catalog,
      emptyDocument(),
      { type: 'add-source', profile: 'choir', effort: 'medium', at: at(2, 1) },
      'unknown-reference',
    );
    refuse(
      catalog,
      emptyDocument(),
      { type: 'add-source', profile: 'voice', effort: 'medium', at: at(20.5, 1) },
      'out-of-plan',
    );
  });

  // Partie 8, point 6. « tone » et « quiet » sont des profils électriques (niveaux en dBu) : ils ne
  // décrivent pas une source acoustique.
  it.each(['tone', 'quiet'])(
    '« add-source » avec le profil électrique « %s » : refus « unknown-reference »',
    (profile) => {
      const catalog = l2Catalog();
      refuse(
        catalog,
        emptyDocument(),
        { type: 'add-source', profile, effort: 'medium', at: at(2, 1) },
        'unknown-reference',
      );
    },
  );

  it('« add-source » et « set-source-effort » : niveau de jeu inconnu, refus « invalid-value »', () => {
    const catalog = l2Catalog();
    const effort = 'extreme' as unknown as Effort;
    refuse(
      catalog,
      emptyDocument(),
      { type: 'add-source', profile: 'voice', effort, at: at(2, 1) },
      'invalid-value',
    );
    refuse(
      catalog,
      baseDocument(catalog),
      { type: 'set-source-effort', source: 's3', effort },
      'invalid-value',
    );
  });

  it('« add-source » sur le bord du plan : acceptée', () => {
    const catalog = l2Catalog();
    const after = run(catalog, emptyDocument(), [
      { type: 'add-source', profile: 'voice', effort: 'medium', at: at(20, 0) },
    ]);
    expectPoint(sourcePosition(after, 's1'), 20, 0, 's1');
  });

  it('« move-source » déplace la source sur la grille et rien d’autre', () => {
    const catalog = l2Catalog();
    const before = baseDocument(catalog);
    const after = accepted(
      applyAction(catalog, before, { type: 'move-source', source: 's3', to: at(7.6, 3.4) }),
    );
    // 7,6 / 0,25 = 30,4, soit 7,5 m ; 3,4 / 0,25 = 13,6, soit 3,5 m.
    expectPoint(sourcePosition(after, 's3'), 7.5, 3.5, 's3');
    const expected = clone(before);
    expected.layout.sources.s3 = sourcePosition(after, 's3');
    expect(after).toEqual(expected);
  });

  it('« move-source » : source inconnue, refus « unknown-reference » ; hors du plan, refus « out-of-plan »', () => {
    const catalog = l2Catalog();
    refuse(
      catalog,
      baseDocument(catalog),
      { type: 'move-source', source: 's99', to: at(2, 2) },
      'unknown-reference',
    );
    refuse(
      catalog,
      baseDocument(catalog),
      { type: 'move-source', source: 's3', to: at(2, -0.5) },
      'out-of-plan',
    );
  });

  it('la visée ne dépend pas des positions : la source s’éloigne du micro sans refus', () => {
    const catalog = l2Catalog();
    const after = accepted(
      applyAction(catalog, baseDocument(catalog), {
        type: 'move-source',
        source: 's3',
        to: at(19, 11),
      }),
    );
    expect(after.installation.placements).toEqual([
      { source: 's3', microphone: 'd1', distanceM: 0.1 },
    ]);
  });

  it('« set-source-effort » change le niveau de jeu et rien d’autre', () => {
    const catalog = l2Catalog();
    const before = baseDocument(catalog);
    const after = accepted(
      applyAction(catalog, before, { type: 'set-source-effort', source: 's3', effort: 'low' }),
    );
    const expected = clone(before);
    expected.installation.acousticSources = [{ id: 's3', profile: 'voice', effort: 'low' }];
    expect(after).toEqual(expected);
  });

  it('« set-source-effort » : source inconnue, refus « unknown-reference »', () => {
    const catalog = l2Catalog();
    refuse(
      catalog,
      baseDocument(catalog),
      { type: 'set-source-effort', source: 'd1', effort: 'low' },
      'unknown-reference',
    );
  });

  it('« remove-source » retire la source, sa position et les visées qui la désignent', () => {
    const catalog = l2Catalog();
    const before = baseDocument(catalog);
    const after = accepted(applyAction(catalog, before, { type: 'remove-source', source: 's3' }));
    const expected = clone(before);
    expected.installation.acousticSources = [];
    expected.installation.placements = [];
    expected.layout.sources = {};
    expect(after).toEqual(expected);
  });

  it('« remove-source » : source inconnue, refus « unknown-reference »', () => {
    const catalog = l2Catalog();
    refuse(
      catalog,
      baseDocument(catalog),
      { type: 'remove-source', source: 's99' },
      'unknown-reference',
    );
  });
});

// ---------------------------------------------------------------------------------------------
// Visée
// ---------------------------------------------------------------------------------------------

describe('« aim-microphone » et « unaim-microphone »', () => {
  function unaimed(catalog: Catalog): ProjectDocument {
    return run(catalog, emptyDocument(), BASE_ACTIONS.slice(0, 7));
  }

  it('ajoute la visée du micro et rien d’autre ; le compteur ne bouge pas', () => {
    const catalog = l2Catalog();
    const before = unaimed(catalog);
    const after = accepted(
      applyAction(catalog, before, {
        type: 'aim-microphone',
        microphone: 'd1',
        source: 's3',
        distanceM: 0.3,
      }),
    );
    const expected = clone(before);
    expected.installation.placements = [{ source: 's3', microphone: 'd1', distanceM: 0.3 }];
    expect(after).toEqual(expected);
    expect(after.seq).toBe(7);
  });

  it('remplace la visée du micro : nouvelle distance, puis nouvelle source', () => {
    const catalog = l2Catalog();
    const closer = run(catalog, baseDocument(catalog), [
      { type: 'aim-microphone', microphone: 'd1', source: 's3', distanceM: 0.5 },
    ]);
    expect(closer.installation.placements).toEqual([
      { source: 's3', microphone: 'd1', distanceM: 0.5 },
    ]);
    const other = run(catalog, closer, [
      { type: 'add-source', profile: 'voice', effort: 'medium', at: at(4, 1) },
      { type: 'aim-microphone', microphone: 'd1', source: 's8', distanceM: 2 },
    ]);
    expect(other.installation.placements).toEqual([
      { source: 's8', microphone: 'd1', distanceM: 2 },
    ]);
  });

  // D-044 : « la visée est remplacée à sa place ». Deux micros visés ; viser de nouveau l'un d'eux
  // ne change pas l'ordre de la liste, que ce soit le premier ou le second, vers la même source ou
  // vers une autre.
  it('remplace la visée à sa place dans la liste : l’ordre des visées ne change pas', () => {
    const catalog = l2Catalog();
    // d8 : micro statique en (3 ; 2) ; s9 : seconde voix en (4 ; 1).
    const two = run(catalog, baseDocument(catalog), [
      { type: 'add-device', def: 'cond', at: at(3, 2) },
      { type: 'add-source', profile: 'voice', effort: 'medium', at: at(4, 1) },
      { type: 'aim-microphone', microphone: 'd8', source: 's3', distanceM: 1 },
    ]);
    const order = two.installation.placements.map((placement) => placement.microphone);
    expect([...order].sort()).toEqual(['d1', 'd8']);
    for (const [microphone, source, distanceM] of [
      ['d1', 's3', 0.5],
      ['d1', 's9', 2],
      ['d8', 's3', 0.25],
      ['d8', 's9', 3],
    ] as const) {
      const again = accepted(
        applyAction(catalog, two, { type: 'aim-microphone', microphone, source, distanceM }),
        `viser de nouveau ${microphone}`,
      );
      // Le document d'avant, où seule la visée de ce micro est réécrite, à son rang.
      const expected = clone(two);
      expected.installation.placements = two.installation.placements.map((placement) =>
        placement.microphone === microphone ? { source, microphone, distanceM } : placement,
      );
      expect(again, microphone).toEqual(expected);
      expect(
        again.installation.placements.map((placement) => placement.microphone),
        microphone,
      ).toEqual(order);
    }
  });

  // Le premier micro visé d'abord, puis le second : viser de nouveau le premier le laisse en tête.
  it('viser de nouveau le premier micro le laisse au premier rang', () => {
    const catalog = l2Catalog();
    const two = run(catalog, emptyDocument(), [
      { type: 'add-device', def: 'mic', at: at(2, 2) },
      { type: 'add-device', def: 'cond', at: at(3, 2) },
      { type: 'add-source', profile: 'voice', effort: 'medium', at: at(2, 1) },
      { type: 'aim-microphone', microphone: 'd1', source: 's3', distanceM: 0.1 },
      { type: 'aim-microphone', microphone: 'd2', source: 's3', distanceM: 1 },
      { type: 'aim-microphone', microphone: 'd1', source: 's3', distanceM: 0.5 },
    ]);
    expect(two.installation.placements).toEqual([
      { source: 's3', microphone: 'd1', distanceM: 0.5 },
      { source: 's3', microphone: 'd2', distanceM: 1 },
    ]);
  });

  it('deux micros visent la même source : deux visées', () => {
    const catalog = l2Catalog();
    const after = run(catalog, baseDocument(catalog), [
      { type: 'add-device', def: 'cond', at: at(3, 2) },
      { type: 'aim-microphone', microphone: 'd8', source: 's3', distanceM: 1 },
    ]);
    const aims = after.installation.placements.map(
      (p) => `${p.microphone}>${p.source}@${p.distanceM}`,
    );
    expect(aims.sort()).toEqual(['d1>s3@0.1', 'd8>s3@1']);
  });

  // Bornes : minDistanceM (0,05 m) et maxAimDistanceM (10 m), comprises.
  it.each([0.05, 10])('distance à la borne (%s m) : acceptée', (distanceM) => {
    const catalog = l2Catalog();
    const after = accepted(
      applyAction(catalog, unaimed(catalog), {
        type: 'aim-microphone',
        microphone: 'd1',
        source: 's3',
        distanceM,
      }),
    );
    expect(after.installation.placements).toEqual([{ source: 's3', microphone: 'd1', distanceM }]);
  });

  it.each([0.049, 10.01, 0, -1, Number.NaN, Number.POSITIVE_INFINITY])(
    'distance hors bornes (%s m) : refus « invalid-value »',
    (distanceM) => {
      const catalog = l2Catalog();
      refuse(
        catalog,
        unaimed(catalog),
        { type: 'aim-microphone', microphone: 'd1', source: 's3', distanceM },
        'invalid-value',
      );
    },
  );

  it('les bornes sont lues dans les réglages : distance maximale de 3 m, minimale de 0,5 m', () => {
    const catalog = l2Catalog({ maxAimDistanceM: 3, minDistanceM: 0.5 });
    const before = unaimed(catalog);
    const aim = (distanceM: number): Action => ({
      type: 'aim-microphone',
      microphone: 'd1',
      source: 's3',
      distanceM,
    });
    refuse(catalog, before, aim(5), 'invalid-value');
    refuse(catalog, before, aim(0.1), 'invalid-value');
    expect(applyAction(catalog, before, aim(3)).ok).toBe(true);
    expect(applyAction(catalog, before, aim(0.5)).ok).toBe(true);
  });

  it('appareil sans capsule : refus « not-a-microphone »', () => {
    const catalog = l2Catalog();
    // d2 est un préampli, d4 une guitare (générateur électrique, pas une capsule).
    refuse(
      catalog,
      baseDocument(catalog),
      { type: 'aim-microphone', microphone: 'd2', source: 's3', distanceM: 1 },
      'not-a-microphone',
    );
    refuse(
      catalog,
      baseDocument(catalog),
      { type: 'aim-microphone', microphone: 'd4', source: 's3', distanceM: 1 },
      'not-a-microphone',
    );
  });

  it('micro ou source introuvable : refus « unknown-reference »', () => {
    const catalog = l2Catalog();
    refuse(
      catalog,
      baseDocument(catalog),
      { type: 'aim-microphone', microphone: 'd99', source: 's3', distanceM: 1 },
      'unknown-reference',
    );
    refuse(
      catalog,
      baseDocument(catalog),
      { type: 'aim-microphone', microphone: 'd1', source: 's99', distanceM: 1 },
      'unknown-reference',
    );
    refuse(
      catalog,
      baseDocument(catalog),
      { type: 'unaim-microphone', microphone: 'd99' },
      'unknown-reference',
    );
  });

  it('« unaim-microphone » retire la visée du micro et rien d’autre', () => {
    const catalog = l2Catalog();
    const after = accepted(
      applyAction(catalog, baseDocument(catalog), { type: 'unaim-microphone', microphone: 'd1' }),
    );
    expect(after).toEqual(unaimed(catalog));
  });
});

// ---------------------------------------------------------------------------------------------
// Sondes
// ---------------------------------------------------------------------------------------------

describe('« add-probe » et « remove-probe »', () => {
  it('pose une sonde « p<n> » sur le câble, à la suite des autres', () => {
    const catalog = l2Catalog();
    const before = baseDocument(catalog);
    const after = run(catalog, before, [
      { type: 'add-probe', cable: 'c7' },
      { type: 'add-probe', cable: 'c6' },
    ]);
    const expected = clone(before);
    expected.seq = 9;
    expected.probes = [
      { id: 'p8', cable: 'c7' },
      { id: 'p9', cable: 'c6' },
    ];
    expect(after).toEqual(expected);
  });

  it('retire la sonde désignée et elle seule', () => {
    const catalog = l2Catalog();
    const before = run(catalog, baseDocument(catalog), [
      { type: 'add-probe', cable: 'c7' },
      { type: 'add-probe', cable: 'c6' },
    ]);
    const after = accepted(applyAction(catalog, before, { type: 'remove-probe', probe: 'p8' }));
    const expected = clone(before);
    expected.probes = [{ id: 'p9', cable: 'c6' }];
    expect(after).toEqual(expected);
  });

  it('câble ou sonde introuvable : refus « unknown-reference »', () => {
    const catalog = l2Catalog();
    refuse(
      catalog,
      baseDocument(catalog),
      { type: 'add-probe', cable: 'c99' },
      'unknown-reference',
    );
    // « d1 » est un appareil, pas un câble.
    refuse(catalog, baseDocument(catalog), { type: 'add-probe', cable: 'd1' }, 'unknown-reference');
    refuse(
      catalog,
      baseDocument(catalog),
      { type: 'remove-probe', probe: 'p99' },
      'unknown-reference',
    );
  });
});

// ---------------------------------------------------------------------------------------------
// Identifiants et compteur
// ---------------------------------------------------------------------------------------------

describe('identifiants créés par le moteur', () => {
  it('le plateau de base porte d1, d2, s3, d4, d5, c6, c7 et un compteur à 7', () => {
    const document = baseDocument(l2Catalog());
    expect(document.seq).toBe(7);
    expect(document.installation.devices.map((d) => d.id)).toEqual(['d1', 'd2', 'd4', 'd5']);
    expect(document.installation.acousticSources.map((s) => s.id)).toEqual(['s3']);
    expect(document.installation.cables.map((c) => c.id)).toEqual(['c6', 'c7']);
    expect(Object.keys(document.layout.devices).sort()).toEqual(['d1', 'd2', 'd4', 'd5']);
    expect(Object.keys(document.layout.sources)).toEqual(['s3']);
  });

  it('un seul compteur pour les quatre lettres ; il avance de 1 par objet créé', () => {
    const catalog = l2Catalog();
    let document = emptyDocument();
    const steps: [Action, string][] = [
      [{ type: 'add-source', profile: 'voice', effort: 'low', at: at(1, 1) }, 's1'],
      [{ type: 'add-device', def: 'gtr', at: at(2, 1) }, 'd2'],
      [{ type: 'add-device', def: 'di', at: at(2, 2) }, 'd3'],
      [cable('jack-ts', 1.5, ['d2', 'out'], ['d3', 'in']), 'c4'],
      [{ type: 'add-probe', cable: 'c4' }, 'p5'],
      [{ type: 'add-probe', cable: 'c4' }, 'p6'],
    ];
    steps.forEach(([action], index) => {
      document = accepted(applyAction(catalog, document, action));
      expect(document.seq).toBe(index + 1);
    });
    expect(document.installation.acousticSources[0]?.id).toBe('s1');
    expect(document.installation.devices.map((d) => d.id)).toEqual(['d2', 'd3']);
    expect(document.installation.cables[0]?.id).toBe('c4');
    expect(document.probes.map((p) => p.id)).toEqual(['p5', 'p6']);
  });

  it('un identifiant retiré n’est jamais réemployé ; les actions qui ne créent rien n’avancent pas le compteur', () => {
    const catalog = l2Catalog();
    const after = run(catalog, baseDocument(catalog), [
      { type: 'remove-device', device: 'd5' },
      { type: 'set-param', device: 'd2', param: 'gain', value: 10 },
      { type: 'move-source', source: 's3', to: at(3, 1) },
      { type: 'unaim-microphone', microphone: 'd1' },
      { type: 'add-device', def: 'di', at: at(10, 3) },
    ]);
    expect(after.seq).toBe(8);
    expect(after.installation.devices.map((d) => d.id)).toEqual(['d1', 'd2', 'd4', 'd8']);
  });

  it('un refus n’avance pas le compteur', () => {
    const catalog = l2Catalog();
    const before = baseDocument(catalog);
    expect(
      applyAction(catalog, before, { type: 'add-device', def: 'theremin', at: at(1, 1) }).ok,
    ).toBe(false);
    const after = run(catalog, before, [{ type: 'add-device', def: 'mic', at: at(1, 1) }]);
    expect(after.installation.devices.at(-1)?.id).toBe('d8');
  });
});

// ---------------------------------------------------------------------------------------------
// Pureté
// ---------------------------------------------------------------------------------------------

// Plateau des essais de pureté : le plateau de base, un second préampli d8 en (10 ; 6) et une sonde
// p9 sur c6. Une action de chaque genre, acceptée ou refusée.
function purityRig(catalog: Catalog): ProjectDocument {
  return run(catalog, baseDocument(catalog), [
    { type: 'add-device', def: 'pre', at: at(10, 6) },
    { type: 'add-probe', cable: 'c6' },
  ]);
}

function everyAction(document: ProjectDocument): Action[] {
  return [
    { type: 'new-document', plan: 'club' },
    { type: 'replace-document', document: clone(document) },
    { type: 'add-device', def: 'mic', at: at(1, 1) },
    { type: 'move-device', device: 'd4', part: 'main', to: at(10.5, 2) },
    { type: 'remove-device', device: 'd1' },
    { type: 'set-param', device: 'd2', param: 'gain', value: 12 },
    cable('xlr', 5, ['d5', 'out'], ['d8', 'in']),
    { type: 'set-cable-length', cable: 'c6', lengthM: 10 },
    { type: 'remove-cable', cable: 'c7' },
    { type: 'add-source', profile: 'voice', effort: 'low', at: at(4, 1) },
    { type: 'move-source', source: 's3', to: at(3, 1) },
    { type: 'set-source-effort', source: 's3', effort: 'high' },
    { type: 'remove-source', source: 's3' },
    { type: 'aim-microphone', microphone: 'd1', source: 's3', distanceM: 0.3 },
    { type: 'unaim-microphone', microphone: 'd1' },
    { type: 'add-probe', cable: 'c7' },
    { type: 'remove-probe', probe: 'p9' },
    // Refus.
    { type: 'add-device', def: 'theremin', at: at(1, 1) },
    { type: 'set-param', device: 'd2', param: 'gain', value: 500 },
    cable('jack-ts', 6, ['d5', 'out'], ['d8', 'in']),
    { type: 'move-device', device: 'd4', part: 'main', to: at(-3, 2) },
  ];
}

function objectsOf(value: unknown, into = new Set<object>()): Set<object> {
  if (typeof value === 'object' && value !== null) {
    into.add(value);
    for (const item of Object.values(value) as unknown[]) {
      objectsOf(item, into);
    }
  }
  return into;
}

describe('pureté de applyAction', () => {
  it('ne modifie ni le catalogue ni le document reçus, même gelés en profondeur', () => {
    const catalog = deepFreeze(l2Catalog());
    const document = deepFreeze(purityRig(catalog));
    const catalogBefore = JSON.stringify(catalog);
    const documentBefore = JSON.stringify(document);
    const outcomes = everyAction(document).map((action) => {
      let ok: boolean | null = null;
      expect(() => {
        ok = applyAction(catalog, document, action).ok;
      }, action.type).not.toThrow();
      expect(JSON.stringify(document), action.type).toBe(documentBefore);
      expect(JSON.stringify(catalog), action.type).toBe(catalogBefore);
      return ok;
    });
    // Les 17 genres d'action sont acceptés, les 4 derniers essais sont refusés.
    expect(outcomes).toEqual([...Array<boolean>(17).fill(true), false, false, false, false]);
  });

  it('le document rendu ne partage aucun objet avec le document reçu', () => {
    const catalog = l2Catalog();
    const document = purityRig(catalog);
    const given = objectsOf(document);
    for (const action of everyAction(document).slice(0, 17)) {
      const result = accepted(applyAction(catalog, document, action), action.type);
      for (const item of objectsOf(result)) {
        expect(given.has(item), `${action.type} : objet partagé avec le document reçu`).toBe(false);
      }
    }
  });

  it('« replace-document » rend une copie du document donné, pas le document lui-même', () => {
    const catalog = l2Catalog();
    const given = purityRig(catalog);
    const result = accepted(
      applyAction(catalog, emptyDocument(), { type: 'replace-document', document: given }),
    );
    expect(result).toEqual(given);
    expect(result).not.toBe(given);
    expect(result.installation.devices).not.toBe(given.installation.devices);
  });

  it('même document et même action : même résultat', () => {
    const catalog = l2Catalog();
    const document = purityRig(catalog);
    for (const action of everyAction(document)) {
      const first = JSON.stringify(applyAction(catalog, document, action));
      const second = JSON.stringify(applyAction(l2Catalog(), clone(document), clone(action)));
      expect(second, action.type).toBe(first);
    }
  });
});

// ---------------------------------------------------------------------------------------------
// Action sans effet
// ---------------------------------------------------------------------------------------------

describe('une action qui ne change rien rend « ok » avec un document égal', () => {
  it.each<[string, Action]>([
    [
      'déplacer un appareil sur place',
      { type: 'move-device', device: 'd2', part: 'main', to: at(5, 6) },
    ],
    // (5,05 ; 6,05) retombe sur (5 ; 6) : 5,05 / 0,25 = 20,2 et 6,05 / 0,25 = 24,2.
    [
      'déplacer un appareil vers la même case de grille',
      { type: 'move-device', device: 'd2', part: 'main', to: at(5.05, 6.05) },
    ],
    ['déplacer une source sur place', { type: 'move-source', source: 's3', to: at(2, 1) }],
    [
      'redonner le même niveau de jeu',
      { type: 'set-source-effort', source: 's3', effort: 'medium' },
    ],
    ['redonner la même longueur', { type: 'set-cable-length', cable: 'c6', lengthM: 5 }],
    [
      'redonner la même visée',
      { type: 'aim-microphone', microphone: 'd1', source: 's3', distanceM: 0.1 },
    ],
    [
      'retirer la visée d’un micro qui ne vise rien',
      { type: 'unaim-microphone', microphone: 'd1' },
    ],
  ])('%s', (_what, action) => {
    const catalog = l2Catalog();
    const base = baseDocument(catalog);
    const before = action.type === 'unaim-microphone' ? run(catalog, base, [action]) : base;
    const after = accepted(applyAction(catalog, before, action));
    expect(after).toEqual(before);
    expect(JSON.stringify(after)).toBe(JSON.stringify(before));
  });

  it('redonner à un réglage la valeur qu’il porte déjà', () => {
    const catalog = l2Catalog();
    const before = run(catalog, baseDocument(catalog), [
      { type: 'set-param', device: 'd2', param: 'gain', value: 30 },
    ]);
    const after = accepted(
      applyAction(catalog, before, { type: 'set-param', device: 'd2', param: 'gain', value: 30 }),
    );
    expect(JSON.stringify(after)).toBe(JSON.stringify(before));
  });
});

// ---------------------------------------------------------------------------------------------
// validateDocument et « replace-document »
// ---------------------------------------------------------------------------------------------

// Document invalide : le plateau de base, abîmé à la main.
function broken(catalog: Catalog, damage: (document: ProjectDocument) => void): ProjectDocument {
  const document = clone(purityRig(catalog));
  damage(document);
  return document;
}

// Renomme un appareil partout où le document le cite : seule la forme de l'identifiant est en cause.
function renameDevice(d: ProjectDocument, from: string, to: string): void {
  for (const device of d.installation.devices) {
    device.id = device.id === from ? to : device.id;
  }
  for (const item of d.installation.cables) {
    for (const end of item.ends) {
      end.device = end.device === from ? to : end.device;
    }
  }
  for (const placement of d.installation.placements) {
    placement.microphone = placement.microphone === from ? to : placement.microphone;
  }
  const position = d.layout.devices[from];
  if (position !== undefined) {
    delete d.layout.devices[from];
    d.layout.devices[to] = position;
  }
}

function deviceOf(
  d: ProjectDocument,
  id: string,
): ProjectDocument['installation']['devices'][number] {
  const device = d.installation.devices.find((candidate) => candidate.id === id);
  if (device === undefined) {
    throw new Error(`appareil « ${id} » attendu`);
  }
  return device;
}

function cableOf(
  d: ProjectDocument,
  id: string,
): ProjectDocument['installation']['cables'][number] {
  const found = d.installation.cables.find((candidate) => candidate.id === id);
  if (found === undefined) {
    throw new Error(`câble « ${id} » attendu`);
  }
  return found;
}

type Damage = (document: ProjectDocument) => void;

// Dégâts simples : chacun rompt un seul invariant. Le motif attendu est celui de la partie 8,
// point 3. Rappel du plateau (purityRig) : d1 mic (2 ; 2), d2 pre (5 ; 6), s3 voix (2 ; 1),
// d4 gtr (10 ; 2), d5 di (10 ; 3), c6 XLR 5 m d1-d2, c7 jack 1,5 m d4-d5, d8 pre (10 ; 6),
// p9 sur c6, compteur à 9.
const DAMAGE = {
  // Forme du document.
  format: (d) => void Object.assign(d, { format: 'autre-format' }),
  version: (d) => void Object.assign(d, { version: 2 }),
  seqTooLow: (d) => void (d.seq = 8),
  seqNotInteger: (d) => void (d.seq = 9.5),
  missingPosition: (d) => void delete d.layout.devices.d2,
  // Partie 8.5, point 30 : une seconde visée pour le micro d1, qui vise déjà s3 à 0,1 m. La
  // distance de 0,5 m est dans les bornes : seule l'unicité est en cause.
  twoAimsForOneMicrophone: (d) =>
    void d.installation.placements.push({ source: 's3', microphone: 'd1', distanceM: 0.5 }),
  // Références.
  unknownPlan: (d) => void (d.plan = 'stadium'),
  unknownModel: (d) => void (deviceOf(d, 'd8').def = 'theremin'),
  // Micro visé sans capsule : d8 est une entrée micro, sans câble ni autre dégât possible.
  aimedWithoutCapsule: (d) =>
    void (d.installation.placements = [{ source: 's3', microphone: 'd8', distanceM: 0.1 }]),
  // Valeurs.
  gainTooHigh: (d) => void (deviceOf(d, 'd2').params = { gain: 500 }),
  lengthOffList: (d) => void (cableOf(d, 'c6').lengthM = 7),
  sourcePositionNotFinite: (d) => void (d.layout.sources.s3 = { xM: Number.NaN, yM: 1 }),
  // Positions.
  deviceOutOfPlan: (d) => void (d.layout.devices.d8 = { main: { xM: 30, yM: 6 } }),
  // Branchements.
  reversedXlr: (d) => void (cableOf(d, 'c6').ends = [port('d2', 'in'), port('d1', 'out')]),
  // Longueurs : 2,5 m est une longueur du câble XLR, trop courte pour les 5 m de d1 à d2.
  tooShort: (d) => void (cableOf(d, 'c6').lengthM = 2.5),
} satisfies Record<string, Damage>;

const BROKEN: [string, Damage, ActionRejection][] = [
  // --- « invalid-document » : format ou version inattendus, position manquante ou sans objet,
  // identifiant en double ou mal formé, compteur trop bas.
  ['format inconnu', DAMAGE.format, 'invalid-document'],
  ['version inconnue', DAMAGE.version, 'invalid-document'],
  ['appareil sans position', (d) => void delete d.layout.devices.d2, 'invalid-document'],
  [
    'appareil dont la partie « main » n’a pas de position',
    (d) => void (d.layout.devices.d2 = {}),
    'invalid-document',
  ],
  ['source sans position', (d) => void delete d.layout.sources.s3, 'invalid-document'],
  [
    'position sans appareil',
    (d) => void (d.layout.devices.d7 = { main: { xM: 1, yM: 1 } }),
    'invalid-document',
  ],
  [
    'position sans source',
    (d) => void (d.layout.sources.s7 = { xM: 1, yM: 1 }),
    'invalid-document',
  ],
  [
    'position d’une partie que le modèle n’a pas',
    (d) => void (d.layout.devices.d2 = { main: { xM: 5, yM: 6 }, lid: { xM: 5, yM: 6 } }),
    'invalid-document',
  ],
  [
    'deux appareils de même identifiant',
    (d) => void d.installation.devices.push({ id: 'd4', def: 'gtr', params: {} }),
    'invalid-document',
  ],
  [
    'deux câbles de même identifiant',
    // Second câble « c7 », bien branché par ailleurs : d5.out vers d8.in, 3 m, XLR de 5 m.
    (d) =>
      void d.installation.cables.push({
        id: 'c7',
        def: 'xlr',
        lengthM: 5,
        ends: [port('d5', 'out'), port('d8', 'in')],
      }),
    'invalid-document',
  ],
  [
    'deux sources de même identifiant',
    (d) => void d.installation.acousticSources.push({ id: 's3', profile: 'voice', effort: 'low' }),
    'invalid-document',
  ],
  [
    'deux sondes de même identifiant',
    (d) => void d.probes.push({ id: 'p9', cable: 'c7' }),
    'invalid-document',
  ],
  // Le plus grand numéro employé est 9 (sonde p9) : un compteur à 8 est trop bas.
  ['compteur inférieur au plus grand numéro employé', DAMAGE.seqTooLow, 'invalid-document'],
  ['compteur à zéro sur un plateau garni', (d) => void (d.seq = 0), 'invalid-document'],
  // Partie 8, point 21 (a) : « seq entier positif ou nul ».
  ['compteur non entier (9,5)', DAMAGE.seqNotInteger, 'invalid-document'],
  ['compteur négatif', (d) => void (d.seq = -1), 'invalid-document'],
  // Forme des identifiants (partie 8, point 2) : lettre du genre d'objet, puis un entier d'au moins
  // 1, sans zéro de tête.
  [
    'identifiant d’appareil avec un zéro de tête (« d04 »)',
    (d) => renameDevice(d, 'd4', 'd04'),
    'invalid-document',
  ],
  [
    'identifiant d’appareil de numéro zéro (« d0 »)',
    (d) => renameDevice(d, 'd4', 'd0'),
    'invalid-document',
  ],
  [
    'identifiant d’appareil sans numéro (« d »)',
    (d) => renameDevice(d, 'd4', 'd'),
    'invalid-document',
  ],
  [
    'identifiant d’appareil suivi d’une lettre (« d4a »)',
    (d) => renameDevice(d, 'd4', 'd4a'),
    'invalid-document',
  ],
  [
    'identifiant d’appareil en majuscule (« D4 »)',
    (d) => renameDevice(d, 'd4', 'D4'),
    'invalid-document',
  ],
  [
    'identifiant d’appareil à virgule (« d4.5 »)',
    (d) => renameDevice(d, 'd4', 'd4.5'),
    'invalid-document',
  ],
  [
    'identifiant d’appareil d’une autre lettre (« x4 »)',
    (d) => renameDevice(d, 'd4', 'x4'),
    'invalid-document',
  ],
  [
    'appareil qui porte la lettre d’un câble (« c4 »)',
    (d) => renameDevice(d, 'd4', 'c4'),
    'invalid-document',
  ],
  [
    'identifiant d’appareil en toutes lettres',
    (d) => renameDevice(d, 'd4', 'guitare'),
    'invalid-document',
  ],
  [
    'câble qui porte la lettre d’un appareil (« d7 »)',
    (d) => void (cableOf(d, 'c7').id = 'd7'),
    'invalid-document',
  ],
  [
    'source d’identifiant mal formé (« voix »)',
    (d) => {
      d.installation.acousticSources = [{ id: 'voix', profile: 'voice', effort: 'medium' }];
      d.installation.placements = [{ source: 'voix', microphone: 'd1', distanceM: 0.1 }];
      d.layout.sources = { voix: { xM: 2, yM: 1 } };
    },
    'invalid-document',
  ],
  [
    'sonde d’identifiant mal formé (« p09 »)',
    (d) => void (d.probes = [{ id: 'p09', cable: 'c6' }]),
    'invalid-document',
  ],

  // Partie 8.5, point 30 (D-045) : deux visées du même micro, à l'étape (a) du point 21 (unicité).
  // L'action « aim-microphone » remplace la visée du micro : un document qui en porte deux pour le
  // même micro ne peut venir que d'un fichier écrit à la main.
  [
    'deux visées du même micro, vers la même source',
    DAMAGE.twoAimsForOneMicrophone,
    'invalid-document',
  ],
  [
    'deux visées du même micro, écrites à l’identique',
    (d) => void d.installation.placements.push({ source: 's3', microphone: 'd1', distanceM: 0.1 }),
    'invalid-document',
  ],
  [
    'deux visées du même micro, vers deux sources',
    // Seconde voix s10 en (3 ; 1), bien formée par ailleurs ; le compteur suit.
    (d) => {
      d.installation.acousticSources.push({ id: 's10', profile: 'voice', effort: 'medium' });
      d.layout.sources.s10 = { xM: 3, yM: 1 };
      d.installation.placements.push({ source: 's10', microphone: 'd1', distanceM: 0.5 });
      d.seq = 10;
    },
    'invalid-document',
  ],

  // --- « unknown-reference » : plan, modèle, port, câble, source ou profil introuvable.
  ['plan inconnu du catalogue', DAMAGE.unknownPlan, 'unknown-reference'],
  ['appareil de modèle inconnu', DAMAGE.unknownModel, 'unknown-reference'],
  ['câble de modèle inconnu', (d) => void (cableOf(d, 'c7').def = 'fiber'), 'unknown-reference'],
  [
    'câble sur un port qui n’existe pas',
    (d) => void (cableOf(d, 'c7').ends = [port('d4', 'out'), port('d5', 'aux')]),
    'unknown-reference',
  ],
  [
    'câble sur un appareil absent',
    (d) => void (cableOf(d, 'c7').ends = [port('d4', 'out'), port('d99', 'in')]),
    'unknown-reference',
  ],
  [
    'sonde sur un câble absent',
    (d) => void (d.probes = [{ id: 'p9', cable: 'c99' }]),
    'unknown-reference',
  ],
  [
    'source de profil inconnu',
    (d) =>
      void (d.installation.acousticSources = [{ id: 's3', profile: 'choir', effort: 'medium' }]),
    'unknown-reference',
  ],
  [
    'visée d’une source absente',
    (d) => void (d.installation.placements = [{ source: 's99', microphone: 'd1', distanceM: 0.1 }]),
    'unknown-reference',
  ],
  [
    'visée par un micro absent',
    (d) => void (d.installation.placements = [{ source: 's3', microphone: 'd99', distanceM: 0.1 }]),
    'unknown-reference',
  ],
  // Partie 8, point 21 (b) : « un profil non acoustique compte comme introuvable ». Le profil
  // « tone » du catalogue de test est électrique.
  [
    'source de profil non acoustique',
    (d) =>
      void (d.installation.acousticSources = [{ id: 's3', profile: 'tone', effort: 'medium' }]),
    'unknown-reference',
  ],
  // Partie 8, points 6 et 21 (b) : un réglage introuvable est une référence inconnue.
  [
    'réglage que le modèle n’a pas',
    (d) => void (deviceOf(d, 'd2').params = { tilt: 3 }),
    'unknown-reference',
  ],

  // --- « invalid-value » : réglage hors bornes ou du mauvais genre, distance de visée hors bornes,
  // longueur de câble hors liste, niveau de jeu inconnu.
  ['gain au-dessus du maximum', DAMAGE.gainTooHigh, 'invalid-value'],
  ['gain sous le minimum', (d) => void (deviceOf(d, 'd2').params = { gain: -21 }), 'invalid-value'],
  [
    'texte pour un gain',
    (d) => void (deviceOf(d, 'd2').params = { gain: 'fort' }),
    'invalid-value',
  ],
  [
    'nombre pour un booléen',
    (d) => void (deviceOf(d, 'd2').params = { phantom: 1 }),
    'invalid-value',
  ],
  [
    'distance de visée sous le minimum (0,01 m)',
    (d) => void (d.installation.placements = [{ source: 's3', microphone: 'd1', distanceM: 0.01 }]),
    'invalid-value',
  ],
  [
    'distance de visée au-dessus du maximum (50 m)',
    (d) => void (d.installation.placements = [{ source: 's3', microphone: 'd1', distanceM: 50 }]),
    'invalid-value',
  ],
  // 7 m couvrirait les 5 m de d1 à d2, mais le câble XLR de test n'existe pas en 7 m.
  ['longueur de câble absente de la liste du modèle', DAMAGE.lengthOffList, 'invalid-value'],
  [
    'niveau de jeu inconnu',
    (d) =>
      void (d.installation.acousticSources = [
        { id: 's3', profile: 'voice', effort: 'extreme' as unknown as Effort },
      ]),
    'invalid-value',
  ],

  // Partie 8, point 20 : une position non finie est une valeur invalide, pas une position hors du
  // plan.
  [
    'position d’appareil qui n’est pas un nombre',
    (d) => void (d.layout.devices.d8 = { main: { xM: Number.NaN, yM: 6 } }),
    'invalid-value',
  ],
  [
    'position d’appareil infinie',
    (d) => void (d.layout.devices.d8 = { main: { xM: 10, yM: Number.POSITIVE_INFINITY } }),
    'invalid-value',
  ],
  ['position de source qui n’est pas un nombre', DAMAGE.sourcePositionNotFinite, 'invalid-value'],

  // --- Positions.
  ['appareil hors du plan', DAMAGE.deviceOutOfPlan, 'out-of-plan'],
  ['source hors du plan', (d) => void (d.layout.sources.s3 = { xM: 2, yM: -4 }), 'out-of-plan'],

  // --- Branchements.
  [
    'câble sur une embase d’un autre connecteur',
    // Le câble coaxial existe en 3 m : seule l'embase ne convient pas.
    (d) => void Object.assign(cableOf(d, 'c7'), { def: 'bnc', lengthM: 3 }),
    'connector-mismatch',
  ],
  ['câble XLR à l’envers', DAMAGE.reversedXlr, 'gender-mismatch'],
  [
    'deux câbles sur le même port',
    // d1 en (2 ; 2), d8 en (10 ; 6) : 8,94 m, un câble de 20 m suffit. Le compteur suit.
    (d) => {
      d.installation.cables.push({
        id: 'c10',
        def: 'xlr',
        lengthM: 20,
        ends: [port('d1', 'out'), port('d8', 'in')],
      });
      d.seq = 10;
    },
    'port-occupied',
  ],

  // --- Longueurs.
  ['câble plus court que la distance', DAMAGE.tooShort, 'cable-too-short'],

  // --- Visée.
  [
    'visée par un appareil sans capsule',
    (d) => void (d.installation.placements = [{ source: 's3', microphone: 'd2', distanceM: 0.1 }]),
    'not-a-microphone',
  ],
  ['visée par une entrée micro sans câble', DAMAGE.aimedWithoutCapsule, 'not-a-microphone'],
];

// Ordre des contrôles (partie 8, points 3 et 21) : (a) forme du document, (b) références, puis
// micro visé sans capsule, (c) valeurs, (d) positions, (e) branchements, (f) longueurs. Deux dégâts
// à la fois, jamais de la même étape : le motif est celui du premier contrôle.
const BROKEN_TWICE: [string, Damage, Damage, ActionRejection][] = [
  ['forme avant références', DAMAGE.version, DAMAGE.unknownPlan, 'invalid-document'],
  ['forme avant valeurs', DAMAGE.seqTooLow, DAMAGE.gainTooHigh, 'invalid-document'],
  ['forme avant longueurs', DAMAGE.format, DAMAGE.tooShort, 'invalid-document'],
  ['références avant valeurs', DAMAGE.unknownModel, DAMAGE.gainTooHigh, 'unknown-reference'],
  ['références avant positions', DAMAGE.unknownPlan, DAMAGE.deviceOutOfPlan, 'unknown-reference'],
  ['valeurs avant positions', DAMAGE.gainTooHigh, DAMAGE.deviceOutOfPlan, 'invalid-value'],
  ['valeurs avant branchements', DAMAGE.gainTooHigh, DAMAGE.reversedXlr, 'invalid-value'],
  ['positions avant branchements', DAMAGE.deviceOutOfPlan, DAMAGE.reversedXlr, 'out-of-plan'],
  ['positions avant longueurs', DAMAGE.deviceOutOfPlan, DAMAGE.tooShort, 'out-of-plan'],
  ['branchements avant longueurs', DAMAGE.reversedXlr, DAMAGE.tooShort, 'gender-mismatch'],
  // Partie 8, point 21.
  [
    'forme (position manquante) avant références',
    DAMAGE.missingPosition,
    DAMAGE.unknownModel,
    'invalid-document',
  ],
  [
    'forme (compteur non entier) avant valeurs',
    DAMAGE.seqNotInteger,
    DAMAGE.gainTooHigh,
    'invalid-document',
  ],
  [
    'forme (position manquante) avant positions',
    DAMAGE.missingPosition,
    DAMAGE.deviceOutOfPlan,
    'invalid-document',
  ],
  ['références avant branchements', DAMAGE.unknownModel, DAMAGE.reversedXlr, 'unknown-reference'],
  ['références avant longueurs', DAMAGE.unknownModel, DAMAGE.tooShort, 'unknown-reference'],
  [
    'micro sans capsule avant valeurs',
    DAMAGE.aimedWithoutCapsule,
    DAMAGE.gainTooHigh,
    'not-a-microphone',
  ],
  [
    'micro sans capsule avant positions',
    DAMAGE.aimedWithoutCapsule,
    DAMAGE.deviceOutOfPlan,
    'not-a-microphone',
  ],
  [
    'micro sans capsule avant branchements',
    DAMAGE.aimedWithoutCapsule,
    DAMAGE.reversedXlr,
    'not-a-microphone',
  ],
  [
    'valeurs (position non finie) avant positions',
    DAMAGE.sourcePositionNotFinite,
    DAMAGE.deviceOutOfPlan,
    'invalid-value',
  ],
  ['valeurs avant longueurs', DAMAGE.gainTooHigh, DAMAGE.tooShort, 'invalid-value'],
  // Partie 8.5, point 30 : deux visées du même micro sont une rupture de forme, étape (a).
  [
    'forme (deux visées du même micro) avant références',
    DAMAGE.twoAimsForOneMicrophone,
    DAMAGE.unknownModel,
    'invalid-document',
  ],
  [
    'forme (deux visées du même micro) avant valeurs',
    DAMAGE.twoAimsForOneMicrophone,
    DAMAGE.gainTooHigh,
    'invalid-document',
  ],
  [
    'forme (deux visées du même micro) avant positions',
    DAMAGE.twoAimsForOneMicrophone,
    DAMAGE.deviceOutOfPlan,
    'invalid-document',
  ],
  [
    'forme (deux visées du même micro) avant longueurs',
    DAMAGE.twoAimsForOneMicrophone,
    DAMAGE.tooShort,
    'invalid-document',
  ],
];

// L'objet attendu à cet endroit du plateau ; son absence est une erreur du test, pas un cas.
function present<T extends object>(value: T | undefined): T {
  if (value === undefined) {
    throw new Error('objet attendu dans le plateau');
  }
  return value;
}

// Champs en trop, un par niveau du document. Plateau « purityRig » : d1 mic, c6 d1-d2, s3, p9.
const EXTRA_FIELDS: [string, Damage][] = [
  ['au premier niveau', (d) => void Object.assign(d, { comment: 'note du formateur' })],
  ['dans l’installation', (d) => void Object.assign(d.installation, { comment: 'note' })],
  ['dans la disposition', (d) => void Object.assign(d.layout, { comment: 2 })],
  ['dans un appareil', (d) => void Object.assign(deviceOf(d, 'd1'), { comment: 'note' })],
  ['dans un câble', (d) => void Object.assign(cableOf(d, 'c6'), { comment: 'note' })],
  [
    'dans une extrémité de câble',
    (d) => void Object.assign(cableOf(d, 'c6').ends[0], { comment: 'note' }),
  ],
  [
    'dans une source acoustique',
    (d) => void Object.assign(present(d.installation.acousticSources[0]), { comment: 'note' }),
  ],
  [
    'dans une visée',
    (d) => void Object.assign(present(d.installation.placements[0]), { comment: 'note' }),
  ],
  ['dans une sonde', (d) => void Object.assign(present(d.probes[0]), { comment: 'note' })],
  [
    'dans la position d’une source',
    (d) => void Object.assign(present(d.layout.sources.s3), { comment: 0 }),
  ],
  [
    'dans la position d’un appareil',
    (d) => void Object.assign(present(d.layout.devices.d1?.main), { comment: 0 }),
  ],
];

describe('validateDocument', () => {
  it('accepte un document vide et un plateau construit par des actions', () => {
    const catalog = l2Catalog();
    expect(validateDocument(catalog, emptyDocument())).toEqual({
      ok: true,
      document: emptyDocument(),
    });
    const rig = purityRig(catalog);
    expect(validateDocument(catalog, rig)).toEqual({ ok: true, document: rig });
  });

  it('accepte le document rendu par chaque action acceptée', () => {
    const catalog = l2Catalog();
    const rig = purityRig(catalog);
    for (const action of everyAction(rig).slice(0, 17)) {
      const after = accepted(applyAction(catalog, rig, action), action.type);
      expect(validateDocument(catalog, after).ok, action.type).toBe(true);
    }
  });

  // Partie 8, point 2 : « seq » est le dernier numéro attribué, supérieur ou égal à tout numéro.
  it('accepte un compteur égal au plus grand numéro employé, ou en avance sur lui', () => {
    const catalog = l2Catalog();
    const rig = purityRig(catalog);
    expect(rig.seq).toBe(9);
    expect(rig.probes).toEqual([{ id: 'p9', cable: 'c6' }]);
    expect(validateDocument(catalog, rig).ok).toBe(true);
    expect(validateDocument(catalog, { ...rig, seq: 10 }).ok).toBe(true);
    expect(validateDocument(catalog, { ...rig, seq: 500 }).ok).toBe(true);
  });

  it('accepte des objets posés sur les bords du plan', () => {
    const catalog = l2Catalog();
    const rig = clone(purityRig(catalog));
    rig.layout.devices.d8 = { main: { xM: 20, yM: 12 } };
    rig.layout.sources.s3 = { xM: 0, yM: 0 };
    expect(validateDocument(catalog, rig).ok).toBe(true);
  });

  // Partie 8.5, point 30 : l'unicité porte sur le micro, pas sur la source. Deux micros qui visent
  // la même source restent un document valide (témoin du refus « deux visées du même micro »).
  it('accepte deux micros qui visent la même source', () => {
    const catalog = l2Catalog();
    // Micro statique d10 en (3 ; 2), qui vise s3 à 1 m ; d1 vise déjà s3 à 0,1 m.
    const rig = run(catalog, purityRig(catalog), [
      { type: 'add-device', def: 'cond', at: at(3, 2) },
      { type: 'aim-microphone', microphone: 'd10', source: 's3', distanceM: 1 },
    ]);
    expect(rig.installation.placements).toEqual([
      { source: 's3', microphone: 'd1', distanceM: 0.1 },
      { source: 's3', microphone: 'd10', distanceM: 1 },
    ]);
    expect(validateDocument(catalog, rig)).toEqual({ ok: true, document: rig });
  });

  // D-044, « Document importé » : « les champs en trop sont ignorés ». Partie 8.5, point 32 :
  // validateDocument « ignore un champ en trop et rend le document sans lui ». C'est une seconde
  // barrière, atteinte par un appel direct au moteur (le fichier, lui, est refusé par le schéma).
  it.each(EXTRA_FIELDS)('champ en trop %s : accepté, et rendu sans ce champ', (_where, add) => {
    const catalog = l2Catalog();
    const rig = purityRig(catalog);
    const document = broken(catalog, add);
    // Le dégât a bien ajouté un champ, et rien d'autre.
    expect(JSON.stringify(document)).toContain('"comment"');
    expect(document).not.toEqual(rig);
    const before = JSON.stringify(document);
    const result = validateDocument(catalog, document);
    const checked = accepted(result);
    expect(checked).toEqual(rig);
    expect(JSON.stringify(checked)).toBe(JSON.stringify(rig));
    expect(JSON.stringify(checked)).not.toContain('"comment"');
    // Le document reçu n'est pas modifié : c'est le rendu qui est nettoyé.
    expect(JSON.stringify(document)).toBe(before);
  });

  it('champs en trop à tous les niveaux à la fois : rendu sans aucun d’eux', () => {
    const catalog = l2Catalog();
    const rig = purityRig(catalog);
    const document = broken(catalog, (d) => EXTRA_FIELDS.forEach(([, add]) => add(d)));
    const checked = accepted(validateDocument(catalog, document));
    expect(JSON.stringify(checked)).toBe(JSON.stringify(rig));
  });

  // Un champ en trop n'excuse rien : le même document, avec en plus un invariant rompu, est refusé
  // pour cet invariant.
  it('champ en trop et invariant rompu : le refus reste celui de l’invariant', () => {
    const catalog = l2Catalog();
    const document = broken(catalog, (d) => {
      Object.assign(d, { comment: 'note du formateur' });
      DAMAGE.format(d);
    });
    expectRejected(validateDocument(catalog, document), 'invalid-document');
  });

  it.each(BROKEN)('%s : refus', (_what, damage, code) => {
    const catalog = l2Catalog();
    const document = broken(catalog, damage);
    const before = JSON.stringify(document);
    const result = validateDocument(catalog, document);
    expect(expectRejected(result, code).length).toBeGreaterThan(0);
    expect(JSON.stringify(document)).toBe(before);
  });

  it.each(BROKEN_TWICE)(
    'ordre des contrôles, %s : le premier invariant rompu donne le motif',
    (_what, first, second, code) => {
      const catalog = l2Catalog();
      // Les deux dégâts sont appliqués dans un ordre puis dans l'autre : l'ordre des contrôles ne
      // dépend pas de l'ordre d'écriture.
      for (const damages of [
        [first, second],
        [second, first],
      ]) {
        const document = broken(catalog, (d) => damages.forEach((damage) => damage(d)));
        expectRejected(validateDocument(catalog, document), code);
      }
    },
  );

  // Valeurs avant longueurs : un câble XLR de 3 m n'existe pas (valeur hors liste) et ne couvrirait
  // pas les 5 m (trop court). Le motif est celui de la valeur.
  it('ordre des contrôles : une longueur hors liste ET trop courte est une valeur invalide', () => {
    const catalog = l2Catalog();
    const document = broken(catalog, (d) => void (cableOf(d, 'c6').lengthM = 3));
    expectRejected(validateDocument(catalog, document), 'invalid-value');
  });
});

describe('« replace-document »', () => {
  it('remplace le plateau par le document donné, s’il est valide', () => {
    const catalog = l2Catalog();
    const given = purityRig(catalog);
    const other = run(catalog, emptyDocument('club'), [
      { type: 'add-device', def: 'mic', at: at(1, 1) },
    ]);
    expect(
      accepted(applyAction(catalog, other, { type: 'replace-document', document: given })),
    ).toEqual(given);
  });

  // Même seconde barrière par l'action : le plateau posé est le document donné, sans le champ en
  // trop.
  it.each(EXTRA_FIELDS)('document donné avec un champ en trop %s : posé sans lui', (_w, add) => {
    const catalog = l2Catalog();
    const rig = purityRig(catalog);
    const after = accepted(
      applyAction(catalog, emptyDocument('club'), {
        type: 'replace-document',
        document: broken(catalog, add),
      }),
    );
    expect(JSON.stringify(after)).toBe(JSON.stringify(rig));
  });

  it.each(BROKEN)(
    'document invalide (%s) : refus du même motif que validateDocument',
    (_what, damage, code) => {
      const catalog = l2Catalog();
      const current = baseDocument(catalog);
      refuse(
        catalog,
        current,
        { type: 'replace-document', document: broken(catalog, damage) },
        code,
      );
    },
  );

  it.each(BROKEN_TWICE)(
    'document deux fois invalide (%s) : motif du premier invariant rompu',
    (_what, first, second, code) => {
      const catalog = l2Catalog();
      const document = broken(catalog, (d) => {
        second(d);
        first(d);
      });
      refuse(catalog, baseDocument(catalog), { type: 'replace-document', document }, code);
    },
  );
});

// ---------------------------------------------------------------------------------------------
// Document relu d'un fichier JSON (D-044, « Document importé »)
// ---------------------------------------------------------------------------------------------

// JSON n'écrit ni NaN ni l'infini : JSON.stringify les remplace par « null ». Un document dont une
// coordonnée n'est pas un nombre fini revient donc d'un fichier, ou du stockage du navigateur, avec
// « null » à cette place. D-044 : « un nombre illisible donne invalid-value » ; l'objet de la
// position est bien là, c'est son nombre qui manque (partie 8, point 20 : une position non finie
// est une valeur invalide).
function nullCoordinate(point: Point | undefined, key: 'xM' | 'yM'): void {
  if (point === undefined) {
    throw new Error('position attendue');
  }
  Object.assign(point, { [key]: null });
}

const NULL_COORDINATE = {
  deviceX: (d) => nullCoordinate(d.layout.devices.d8?.main, 'xM'),
  deviceY: (d) => nullCoordinate(d.layout.devices.d8?.main, 'yM'),
  wiredDeviceX: (d) => nullCoordinate(d.layout.devices.d1?.main, 'xM'),
  sourceX: (d) => nullCoordinate(d.layout.sources.s3, 'xM'),
  sourceY: (d) => nullCoordinate(d.layout.sources.s3, 'yM'),
} satisfies Record<string, Damage>;

const NULL_COORDINATES: [string, Damage][] = [
  ['abscisse d’un appareil sans câble', NULL_COORDINATE.deviceX],
  ['ordonnée d’un appareil sans câble', NULL_COORDINATE.deviceY],
  ['abscisse d’un appareil câblé', NULL_COORDINATE.wiredDeviceX],
  ['abscisse d’une source', NULL_COORDINATE.sourceX],
  ['ordonnée d’une source', NULL_COORDINATE.sourceY],
];

describe('document repassé par JSON avec une coordonnée « null »', () => {
  it.each(NULL_COORDINATES)('%s : validateDocument refuse, « invalid-value »', (_what, damage) => {
    const catalog = l2Catalog();
    const document = broken(catalog, damage);
    const before = JSON.stringify(document);
    expect(() => validateDocument(catalog, document)).not.toThrow();
    expectRejected(validateDocument(catalog, document), 'invalid-value');
    expect(JSON.stringify(document)).toBe(before);
  });

  it.each(NULL_COORDINATES)(
    '%s : « replace-document » refuse, « invalid-value », le plateau reste',
    (_what, damage) => {
      const catalog = l2Catalog();
      refuse(
        catalog,
        baseDocument(catalog),
        { type: 'replace-document', document: broken(catalog, damage) },
        'invalid-value',
      );
    },
  );

  // Le trajet complet : un document porteur d'un NaN ou d'un infini, écrit en JSON puis relu.
  it.each<[string, Damage, (d: ProjectDocument) => unknown]>([
    [
      'NaN dans une position de source',
      DAMAGE.sourcePositionNotFinite,
      (d) => d.layout.sources.s3?.xM,
    ],
    [
      'infini dans une position d’appareil',
      (d) => void (d.layout.devices.d8 = { main: { xM: 10, yM: Number.POSITIVE_INFINITY } }),
      (d) => d.layout.devices.d8?.main?.yM,
    ],
  ])('%s, écrit en JSON puis relu : « invalid-value »', (_what, damage, coordinate) => {
    const catalog = l2Catalog();
    const reread = JSON.parse(JSON.stringify(broken(catalog, damage))) as ProjectDocument;
    // Contrôle du test : le passage par JSON a bien écrit « null ».
    expect(coordinate(reread)).toBeNull();
    expectRejected(validateDocument(catalog, reread), 'invalid-value');
    refuse(
      catalog,
      baseDocument(catalog),
      { type: 'replace-document', document: reread },
      'invalid-value',
    );
  });

  // Ordre des contrôles (partie 8, point 21) : la forme et les références passent avant les
  // valeurs, les valeurs avant les positions.
  it.each<[string, Damage, ActionRejection]>([
    ['forme avant la coordonnée illisible', DAMAGE.version, 'invalid-document'],
    ['références avant la coordonnée illisible', DAMAGE.unknownPlan, 'unknown-reference'],
    [
      'coordonnée illisible avant un appareil hors du plan',
      DAMAGE.deviceOutOfPlan,
      'invalid-value',
    ],
    ['coordonnée illisible avant un câble trop court', DAMAGE.tooShort, 'invalid-value'],
  ])('ordre des contrôles, %s', (_what, other, code) => {
    const catalog = l2Catalog();
    // La coordonnée illisible est celle de la source : l'autre dégât touche un autre objet.
    const document = broken(catalog, (d) => {
      other(d);
      NULL_COORDINATE.sourceX(d);
    });
    expectRejected(validateDocument(catalog, document), code);
  });
});

// ---------------------------------------------------------------------------------------------
// Action illisible (D-044)
// ---------------------------------------------------------------------------------------------

// D-044 : « Action ou requête illisible : refus invalid-value ou réponse error, jamais
// d'exception ». Une action arrive d'un message du Worker : rien ne garantit sa forme.
// Le plateau est celui de purityRig, gelé : d8 est un préampli sans câble, en (10 ; 6).
function applyUnreadable(given: unknown): ActionResult {
  const catalog = l2Catalog();
  const document = deepFreeze(purityRig(catalog));
  const before = JSON.stringify(document);
  let result: ActionResult;
  try {
    result = applyAction(catalog, document, given as Action);
  } catch (error) {
    throw new Error(`exception au lieu d'un refus : ${String(error)}`, { cause: error });
  }
  expect(JSON.stringify(document), 'le document reçu a changé').toBe(before);
  return result;
}

describe('action illisible : un refus, jamais une exception', () => {
  it.each<[string, unknown]>([
    ['null', null],
    ['undefined', undefined],
    ['un nombre', 42],
    ['un texte', 'add-device'],
    ['un booléen', true],
    ['une liste vide', []],
    ['une liste d’actions', [{ type: 'add-device', def: 'mic', at: at(1, 1) }]],
    ['un objet vide', {}],
    ['un objet sans « type »', { def: 'mic', at: at(1, 1) }],
    ['un « type » null', { type: null, def: 'mic', at: at(1, 1) }],
    ['un « type » qui est un nombre', { type: 3, def: 'mic', at: at(1, 1) }],
    ['un « type » vide', { type: '', def: 'mic', at: at(1, 1) }],
    ['un « type » inconnu', { type: 'paint-device', device: 'd1' }],
    ['un « type » en majuscules', { type: 'ADD-DEVICE', def: 'mic', at: at(1, 1) }],
    ['un « type » du protocole, pas une action', { type: 'undo' }],
  ])('%s : « invalid-value », le document reste', (_what, given) => {
    expectRejected(applyUnreadable(given), 'invalid-value');
  });

  // Action d'un genre connu, références justes, mais une valeur manque ou n'a pas le bon genre :
  // c'est une valeur invalide (partie 8, point 3 : réglage du mauvais genre, distance, longueur,
  // niveau de jeu ; point 20 : position qui n'est pas un nombre fini).
  it.each<[string, unknown]>([
    ['« add-device » sans position', { type: 'add-device', def: 'mic' }],
    ['« add-device », position null', { type: 'add-device', def: 'mic', at: null }],
    ['« add-device », position en texte', { type: 'add-device', def: 'mic', at: '4;2' }],
    [
      '« add-device », abscisse en texte',
      { type: 'add-device', def: 'mic', at: { xM: '4', yM: 2 } },
    ],
    [
      '« add-device », ordonnée null (NaN repassé par JSON)',
      { type: 'add-device', def: 'mic', at: { xM: 4, yM: null } },
    ],
    ['« add-device », position sans ordonnée', { type: 'add-device', def: 'mic', at: { xM: 4 } }],
    ['« move-device » sans position', { type: 'move-device', device: 'd8', part: 'main' }],
    [
      '« move-device », abscisse null',
      { type: 'move-device', device: 'd8', part: 'main', to: { xM: null, yM: 6 } },
    ],
    ['« move-source » sans position', { type: 'move-source', source: 's3' }],
    ['« move-source », position en texte', { type: 'move-source', source: 's3', to: 'ici' }],
    ['« add-source » sans position', { type: 'add-source', profile: 'voice', effort: 'low' }],
    ['« add-source » sans niveau de jeu', { type: 'add-source', profile: 'voice', at: at(4, 1) }],
    [
      '« add-source », niveau de jeu en nombre',
      { type: 'add-source', profile: 'voice', effort: 2, at: at(4, 1) },
    ],
    ['« set-source-effort » sans niveau de jeu', { type: 'set-source-effort', source: 's3' }],
    ['« set-param » sans valeur', { type: 'set-param', device: 'd2', param: 'gain' }],
    ['« set-param », valeur null', { type: 'set-param', device: 'd2', param: 'gain', value: null }],
    [
      '« set-param », valeur en objet',
      { type: 'set-param', device: 'd2', param: 'gain', value: { dB: 12 } },
    ],
    // d5.out vers d8.in : 3 m, les deux ports sont libres, le câble XLR existe en 5 m.
    [
      '« add-cable » sans longueur',
      { type: 'add-cable', def: 'xlr', ends: [port('d5', 'out'), port('d8', 'in')] },
    ],
    [
      '« add-cable », longueur en texte',
      { type: 'add-cable', def: 'xlr', lengthM: '5', ends: [port('d5', 'out'), port('d8', 'in')] },
    ],
    [
      '« add-cable », longueur null',
      { type: 'add-cable', def: 'xlr', lengthM: null, ends: [port('d5', 'out'), port('d8', 'in')] },
    ],
    ['« set-cable-length » sans longueur', { type: 'set-cable-length', cable: 'c6' }],
    [
      '« set-cable-length », longueur en texte',
      { type: 'set-cable-length', cable: 'c6', lengthM: '10' },
    ],
    [
      '« aim-microphone » sans distance',
      { type: 'aim-microphone', microphone: 'd1', source: 's3' },
    ],
    [
      '« aim-microphone », distance en texte',
      { type: 'aim-microphone', microphone: 'd1', source: 's3', distanceM: 'près' },
    ],
    [
      '« aim-microphone », distance null',
      { type: 'aim-microphone', microphone: 'd1', source: 's3', distanceM: null },
    ],
  ])('%s : « invalid-value », le document reste', (_what, given) => {
    expectRejected(applyUnreadable(given), 'invalid-value');
  });

  // D-044, « Document importé » : « un objet manquant ou mal typé donne invalid-document ».
  it.each<[string, unknown]>([
    ['sans document', { type: 'replace-document' }],
    ['document null', { type: 'replace-document', document: null }],
    ['document en texte', { type: 'replace-document', document: '{}' }],
    ['document en nombre', { type: 'replace-document', document: 7 }],
    ['document en liste', { type: 'replace-document', document: [] }],
    ['document vide', { type: 'replace-document', document: {} }],
  ])('« replace-document », %s : « invalid-document », le plateau reste', (_what, given) => {
    expectRejected(applyUnreadable(given), 'invalid-document');
  });

  // Action d'un genre connu dont une référence manque ou n'est pas un texte. Le contrat ne dit pas
  // lequel des deux motifs s'applique : action illisible (« invalid-value », D-044) ou référence
  // introuvable (« unknown-reference », partie 8, point 6). Le test exige ce qui est sûr : un refus,
  // d'un motif de la liste, une phrase en français, aucune exception, le document intact.
  it.each<[string, unknown]>([
    ['« new-document » sans plan', { type: 'new-document' }],
    ['« new-document », plan null', { type: 'new-document', plan: null }],
    ['« add-device » sans modèle', { type: 'add-device', at: at(1, 1) }],
    ['« add-device », modèle en nombre', { type: 'add-device', def: 4, at: at(1, 1) }],
    ['« add-device » sans rien', { type: 'add-device' }],
    ['« move-device » sans appareil', { type: 'move-device', part: 'main', to: at(1, 1) }],
    ['« move-device » sans partie', { type: 'move-device', device: 'd8', to: at(1, 1) }],
    ['« remove-device » sans appareil', { type: 'remove-device' }],
    ['« remove-device », appareil null', { type: 'remove-device', device: null }],
    ['« set-param » sans appareil', { type: 'set-param', param: 'gain', value: 12 }],
    ['« set-param » sans réglage', { type: 'set-param', device: 'd2', value: 12 }],
    ['« add-cable » sans rien', { type: 'add-cable' }],
    ['« add-cable » sans extrémités', { type: 'add-cable', def: 'xlr', lengthM: 5 }],
    ['« add-cable », extrémités vides', { type: 'add-cable', def: 'xlr', lengthM: 5, ends: [] }],
    [
      '« add-cable », une seule extrémité',
      { type: 'add-cable', def: 'xlr', lengthM: 5, ends: [port('d5', 'out')] },
    ],
    [
      '« add-cable », extrémités null',
      { type: 'add-cable', def: 'xlr', lengthM: 5, ends: [null, null] },
    ],
    [
      '« add-cable », extrémités en texte',
      { type: 'add-cable', def: 'xlr', lengthM: 5, ends: 'd5.out-d8.in' },
    ],
    [
      '« add-cable », extrémité sans port',
      { type: 'add-cable', def: 'xlr', lengthM: 5, ends: [{ device: 'd5' }, port('d8', 'in')] },
    ],
    [
      '« add-cable » sans modèle',
      { type: 'add-cable', lengthM: 5, ends: [port('d5', 'out'), port('d8', 'in')] },
    ],
    ['« set-cable-length » sans câble', { type: 'set-cable-length', lengthM: 10 }],
    ['« remove-cable » sans câble', { type: 'remove-cable' }],
    ['« add-source » sans profil', { type: 'add-source', effort: 'low', at: at(4, 1) }],
    ['« move-source » sans source', { type: 'move-source', to: at(3, 1) }],
    ['« set-source-effort » sans source', { type: 'set-source-effort', effort: 'high' }],
    ['« remove-source » sans source', { type: 'remove-source' }],
    ['« aim-microphone » sans rien', { type: 'aim-microphone' }],
    ['« aim-microphone » sans source', { type: 'aim-microphone', microphone: 'd1', distanceM: 1 }],
    ['« unaim-microphone » sans micro', { type: 'unaim-microphone' }],
    ['« add-probe » sans câble', { type: 'add-probe' }],
    ['« add-probe », câble en nombre', { type: 'add-probe', cable: 6 }],
    ['« remove-probe » sans sonde', { type: 'remove-probe' }],
  ])('%s : refus d’un motif de la liste, le document reste', (what, given) => {
    const result = applyUnreadable(given);
    if (result.ok) {
      throw new Error(`${what} : un refus est attendu, l'action a été acceptée`);
    }
    expect(Object.keys(result).sort()).toEqual(['code', 'message', 'ok']);
    expect(EXPECTED_REJECTIONS).toContain(result.code);
    expectFrenchSentence(result.message, what);
  });
});
