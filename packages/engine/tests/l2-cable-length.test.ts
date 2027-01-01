// Tests d'acceptation du lot L2 : règle de longueur (contrat du lot L2, partie 2.4, et partie 8,
// points 7 et 8).
//
// La distance à couvrir est la distance en ligne droite entre les deux appareils. Un câble convient
// si sa longueur est supérieure ou égale à cette distance, à 1e-9 m près. Sinon : refus
// « cable-too-short », à la pose, au changement de longueur et au déplacement.
//
// Les distances sont posées à la main, sur la grille de 0,25 m :
//   (2 ; 2) vers (5 ; 6)   : racine(3² + 4²)     = 5 m exactement
//   (2 ; 2) vers (3 ; 3)   : racine(1² + 1²)     = 1,41421356237 m
//   (2 ; 2) vers (8 ; 10)  : racine(6² + 8²)     = 10 m exactement
import { describe, expect, it } from 'vitest';
import { applyAction } from '@labo-sono/engine';
import type { Action, CableDef, Catalog, ProjectDocument } from '@labo-sono/engine';
import {
  INTERNAL_ID,
  LONG_DASHES,
  accepted,
  at,
  baseDocument,
  emptyDocument,
  l2Catalog,
  refuse,
  run,
  stateOf,
} from './support/l2-fixtures';
import { expectLevel, portOf } from './support/l1-fixtures';

// Micro d1 en « from », préampli d2 en « to », sans câble.
function pair(catalog: Catalog, from: [number, number], to: [number, number]): ProjectDocument {
  return run(catalog, emptyDocument(), [
    { type: 'add-device', def: 'mic', at: at(...from) },
    { type: 'add-device', def: 'pre', at: at(...to) },
  ]);
}

function xlr(def: string, lengthM: number): Action {
  return {
    type: 'add-cable',
    def,
    lengthM,
    ends: [
      { device: 'd1', port: 'out' },
      { device: 'd2', port: 'in' },
    ],
  };
}

describe('à la pose', () => {
  it('un câble plus long que la distance est accepté', () => {
    const catalog = l2Catalog();
    expect(applyAction(catalog, pair(catalog, [2, 2], [5, 6]), xlr('xlr', 10)).ok).toBe(true);
  });

  it('un câble de la longueur exacte de la distance est accepté : 5 m pour 5 m', () => {
    const catalog = l2Catalog();
    expect(applyAction(catalog, pair(catalog, [2, 2], [5, 6]), xlr('xlr', 5)).ok).toBe(true);
  });

  it('un câble plus court est refusé : 2,5 m pour 5 m, « cable-too-short »', () => {
    const catalog = l2Catalog();
    refuse(catalog, pair(catalog, [2, 2], [5, 6]), xlr('xlr', 2.5), 'cable-too-short');
  });

  // Marge d'arrondi de 1e-9 m. Distance : racine de 2 = 1,41421356237 m.
  it('marge de 1e-9 m : 1,4142135623 m (7,3e-11 m de moins que la distance) est accepté', () => {
    const catalog = l2Catalog();
    expect(
      applyAction(catalog, pair(catalog, [2, 2], [3, 3]), xlr('xlr-odd', 1.4142135623)).ok,
    ).toBe(true);
  });

  it('hors de la marge : 1,414213 m (5,6e-7 m de moins que la distance) est refusé', () => {
    const catalog = l2Catalog();
    refuse(catalog, pair(catalog, [2, 2], [3, 3]), xlr('xlr-odd', 1.414213), 'cable-too-short');
  });

  it('deux appareils au même endroit : la distance est nulle, le plus court des câbles convient', () => {
    const catalog = l2Catalog();
    expect(applyAction(catalog, pair(catalog, [2, 2], [2, 2]), xlr('xlr', 1)).ok).toBe(true);
  });

  it('la distance se mesure après le retour à la grille', () => {
    const catalog = l2Catalog();
    // (4,95 ; 6,05) retombe sur (5 ; 6) : la distance est de 5 m, pas de 5,02 m.
    expect(applyAction(catalog, pair(catalog, [2, 2], [4.95, 6.05]), xlr('xlr', 5)).ok).toBe(true);
  });
});

describe('au changement de longueur', () => {
  it('raccourcir un câble sous la distance est refusé ; le câble garde sa longueur', () => {
    const catalog = l2Catalog();
    const before = run(catalog, pair(catalog, [2, 2], [5, 6]), [xlr('xlr', 10)]);
    refuse(
      catalog,
      before,
      { type: 'set-cable-length', cable: 'c3', lengthM: 2.5 },
      'cable-too-short',
    );
    refuse(
      catalog,
      before,
      { type: 'set-cable-length', cable: 'c3', lengthM: 1 },
      'cable-too-short',
    );
  });

  it('raccourcir jusqu’à la distance exacte est accepté', () => {
    const catalog = l2Catalog();
    const before = run(catalog, pair(catalog, [2, 2], [5, 6]), [xlr('xlr', 10)]);
    const after = accepted(
      applyAction(catalog, before, { type: 'set-cable-length', cable: 'c3', lengthM: 5 }),
    );
    expect(after.installation.cables[0]?.lengthM).toBe(5);
  });
});

describe('au déplacement', () => {
  // Plateau de base : c6, XLR de 5 m, relie d1 en (2 ; 2) à d2 en (5 ; 6), à 5 m exactement.
  it('éloigner un appareil au-delà de la longueur de son câble est refusé', () => {
    const catalog = l2Catalog();
    // (5 ; 6,25) : racine(3² + 4,25²) = 5,202 m, pour un câble de 5 m.
    refuse(
      catalog,
      baseDocument(catalog),
      { type: 'move-device', device: 'd2', part: 'main', to: at(5, 6.25) },
      'cable-too-short',
    );
    // L'autre bout du câble compte autant : d1 en (1,75 ; 2), racine(3,25² + 4²) = 5,154 m.
    refuse(
      catalog,
      baseDocument(catalog),
      { type: 'move-device', device: 'd1', part: 'main', to: at(1.75, 2) },
      'cable-too-short',
    );
  });

  it('le message du refus nomme le câble et sa longueur', () => {
    const catalog = l2Catalog();
    // c6 est rallongé à 10 m puis d2 part en (19 ; 11) : racine(17² + 9²) = 19,235 m.
    const before = run(catalog, baseDocument(catalog), [
      { type: 'set-cable-length', cable: 'c6', lengthM: 10 },
    ]);
    const message = refuse(
      catalog,
      before,
      { type: 'move-device', device: 'd2', part: 'main', to: at(19, 11) },
      'cable-too-short',
    );
    // Partie 8, point 8 : le libellé du modèle et la longueur, comme dans « Câble XLR 3 points de
    // 5 m ». Aucun identifiant interne : ni « c6 », ni l'identifiant du modèle.
    expect(message).toContain('Câble XLR de test');
    expect(message).toMatch(/(^|[^0-9.,])10 m(?![\p{L}\p{N}])/u);
    expect(message).not.toMatch(INTERNAL_ID);
    expect(message).not.toMatch(LONG_DASHES);
  });

  // Micro d1 en (2 ; 2), préampli d2 en (4 ; 2) : 2 m, câble XLR de 2,5 m. Le préampli part en
  // (5 ; 2) : 3 m à couvrir.
  it('la longueur s’écrit avec une virgule décimale : « 2,5 m »', () => {
    const catalog = l2Catalog();
    const before = run(catalog, pair(catalog, [2, 2], [4, 2]), [xlr('xlr', 2.5)]);
    const message = refuse(
      catalog,
      before,
      { type: 'move-device', device: 'd2', part: 'main', to: at(5, 2) },
      'cable-too-short',
    );
    expect(message).toContain('Câble XLR de test');
    expect(message).toMatch(/(^|[^0-9.,])2,5 m(?![\p{L}\p{N}])/u);
    expect(message).not.toContain('2.5');
  });

  it('le message nomme le câble trop court, pas un autre câble de l’appareil', () => {
    const catalog = l2Catalog();
    // d2 : boîte de direct en (4 ; 2). Sa sortie va au préampli d3 en (4 ; 4) par un XLR de 2,5 m
    // (2 m à couvrir) ; son entrée reçoit la guitare d4 en (4 ; 1) par un jack de 9 m.
    const before = run(catalog, emptyDocument(), [
      { type: 'add-device', def: 'gtr', at: at(4, 1) },
      { type: 'add-device', def: 'di', at: at(4, 2) },
      { type: 'add-device', def: 'pre', at: at(4, 4) },
      {
        type: 'add-cable',
        def: 'jack-ts',
        lengthM: 9,
        ends: [
          { device: 'd1', port: 'out' },
          { device: 'd2', port: 'in' },
        ],
      },
      {
        type: 'add-cable',
        def: 'xlr',
        lengthM: 2.5,
        ends: [
          { device: 'd2', port: 'out' },
          { device: 'd3', port: 'in' },
        ],
      },
    ]);
    // La boîte de direct part en (4 ; 0,5) : 0,5 m de la guitare (le jack de 9 m suffit), 3,5 m du
    // préampli (le XLR de 2,5 m ne suffit plus).
    const message = refuse(
      catalog,
      before,
      { type: 'move-device', device: 'd2', part: 'main', to: at(4, 0.5) },
      'cable-too-short',
    );
    expect(message).toContain('Câble XLR de test');
    expect(message).toContain('2,5 m');
    expect(message).not.toContain('Câble jack asymétrique de test');
  });

  it('rapprocher un appareil, ou le déplacer à distance égale, est accepté', () => {
    const catalog = l2Catalog();
    // d2 en (2 ; 7) : à 5 m de d1 en (2 ; 2).
    expect(
      applyAction(catalog, baseDocument(catalog), {
        type: 'move-device',
        device: 'd2',
        part: 'main',
        to: at(2, 7),
      }).ok,
    ).toBe(true);
    expect(
      applyAction(catalog, baseDocument(catalog), {
        type: 'move-device',
        device: 'd2',
        part: 'main',
        to: at(3, 3),
      }).ok,
    ).toBe(true);
  });

  it('un appareil sans câble se déplace partout dans le plan', () => {
    const catalog = l2Catalog();
    const before = run(catalog, baseDocument(catalog), [
      { type: 'add-device', def: 'spk', at: at(1, 1) },
    ]);
    expect(
      applyAction(catalog, before, {
        type: 'move-device',
        device: 'd8',
        part: 'main',
        to: at(19.5, 11.5),
      }).ok,
    ).toBe(true);
  });

  it('après un câble plus long, le déplacement refusé devient possible', () => {
    const catalog = l2Catalog();
    const after = run(catalog, baseDocument(catalog), [
      { type: 'set-cable-length', cable: 'c6', lengthM: 10 },
      { type: 'move-device', device: 'd2', part: 'main', to: at(8, 10) },
    ]);
    // (2 ; 2) vers (8 ; 10) : 10 m exactement.
    expect(after.layout.devices.d2?.main).toEqual({ xM: 8, yM: 10 });
  });

  it('déplacer une source ne dépend d’aucun câble', () => {
    const catalog = l2Catalog();
    expect(
      applyAction(catalog, baseDocument(catalog), {
        type: 'move-source',
        source: 's3',
        to: at(19, 11),
      }).ok,
    ).toBe(true);
  });
});

// D-044 : « Distance écrite dans un message : arrondie au centimètre supérieur, pour ne jamais
// écrire qu'un câble de 5 m est trop court pour 5 m. » Les distances sont choisies pour que
// l'arrondi au centimètre supérieur et l'arrondi au plus proche donnent deux textes différents :
//   (2 ; 2) vers (3 ; 3)      : racine(1² + 1²)      = 1,41421 m  : « 1,42 m », et non « 1,41 m »
//   (2 ; 2) vers (12 ; 2,25)  : racine(10² + 0,25²)  = 10,00312 m : « 10,01 m », et non « 10 m »
//   (2 ; 2) vers (5 ; 6,25)   : racine(3² + 4,25²)   = 5,20216 m  : « 5,21 m », et non « 5,2 m »
// Les longueurs et les distances s'écrivent avec une virgule décimale (partie 8, point 8).
describe('distance écrite dans un message de refus : arrondie au centimètre supérieur (D-044)', () => {
  // Le texte « <nombre> m », qui n'est pas la fin d'un nombre plus long (« 10 m » dans « 110 m »,
  // « 5 m » dans « 2,5 m »).
  const written = (text: string): RegExp =>
    new RegExp(`(^|[^0-9.,])${text} m(?![\\p{L}\\p{N}])`, 'u');

  it('à la pose : 1,41421 m à couvrir s’écrit « 1,42 m »', () => {
    const catalog = l2Catalog();
    const message = refuse(
      catalog,
      pair(catalog, [2, 2], [3, 3]),
      xlr('xlr', 1),
      'cable-too-short',
    );
    expect(message).toMatch(written('1,42'));
    expect(message).not.toMatch(written('1,41'));
  });

  // Le cas que la règle veut éviter : un câble de 10 m, trop court de 3 mm, dont le message dirait
  // qu'il y a « 10 m » à couvrir.
  it('à la pose : un câble de 10 m pour 10,00312 m est trop court pour « 10,01 m », pas pour « 10 m »', () => {
    const catalog = l2Catalog();
    const message = refuse(
      catalog,
      pair(catalog, [2, 2], [12, 2.25]),
      xlr('xlr', 10),
      'cable-too-short',
    );
    expect(message).toMatch(written('10,01'));
    // « 10 m » n'est écrit qu'une fois : c'est la longueur du câble, pas la distance.
    expect(message.match(new RegExp(written('10').source, 'gu')) ?? []).toHaveLength(1);
  });

  it('au changement de longueur : la même distance s’écrit « 1,42 m »', () => {
    const catalog = l2Catalog();
    const before = run(catalog, pair(catalog, [2, 2], [3, 3]), [xlr('xlr', 2.5)]);
    const message = refuse(
      catalog,
      before,
      { type: 'set-cable-length', cable: 'c3', lengthM: 1 },
      'cable-too-short',
    );
    expect(message).toMatch(written('1,42'));
    expect(message).not.toMatch(written('1,41'));
  });

  // Plateau de base : c6, XLR de 5 m, de d1 en (2 ; 2) à d2 en (5 ; 6). d2 part en (5 ; 6,25).
  it('au déplacement : 5,20216 m à couvrir s’écrit « 5,21 m »', () => {
    const catalog = l2Catalog();
    const message = refuse(
      catalog,
      baseDocument(catalog),
      { type: 'move-device', device: 'd2', part: 'main', to: at(5, 6.25) },
      'cable-too-short',
    );
    expect(message).toMatch(written('5,21'));
    expect(message).not.toMatch(written('5,2'));
  });

  // Boîtier de scène de test : liaison de 10 m entre ses deux parties. Boîtier en (4 ; 2), éclaté
  // envoyé en (14 ; 2,5) : racine(10² + 0,5²) = 10,01249 m, « 10,02 m » et non « 10,01 m ».
  it('liaison entre deux parties : 10,01249 m s’écrit « 10,02 m »', () => {
    const catalog = l2Catalog();
    const placed = run(catalog, emptyDocument(), [
      { type: 'add-device', def: 'box', at: at(4, 2) },
    ]);
    const message = refuse(
      catalog,
      placed,
      { type: 'move-device', device: 'd1', part: 'fan', to: at(14, 2.5) },
      'link-too-short',
    );
    expect(message).toMatch(written('10,02'));
    expect(message).not.toMatch(written('10,01'));
  });

  // Une distance qui tombe juste n'est pas poussée au centimètre suivant : (2 ; 2) vers (5 ; 6),
  // 5 m exactement, pour un câble de 2,5 m.
  it('une distance exacte s’écrit telle quelle : 5 m, pas « 5,01 m »', () => {
    const catalog = l2Catalog();
    const message = refuse(
      catalog,
      pair(catalog, [2, 2], [5, 6]),
      xlr('xlr', 2.5),
      'cable-too-short',
    );
    expect(message).toMatch(written('5'));
    expect(message).not.toMatch(written('5,01'));
  });
});

describe('la longueur ne change aucun niveau', () => {
  // PRD, section 4. Micro de 2 mV/Pa et 200 Ω, voix de 94 dB SPL à 1 m (1 Pa), visée à 1 m, sur
  // une entrée de 2 kΩ :
  //   à vide : 20 log(0,002 / 0,775) = -51,7654 dBu ;
  //   pont diviseur : 20 log(2000 / 2200) = -0,8279 dB ; à l'entrée : -52,5933 dBu.
  // La valeur attendue est calculée par la formule, sans arrondi intermédiaire ; le repère ci-dessous
  // ne fait que contrôler la formule elle-même.
  const expectedDbu = 20 * Math.log10(0.002 / 0.775) + 20 * Math.log10(2000 / 2200);

  it.each([5, 10, 20])('câble de %s m : -52,593 dBu à l’entrée du préampli', (lengthM) => {
    const catalog = l2Catalog();
    const document = run(catalog, pair(catalog, [2, 2], [5, 6]), [
      xlr('xlr', lengthM),
      { type: 'add-source', profile: 'voice', effort: 'medium', at: at(2, 1) },
      { type: 'aim-microphone', microphone: 'd1', source: 's4', distanceM: 1 },
    ]);
    expect(expectedDbu).toBeCloseTo(-52.5933, 3);
    expectLevel(portOf(stateOf(catalog, document), 'd2.in').peak, expectedDbu, 'd2.in');
  });
});

// Contrat, partie 8.5, point 28 (D-045) : « CableDef reçoit assumptions?: Assumption[] ». Le champ
// sert au Mémo : il ne change ni le choix d'un câble, ni la règle de longueur, ni les niveaux.
describe('hypothèses d’un câble : un champ facultatif, sans effet sur le moteur', () => {
  // Le catalogue de test, dont chaque câble porte une hypothèse sur ses longueurs.
  function notedCatalog(): Catalog {
    const base = l2Catalog();
    return {
      ...base,
      cables: base.cables.map((cable): CableDef => ({
        ...cable,
        assumptions: [{ path: 'lengthsM', note: 'Hypothèse du simulateur : longueurs de test.' }],
      })),
    };
  }

  it('le plateau de base se construit de la même façon, avec le même état calculé', () => {
    const plain = l2Catalog();
    const noted = notedCatalog();
    for (const cable of plain.cables) {
      expect(Object.hasOwn(cable, 'assumptions'), cable.id).toBe(false);
    }
    expect(baseDocument(noted)).toEqual(baseDocument(plain));
    expect(stateOf(noted, baseDocument(noted))).toEqual(stateOf(plain, baseDocument(plain)));
  });

  it('la règle de longueur ne change pas : 5 m pour 5 m accepté, 2,5 m refusé', () => {
    const noted = notedCatalog();
    expect(applyAction(noted, pair(noted, [2, 2], [5, 6]), xlr('xlr', 5)).ok).toBe(true);
    refuse(noted, pair(noted, [2, 2], [5, 6]), xlr('xlr', 2.5), 'cable-too-short');
  });
});
