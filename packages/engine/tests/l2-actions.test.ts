// Tests d'acceptation du lot L2 : actions sur le document (contrat du lot L2, parties 2.2 et 2.3).
//
// Chaque action est essayée sur un petit plateau écrit à la main (BASE_ACTIONS). L'effet attendu est
// posé d'après le contrat : le document d'avant, modifié à la main, est comparé au document rendu.
// Un refus laisse le document tel quel et porte un motif de ACTION_REJECTIONS et une phrase en
// français.
//
// Motifs couverts ici : unknown-reference, connector-mismatch, gender-mismatch, port-occupied,
// out-of-plan, invalid-value, not-a-microphone. Les autres : cable-too-short (l2-cable-length),
// link-too-short (l2-parts), no-cable-fits (l2-list-cables).
import { describe, expect, it } from 'vitest';
import {
  ACTION_REJECTIONS,
  applyAction,
  createDocument,
  validateDocument,
} from '@labo-sono/engine';
import type { Action, ActionRejection, Catalog, ProjectDocument } from '@labo-sono/engine';
import { ENGLISH_WORDS, deepFreeze } from './support/l1-fixtures';
import {
  BASE_ACTIONS,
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

// Refus dont le contrat ne fixe pas le motif : le document ne change pas, le motif est dans la
// liste, la phrase est en français.
function refuseWithSomeCode(catalog: Catalog, document: ProjectDocument, action: Action): string {
  const before = JSON.stringify(document);
  const result = applyAction(catalog, document, action);
  expect(result.ok, `${action.type} : un refus est attendu`).toBe(false);
  if (result.ok) {
    throw new Error('refus attendu');
  }
  expect(ACTION_REJECTIONS).toContain(result.code);
  expectFrenchSentence(result.message, action.type);
  expect(JSON.stringify(document)).toBe(before);
  return result.code;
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

  it('les réglages de l’appareil posé sont ceux de repos (absents, ou égaux aux valeurs par défaut)', () => {
    const catalog = l2Catalog();
    const document = run(catalog, emptyDocument(), [
      { type: 'add-device', def: 'pre', at: at(5, 6) },
    ]);
    const params = document.installation.devices[0]?.params ?? { missing: true };
    const defaults: Record<string, unknown> = {
      gain: 0,
      pad: false,
      polarity: false,
      mute: false,
      phantom: false,
    };
    for (const [param, value] of Object.entries(params)) {
      expect(value, param).toBe(defaults[param]);
    }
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

  it('position qui n’est pas un nombre fini : refus, document inchangé', () => {
    const catalog = l2Catalog();
    const code = refuseWithSomeCode(catalog, emptyDocument(), {
      type: 'add-device',
      def: 'mic',
      at: at(Number.NaN, 2),
    });
    expect(['out-of-plan', 'invalid-value']).toContain(code);
  });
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

  // Le contrat ne dit pas lequel des deux motifs porte un réglage inconnu : les deux se défendent
  // (référence introuvable, réglage inutilisable). Ambiguïté signalée au chef de projet.
  it('réglage inconnu de l’appareil : refus', () => {
    const catalog = l2Catalog();
    const code = refuseWithSomeCode(catalog, baseDocument(catalog), {
      type: 'set-param',
      device: 'd2',
      param: 'tilt',
      value: 3,
    });
    expect(['unknown-reference', 'invalid-value']).toContain(code);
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

// Invariants de la partie 2.2 dont le motif de refus est fixé sans ambiguïté par la liste de la
// partie 2.1.
const BROKEN_WITH_CODE: [string, (document: ProjectDocument) => void, ActionRejection][] = [
  ['plan inconnu du catalogue', (d) => void (d.plan = 'stadium'), 'unknown-reference'],
  [
    'appareil de modèle inconnu',
    (d) =>
      void d.installation.devices.forEach(
        (device) => void (device.def = device.id === 'd4' ? 'theremin' : device.def),
      ),
    'unknown-reference',
  ],
  [
    'appareil hors du plan',
    (d) => void (d.layout.devices.d8 = { main: { xM: 30, yM: 6 } }),
    'out-of-plan',
  ],
  ['source hors du plan', (d) => void (d.layout.sources.s3 = { xM: 2, yM: -4 }), 'out-of-plan'],
  [
    'câble plus court que la distance',
    (d) =>
      void d.installation.cables.forEach((c) => void (c.lengthM = c.id === 'c6' ? 2.5 : c.lengthM)),
    'cable-too-short',
  ],
  [
    'câble de modèle inconnu',
    (d) =>
      void d.installation.cables.forEach((c) => void (c.def = c.id === 'c7' ? 'fiber' : c.def)),
    'unknown-reference',
  ],
  [
    'câble sur un port qui n’existe pas',
    (d) =>
      void d.installation.cables.forEach(
        (c) => void (c.ends = c.id === 'c7' ? [port('d4', 'out'), port('d5', 'aux')] : c.ends),
      ),
    'unknown-reference',
  ],
  [
    'câble sur une embase d’un autre connecteur',
    (d) => void d.installation.cables.forEach((c) => void (c.def = c.id === 'c7' ? 'bnc' : c.def)),
    'connector-mismatch',
  ],
  [
    'câble XLR à l’envers',
    (d) =>
      void d.installation.cables.forEach(
        (c) => void (c.ends = c.id === 'c6' ? [port('d2', 'in'), port('d1', 'out')] : c.ends),
      ),
    'gender-mismatch',
  ],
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
  [
    'sonde sur un câble absent',
    (d) => {
      d.probes.push({ id: 'p10', cable: 'c99' });
      d.seq = 10;
    },
    'unknown-reference',
  ],
];

// Invariants de la partie 2.2 dont le contrat ne dit pas le motif : seul le refus est contrôlé.
// Ambiguïté signalée au chef de projet.
const BROKEN_WITHOUT_CODE: [string, (document: ProjectDocument) => void][] = [
  ['appareil sans position', (d) => void delete d.layout.devices.d2],
  ['source sans position', (d) => void delete d.layout.sources.s3],
  ['position sans appareil', (d) => void (d.layout.devices.d42 = { main: { xM: 1, yM: 1 } })],
  ['position sans source', (d) => void (d.layout.sources.s42 = { xM: 1, yM: 1 })],
  [
    'position d’une partie que le modèle n’a pas',
    (d) => void (d.layout.devices.d2 = { main: { xM: 5, yM: 6 }, lid: { xM: 5, yM: 6 } }),
  ],
  [
    'deux appareils de même identifiant',
    (d) => void d.installation.devices.push({ id: 'd4', def: 'gtr', params: {} }),
  ],
  ['deux sondes de même identifiant', (d) => void d.probes.push({ id: 'p9', cable: 'c7' })],
  ['compteur inférieur à un numéro déjà employé', (d) => void (d.seq = 3)],
  ['format inconnu', (d) => void Object.assign(d, { format: 'autre-format' })],
  ['version inconnue', (d) => void Object.assign(d, { version: 2 })],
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

  it('accepte un compteur en avance sur les numéros employés', () => {
    const catalog = l2Catalog();
    const rig = purityRig(catalog);
    expect(validateDocument(catalog, { ...rig, seq: 500 }).ok).toBe(true);
  });

  it.each(BROKEN_WITH_CODE)('%s : refus', (_what, damage, code) => {
    const catalog = l2Catalog();
    const document = broken(catalog, damage);
    const before = JSON.stringify(document);
    const result = validateDocument(catalog, document);
    expect(expectRejected(result, code).length).toBeGreaterThan(0);
    expect(JSON.stringify(document)).toBe(before);
  });

  it.each(BROKEN_WITHOUT_CODE)('%s : refus', (_what, damage) => {
    const catalog = l2Catalog();
    const result = validateDocument(catalog, broken(catalog, damage));
    expect(result.ok).toBe(false);
    if (result.ok) {
      throw new Error('refus attendu');
    }
    expect(ACTION_REJECTIONS).toContain(result.code);
    expectFrenchSentence(result.message, 'validateDocument');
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

  it.each(BROKEN_WITH_CODE)(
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

  it.each(BROKEN_WITHOUT_CODE)(
    'document invalide (%s) : refus, plateau inchangé',
    (_what, damage) => {
      const catalog = l2Catalog();
      refuseWithSomeCode(catalog, baseDocument(catalog), {
        type: 'replace-document',
        document: broken(catalog, damage),
      });
    },
  );
});
