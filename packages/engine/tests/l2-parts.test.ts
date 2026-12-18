// Tests d'acceptation du lot L2 : appareil en plusieurs parties (contrat du lot L2, parties 2.2,
// 2.4 et 2.10, et partie 8, point 4).
//
// Boîtier de scène de test « box » : partie « box » (box-send-1, box-send-2, box-return-a) et partie
// « fan » (fan-send-1, fan-send-2, fan-return-a), reliées par une liaison de 10 m. Chemins passifs
// transparents : box-send-n vers fan-send-n, fan-return-a vers box-return-a.
import { describe, expect, it } from 'vitest';
import { applyAction, listCables, validateDocument } from '@labo-sono/engine';
import type { Action, Catalog, EquipmentDef, ProjectDocument } from '@labo-sono/engine';
import { expectLevel, portOf } from './support/l1-fixtures';
import {
  accepted,
  at,
  clone,
  emptyDocument,
  expectFrenchSentence,
  expectPoint,
  expectRejected,
  l2Catalog,
  partPosition,
  refuse,
  run,
  stageBox,
  stateOf,
} from './support/l2-fixtures';

function cable(def: string, lengthM: number, from: [string, string], to: [string, string]): Action {
  return {
    type: 'add-cable',
    def,
    lengthM,
    ends: [
      { device: from[0], port: from[1] },
      { device: to[0], port: to[1] },
    ],
  };
}

const move = (part: string, xM: number, yM: number): Action => ({
  type: 'move-device',
  device: 'd1',
  part,
  to: at(xM, yM),
});

// Appareil de test en trois parties « a », « b », « c », une entrée ligne par partie, sans chemin
// interne ; liaison de 10 m.
function tripleBox(id: string): EquipmentDef {
  const input = (portId: string): EquipmentDef['ports'][number] => ({
    id: portId,
    label: portId,
    connector: 'xlr3',
    gender: 'female',
    direction: 'in',
    signal: 'line',
    balanced: true,
    impedanceOhm: 10000,
  });
  return {
    id,
    family: 'transport',
    label: `Appareil de test en trois parties ${id}`,
    ports: [input('in-a'), input('in-b'), input('in-c')],
    params: [],
    behavior: 'test-triple-box',
    paths: [],
    generators: [],
    phantomSupplies: [],
    assumptions: [],
    parts: [
      { id: 'a', label: 'Partie A', ports: ['in-a'] },
      { id: 'b', label: 'Partie B', ports: ['in-b'] },
      { id: 'c', label: 'Partie C', ports: ['in-c'] },
    ],
    linkLengthM: 10,
  };
}

// Boîtier d1 : partie « box » en (4 ; 2), partie « fan » en (12 ; 2), à 8 m.
function spread(catalog: Catalog): ProjectDocument {
  return run(catalog, emptyDocument(), [
    { type: 'add-device', def: 'box', at: at(4, 2) },
    move('box', 4, 2),
    move('fan', 12, 2),
  ]);
}

// Boîtier écarté, micro d2 en (4 ; 3) à 1 m du boîtier, préampli d3 en (12 ; 3) à 1 m de l'éclaté,
// voix s4 visée à 1 m ; c5 : micro vers box-send-1 ; c6 : fan-send-1 vers le préampli.
function wired(catalog: Catalog, microphone = 'mic'): ProjectDocument {
  return run(catalog, spread(catalog), [
    { type: 'add-device', def: microphone, at: at(4, 3) },
    { type: 'add-device', def: 'pre', at: at(12, 3) },
    { type: 'add-source', profile: 'voice', effort: 'medium', at: at(4, 4) },
    cable('xlr', 1, ['d2', 'out'], ['d1', 'box-send-1']),
    cable('xlr', 1, ['d1', 'fan-send-1'], ['d3', 'in']),
    { type: 'aim-microphone', microphone: 'd2', source: 's4', distanceM: 1 },
  ]);
}

describe('pose et positions', () => {
  it('« add-device » pose un seul appareil, avec une position par partie', () => {
    const catalog = l2Catalog();
    const document = run(catalog, emptyDocument(), [
      { type: 'add-device', def: 'box', at: at(4, 2) },
    ]);
    expect(document.seq).toBe(1);
    expect(document.installation.devices.map((d) => `${d.id}:${d.def}`)).toEqual(['d1:box']);
    expect(Object.keys(document.layout.devices.d1 ?? {}).sort()).toEqual(['box', 'fan']);
  });

  // Partie 8, point 4 : la partie de rang k est posée à « at » décalé de k mètres vers la droite,
  // puis ramenée à la grille, puis ramenée dans le plan si elle en sort.
  //   rang 0 : (4,1 ; 2,1) devient (4 ; 2) ; rang 1 : (5,1 ; 2,1) devient (5 ; 2).
  it('la partie de rang k est posée k mètres à droite de la position donnée, sur la grille', () => {
    const catalog = l2Catalog();
    const document = run(catalog, emptyDocument(), [
      { type: 'add-device', def: 'box', at: at(4.1, 2.1) },
    ]);
    expectPoint(partPosition(document, 'd1', 'box'), 4, 2, 'partie « box »');
    expectPoint(partPosition(document, 'd1', 'fan'), 5, 2, 'partie « fan »');
    expect(validateDocument(catalog, document).ok).toBe(true);
  });

  // Le décalage s'applique à la position reçue, avant le retour à la grille. Avec un pas de 0,4 m :
  //   rang 0 : 4,1 / 0,4 = 10,25, arrondi à 10, soit 4 m ;
  //   rang 1 : 5,1 / 0,4 = 12,75, arrondi à 13, soit 5,2 m (et non 4 + 1 = 5 m, hors grille) ;
  //   yM : 2 / 0,4 = 5, soit 2 m.
  it('le décalage précède le retour à la grille : pas de 0,4 m, parties en 4 m et 5,2 m', () => {
    const catalog = l2Catalog({ gridM: 0.4 });
    const document = run(catalog, emptyDocument(), [
      { type: 'add-device', def: 'box', at: at(4.1, 2) },
    ]);
    expectPoint(partPosition(document, 'd1', 'box'), 4, 2, 'partie « box »');
    expectPoint(partPosition(document, 'd1', 'fan'), 5.2, 2, 'partie « fan »');
  });

  it('un appareil en trois parties : rangs 0, 1 et 2, à 0, 1 et 2 m de la position donnée', () => {
    const base = l2Catalog();
    const catalog: Catalog = { ...base, equipment: [...base.equipment, tripleBox('triple')] };
    const document = run(catalog, emptyDocument(), [
      { type: 'add-device', def: 'triple', at: at(7, 3) },
    ]);
    expect(Object.keys(document.layout.devices.d1 ?? {}).sort()).toEqual(['a', 'b', 'c']);
    expectPoint(partPosition(document, 'd1', 'a'), 7, 3, 'partie « a »');
    expectPoint(partPosition(document, 'd1', 'b'), 8, 3, 'partie « b »');
    expectPoint(partPosition(document, 'd1', 'c'), 9, 3, 'partie « c »');
  });

  // Partie 8, point 24 : « le décalage entre deux parties est de 1 m, ou de linkLengthM s'il est
  // plus petit ». Liaison de 0,5 m : la seconde partie est posée à 0,5 m, pas à 1 m (elle serait
  // plus loin que la liaison ne le permet).
  it('liaison de 0,5 m : la seconde partie est posée à 0,5 m de la première', () => {
    const base = l2Catalog();
    const catalog: Catalog = { ...base, equipment: [...base.equipment, stageBox('short', 0.5)] };
    const document = run(catalog, emptyDocument(), [
      { type: 'add-device', def: 'short', at: at(4.1, 2.1) },
    ]);
    expectPoint(partPosition(document, 'd1', 'box'), 4, 2, 'partie « box »');
    expectPoint(partPosition(document, 'd1', 'fan'), 4.5, 2, 'partie « fan »');
    // Le document rendu respecte la liaison.
    expect(validateDocument(catalog, document).ok).toBe(true);
  });

  // Liaison de 1 m exactement, puis de 3 m : le décalage reste de 1 m.
  it.each([1, 3])('liaison de %d m : la seconde partie est posée à 1 m', (linkLengthM) => {
    const base = l2Catalog();
    const catalog: Catalog = {
      ...base,
      equipment: [...base.equipment, stageBox('other', linkLengthM)],
    };
    const document = run(catalog, emptyDocument(), [
      { type: 'add-device', def: 'other', at: at(4, 2) },
    ]);
    expectPoint(partPosition(document, 'd1', 'box'), 4, 2, 'partie « box »');
    expectPoint(partPosition(document, 'd1', 'fan'), 5, 2, 'partie « fan »');
    expect(validateDocument(catalog, document).ok).toBe(true);
  });

  // D-044, « Pose d'un appareil en plusieurs parties » : « si le retour à la grille éloignait une
  // partie au-delà de la liaison, elle est posée sur la première ».
  // Pas de grille de 2 m, liaison de 1 m : deux points distincts de la grille sont à 2 m au moins,
  // plus loin que la liaison. La seconde partie finit donc toujours sur la première.
  //   « at » (4,4 ; 2) : rang 0, 4,4 / 2 = 2,2, arrondi à 2, soit 4 m ; yM : 2 / 2 = 1, soit 2 m ;
  //                      rang 1, décalage de 1 m : 5,4 / 2 = 2,7, arrondi à 3, soit 6 m, à 2 m de
  //                      la première pour 1 m de liaison : posée sur la première, en (4 ; 2).
  //   « at » (4,8 ; 2) : rang 0, 4,8 / 2 = 2,4, soit 4 m ; rang 1, 5,8 / 2 = 2,9, soit 6 m, trop
  //                      loin : posée en (4 ; 2).
  //   « at » (5,2 ; 3,2) : rang 0, 5,2 / 2 = 2,6, soit 6 m ; yM : 3,2 / 2 = 1,6, soit 4 m ;
  //                      rang 1, 6,2 / 2 = 3,1, soit 6 m : la grille la pose déjà en (6 ; 4).
  it.each<[number, number, number, number]>([
    [4.4, 2, 4, 2],
    [4.8, 2, 4, 2],
    [5.2, 3.2, 6, 4],
  ])(
    'pas de grille de 2 m, liaison de 1 m, pose en (%d ; %d) : les deux parties en (%d ; %d)',
    (atX, atY, xM, yM) => {
      const base = l2Catalog({ gridM: 2 });
      const catalog: Catalog = { ...base, equipment: [...base.equipment, stageBox('tight', 1)] };
      const document = run(catalog, emptyDocument(), [
        { type: 'add-device', def: 'tight', at: at(atX, atY) },
      ]);
      expectPoint(partPosition(document, 'd1', 'box'), xM, yM, 'partie « box »');
      expectPoint(partPosition(document, 'd1', 'fan'), xM, yM, 'partie « fan »');
      // Le document rendu respecte la liaison.
      expect(validateDocument(catalog, document).ok).toBe(true);
    },
  );

  // Même règle avec une liaison de 0,5 m (décalage de 0,5 m, partie 8, point 24) et un pas de 2 m.
  //   « at » (4,8 ; 2) : rang 0, 4,8 / 2 = 2,4, soit 4 m ; rang 1, 5,3 / 2 = 2,65, arrondi à 3,
  //                      soit 6 m, à 2 m pour 0,5 m de liaison : posée en (4 ; 2).
  it('pas de grille de 2 m, liaison de 0,5 m : la seconde partie est posée sur la première', () => {
    const base = l2Catalog({ gridM: 2 });
    const catalog: Catalog = { ...base, equipment: [...base.equipment, stageBox('short', 0.5)] };
    const document = run(catalog, emptyDocument(), [
      { type: 'add-device', def: 'short', at: at(4.8, 2) },
    ]);
    expectPoint(partPosition(document, 'd1', 'box'), 4, 2, 'partie « box »');
    expectPoint(partPosition(document, 'd1', 'fan'), 4, 2, 'partie « fan »');
    expect(validateDocument(catalog, document).ok).toBe(true);
  });

  // La règle ne tient pas à la taille du pas, mais à l'écart après le retour à la grille. Pas de
  // 0,4 m, liaison de 0,5 m (décalage de 0,5 m) :
  //   « at » (4 ; 2) :    rang 0, 4 / 0,4 = 10, soit 4 m ; rang 1, 4,5 / 0,4 = 11,25, arrondi à 11,
  //                       soit 4,4 m, à 0,4 m de la première : la liaison suffit, la partie y reste.
  //   « at » (4,15 ; 2) : rang 0, 4,15 / 0,4 = 10,375, arrondi à 10, soit 4 m ; rang 1,
  //                       4,65 / 0,4 = 11,625, arrondi à 12, soit 4,8 m, à 0,8 m de la première
  //                       pour 0,5 m de liaison : posée sur la première, en (4 ; 2).
  it('pas de grille de 0,4 m, liaison de 0,5 m : la partie reste à 0,4 m, ou revient sur la première à 0,8 m', () => {
    const base = l2Catalog({ gridM: 0.4 });
    const catalog: Catalog = { ...base, equipment: [...base.equipment, stageBox('short', 0.5)] };
    const near = run(catalog, emptyDocument(), [
      { type: 'add-device', def: 'short', at: at(4, 2) },
    ]);
    expectPoint(partPosition(near, 'd1', 'box'), 4, 2, 'partie « box »');
    expectPoint(partPosition(near, 'd1', 'fan'), 4.4, 2, 'partie « fan »');
    const far = run(catalog, emptyDocument(), [
      { type: 'add-device', def: 'short', at: at(4.15, 2) },
    ]);
    expectPoint(partPosition(far, 'd1', 'box'), 4, 2, 'partie « box »');
    expectPoint(partPosition(far, 'd1', 'fan'), 4, 2, 'partie « fan »');
    for (const document of [near, far]) {
      expect(validateDocument(catalog, document).ok).toBe(true);
    }
  });

  // Plan de 20 m de large. Une partie qui sort du plan y est ramenée : sur le bord droit.
  //   « at » en (19,5 ; 6) : rang 1 en 20,5 m, ramené à 20 m.
  //   « at » en (20 ; 6), sur le bord : rang 1 en 21 m, ramené à 20 m.
  //   trois parties, « at » en (19 ; 6) : 19 m, 20 m, puis 21 m ramené à 20 m.
  it('une partie qui sortirait du plan est ramenée dans le plan', () => {
    const base = l2Catalog();
    const catalog: Catalog = { ...base, equipment: [...base.equipment, tripleBox('triple')] };
    const near = run(catalog, emptyDocument(), [
      { type: 'add-device', def: 'box', at: at(19.5, 6) },
    ]);
    expectPoint(partPosition(near, 'd1', 'box'), 19.5, 6, 'partie « box »');
    expectPoint(partPosition(near, 'd1', 'fan'), 20, 6, 'partie « fan »');
    const edge = run(catalog, emptyDocument(), [{ type: 'add-device', def: 'box', at: at(20, 6) }]);
    expectPoint(partPosition(edge, 'd1', 'box'), 20, 6, 'partie « box »');
    expectPoint(partPosition(edge, 'd1', 'fan'), 20, 6, 'partie « fan »');
    const triple = run(catalog, emptyDocument(), [
      { type: 'add-device', def: 'triple', at: at(19, 6) },
    ]);
    expectPoint(partPosition(triple, 'd1', 'b'), 20, 6, 'partie « b »');
    expectPoint(partPosition(triple, 'd1', 'c'), 20, 6, 'partie « c »');
    for (const document of [near, edge, triple]) {
      expect(validateDocument(catalog, document).ok).toBe(true);
    }
  });

  // Petit plan de 8 m de large : la largeur est lue dans le plan du document.
  it('le bord est celui du plan du document : 8 m de large, la seconde partie reste à 8 m', () => {
    const catalog = l2Catalog();
    const document = run(catalog, emptyDocument('club'), [
      { type: 'add-device', def: 'box', at: at(7.5, 1) },
    ]);
    expectPoint(partPosition(document, 'd1', 'box'), 7.5, 1, 'partie « box »');
    expectPoint(partPosition(document, 'd1', 'fan'), 8, 1, 'partie « fan »');
  });

  it('la position donnée elle-même hors du plan : refus « out-of-plan », rien n’est posé', () => {
    const catalog = l2Catalog();
    refuse(
      catalog,
      emptyDocument(),
      { type: 'add-device', def: 'box', at: at(21, 6) },
      'out-of-plan',
    );
    refuse(
      catalog,
      emptyDocument(),
      { type: 'add-device', def: 'box', at: at(4, -1) },
      'out-of-plan',
    );
  });

  it('un appareil en plusieurs parties est posé sans réglage : « params » vaut {}', () => {
    const catalog = l2Catalog();
    const document = run(catalog, emptyDocument(), [
      { type: 'add-device', def: 'box', at: at(4, 2) },
    ]);
    expect(document.installation.devices).toEqual([{ id: 'd1', def: 'box', params: {} }]);
  });

  it('un appareil sans « parts » n’a qu’une partie, « main »', () => {
    const catalog = l2Catalog();
    const document = run(catalog, emptyDocument(), [
      { type: 'add-device', def: 'pre', at: at(4, 2) },
    ]);
    expect(Object.keys(document.layout.devices.d1 ?? {})).toEqual(['main']);
    refuse(catalog, document, move('box', 5, 2), 'unknown-reference');
  });

  it('« move-device » déplace une partie sans toucher à l’autre', () => {
    const catalog = l2Catalog();
    const before = run(catalog, emptyDocument(), [
      { type: 'add-device', def: 'box', at: at(4, 2) },
      move('box', 4, 2),
    ]);
    const after = accepted(applyAction(catalog, before, move('fan', 12, 2)));
    const expected = clone(before);
    expected.layout.devices.d1 = { box: partPosition(before, 'd1', 'box'), fan: { xM: 12, yM: 2 } };
    expect(after.layout.devices.d1).toEqual(expected.layout.devices.d1);
    expect({ ...after, layout: null }).toEqual({ ...before, layout: null });
    refuse(catalog, after, move('main', 5, 5), 'unknown-reference');
  });

  it('« remove-device » retire les deux parties et les câbles des deux parties', () => {
    const catalog = l2Catalog();
    const after = accepted(
      applyAction(catalog, wired(catalog), { type: 'remove-device', device: 'd1' }),
    );
    expect(after.installation.devices.map((d) => d.id)).toEqual(['d2', 'd3']);
    expect(after.installation.cables).toEqual([]);
    expect(Object.keys(after.layout.devices).sort()).toEqual(['d2', 'd3']);
    // La visée du micro d2 ne dépend pas du boîtier : elle reste.
    expect(after.installation.placements).toHaveLength(1);
  });
});

describe('liaison entre les parties : « link-too-short »', () => {
  it('les parties s’écartent jusqu’à la longueur de la liaison, 10 m compris', () => {
    const catalog = l2Catalog();
    const document = run(catalog, spread(catalog), [move('fan', 14, 2)]);
    expectPoint(partPosition(document, 'd1', 'fan'), 14, 2, 'partie « fan »');
  });

  it('éloigner l’éclaté au-delà de la liaison est refusé', () => {
    const catalog = l2Catalog();
    // (14,25 ; 2) : 10,25 m du boîtier en (4 ; 2).
    const message = refuse(catalog, spread(catalog), move('fan', 14.25, 2), 'link-too-short');
    expectFrenchSentence(message, 'link-too-short');
    // (12 ; 8) : racine(8² + 6²) = 10 m exactement, accepté ; (12 ; 8,25) : 10,15 m, refusé.
    expect(applyAction(catalog, spread(catalog), move('fan', 12, 8)).ok).toBe(true);
    refuse(catalog, spread(catalog), move('fan', 12, 8.25), 'link-too-short');
  });

  it('éloigner le boîtier au-delà de la liaison est refusé aussi', () => {
    const catalog = l2Catalog();
    // Éclaté en (12 ; 2) ; boîtier en (1,75 ; 2) : 10,25 m.
    refuse(catalog, spread(catalog), move('box', 1.75, 2), 'link-too-short');
    expect(applyAction(catalog, spread(catalog), move('box', 2, 2)).ok).toBe(true);
  });

  it('la longueur de la liaison est lue dans la description de l’appareil', () => {
    const base = l2Catalog();
    const catalog: Catalog = {
      ...base,
      equipment: base.equipment.map((def) => (def.id === 'box' ? stageBox('box', 15) : def)),
    };
    // 14,25 - 4 = 10,25 m : refusé avec une liaison de 10 m, accepté avec 15 m.
    expect(applyAction(catalog, spread(catalog), move('fan', 14.25, 2)).ok).toBe(true);
    // (19,25 ; 2) : 15,25 m.
    refuse(catalog, spread(catalog), move('fan', 19.25, 2), 'link-too-short');
  });

  it('validateDocument refuse un document dont les parties sont trop éloignées', () => {
    const catalog = l2Catalog();
    const document = clone(spread(catalog));
    document.layout.devices.d1 = { box: { xM: 1, yM: 2 }, fan: { xM: 19, yM: 2 } };
    expectRejected(validateDocument(catalog, document), 'link-too-short');
  });

  // Partie 8, point 3 : position manquante ou sans objet, motif « invalid-document ».
  it('validateDocument refuse un appareil dont une partie n’a pas de position : « invalid-document »', () => {
    const catalog = l2Catalog();
    const document = clone(spread(catalog));
    document.layout.devices.d1 = { box: { xM: 4, yM: 2 } };
    expectRejected(validateDocument(catalog, document), 'invalid-document');
  });

  it('validateDocument refuse une position pour une partie que l’appareil n’a pas : « invalid-document »', () => {
    const catalog = l2Catalog();
    const document = clone(spread(catalog));
    document.layout.devices.d1 = {
      box: { xM: 4, yM: 2 },
      fan: { xM: 12, yM: 2 },
      main: { xM: 4, yM: 2 },
    };
    expectRejected(validateDocument(catalog, document), 'invalid-document');
  });

  it('validateDocument refuse une partie hors du plan : « out-of-plan »', () => {
    const catalog = l2Catalog();
    const document = clone(spread(catalog));
    document.layout.devices.d1 = { box: { xM: 18, yM: 2 }, fan: { xM: 21, yM: 2 } };
    expectRejected(validateDocument(catalog, document), 'out-of-plan');
  });
});

describe('règle de longueur : la distance part de la partie qui porte le port', () => {
  it('un câble de 1 m relie le micro au boîtier, l’éclaté étant à 8 m', () => {
    const catalog = l2Catalog();
    const document = wired(catalog);
    expect(document.installation.cables.map((c) => c.id)).toEqual(['c5', 'c6']);
  });

  it('un port de l’éclaté se mesure depuis l’éclaté, même si le boîtier est tout près', () => {
    const catalog = l2Catalog();
    // d7 : second préampli en (4,25 ; 2), à 0,25 m du boîtier et à 7,75 m de l'éclaté.
    const before = run(catalog, wired(catalog), [
      { type: 'add-device', def: 'pre', at: at(4.25, 2) },
    ]);
    refuse(catalog, before, cable('xlr', 1, ['d1', 'fan-send-2'], ['d7', 'in']), 'cable-too-short');
    refuse(catalog, before, cable('xlr', 5, ['d1', 'fan-send-2'], ['d7', 'in']), 'cable-too-short');
    expect(
      applyAction(catalog, before, cable('xlr', 10, ['d1', 'fan-send-2'], ['d7', 'in'])).ok,
    ).toBe(true);
  });

  it('listCables suggère la longueur d’après la partie qui porte le port', () => {
    const catalog = l2Catalog();
    const before = run(catalog, wired(catalog), [
      { type: 'add-device', def: 'pre', at: at(4.25, 2) },
    ]);
    const choice = listCables(
      catalog,
      before,
      { device: 'd1', port: 'fan-send-2' },
      { device: 'd7', port: 'in' },
    );
    // 7,75 m à couvrir : le XLR de 10 m.
    expect(choice.options[0]?.def).toBe('xlr');
    expect(choice.options[0]?.suggestedLengthM).toBe(10);
  });

  it('déplacer une partie ne contrôle que les câbles de cette partie', () => {
    const catalog = l2Catalog();
    const document = wired(catalog);
    // Le boîtier s'éloigne du micro d2 en (4 ; 3) : 2 m pour un câble de 1 m.
    refuse(catalog, document, move('box', 4, 1), 'cable-too-short');
    // L'éclaté s'éloigne du préampli d3 en (12 ; 3) : 2 m pour un câble de 1 m.
    refuse(catalog, document, move('fan', 12, 1), 'cable-too-short');
    // L'éclaté en (11 ; 3) : à 1 m du préampli, à 7,07 m du boîtier ; le câble du micro n'est pas
    // concerné.
    expect(applyAction(catalog, document, move('fan', 11, 3)).ok).toBe(true);
  });
});

describe('signal et 48 V à travers le multipaire', () => {
  // Micro de 2 mV/Pa et 200 Ω, voix de 94 dB SPL visée à 1 m, entrée de 2 kΩ au bout du multipaire :
  //   20 log(0,002 / 0,775) + 20 log(2000 / 2200) = -51,7654 - 0,8279 = -52,5933 dBu.
  // Le boîtier est transparent : mêmes valeurs qu'un branchement direct, sur tout le trajet.
  const expectedDbu = 20 * Math.log10(0.002 / 0.775) + 20 * Math.log10(2000 / 2200);

  it('le signal du micro traverse le boîtier et l’éclaté sans perte', () => {
    const catalog = l2Catalog();
    const state = stateOf(catalog, wired(catalog));
    for (const name of ['d2.out', 'd1.box-send-1', 'd1.fan-send-1', 'd3.in']) {
      expectLevel(portOf(state, name).peak, expectedDbu, name);
      expect(portOf(state, name).status, name).toBe('ok');
    }
    expect(portOf(state, 'd3.in').signals.map((signal) => signal.origin)).toEqual(['s4']);
    expect(portOf(state, 'd3.in').signals[0]?.amplified).toBe(false);
    // Les autres voies ne portent rien.
    expect(portOf(state, 'd1.fan-send-2').status).toBe('absent');
    expect(state.faults).toEqual([]);
  });

  it('l’état liste les ports du boîtier dans l’ordre de sa description', () => {
    const catalog = l2Catalog();
    const state = stateOf(catalog, spread(catalog));
    expect(state.ports.map((port) => `${port.device}.${port.port}`)).toEqual([
      'd1.box-send-1',
      'd1.box-send-2',
      'd1.box-return-a',
      'd1.fan-send-1',
      'd1.fan-send-2',
      'd1.fan-return-a',
    ]);
  });

  it('le 48 V du préampli remonte le multipaire jusqu’au micro statique', () => {
    const catalog = l2Catalog();
    const on = run(catalog, wired(catalog, 'cond'), [
      { type: 'set-param', device: 'd3', param: 'phantom', value: true },
    ]);
    const state = stateOf(catalog, on);
    expect(portOf(state, 'd2.out').phantom).toBe(true);
    expect(portOf(state, 'd1.box-send-1').phantom).toBe(true);
    expect(state.faults.map((fault) => fault.code)).not.toContain('phantom-missing');
    // Micro de 10 mV/Pa et 200 Ω : 20 log(0,010 / 0,775) + 20 log(2000 / 2200) = -38,614 dBu.
    expectLevel(
      portOf(state, 'd3.in').peak,
      20 * Math.log10(0.01 / 0.775) + 20 * Math.log10(2000 / 2200),
      'd3.in',
    );
  });

  it('sans 48 V, le micro statique relié par le multipaire signale « phantom-missing » et reste muet', () => {
    const catalog = l2Catalog();
    const state = stateOf(catalog, wired(catalog, 'cond'));
    expect(portOf(state, 'd2.out').faults).toContain('phantom-missing');
    expect(portOf(state, 'd3.in').status).toBe('absent');
  });

  it('un retour ligne descend de l’éclaté vers le boîtier', () => {
    const catalog = l2Catalog();
    // d2 : source ligne (+4 dBu, 100 Ω) en (12 ; 3), près de l'éclaté ; d3 : étage ligne (10 kΩ)
    // en (4 ; 3), près du boîtier.
    const document = run(catalog, spread(catalog), [
      { type: 'add-device', def: 'line', at: at(12, 3) },
      { type: 'add-device', def: 'stage', at: at(4, 3) },
      cable('xlr', 1, ['d2', 'out'], ['d1', 'fan-return-a']),
      cable('xlr', 1, ['d1', 'box-return-a'], ['d3', 'in']),
    ]);
    const state = stateOf(catalog, document);
    // 4 + 20 log(10000 / 10100) = 3,914 dBu.
    expectLevel(portOf(state, 'd3.in').peak, 4 + 20 * Math.log10(10000 / 10100), 'd3.in');
    expect(portOf(state, 'd1.box-return-a').status).toBe('ok');
  });
});
