// Tests d'acceptation du lot L2 : sondes (contrat du lot L2, partie 2.8, et partie 8, point 14).
//
// « Un câble est sans perte : ses deux bouts sont sur le même réseau. La lecture est celle du port
// de l'extrémité 0. Si le câble relie deux domaines, la lecture est celle de l'extrémité qui porte
// un signal, sinon absent. Défauts et avertissements : réunion de ceux des deux ports, dans l'ordre
// des listes. »
//
// Partie 8, point 14 : « phantom » est vrai si le 48 V est présent sur l'un des deux ports. Sans
// signal, « unit » est celle du port de l'extrémité 0 (elle peut être null), « peak » et « mean »
// sont null. Si les deux extrémités portent un signal, la lecture est celle de l'extrémité 0.
import { describe, expect, it } from 'vitest';
import { FAULT_CODES, WARNING_CODES, readProbes } from '@labo-sono/engine';
import type {
  Action,
  CableDef,
  Catalog,
  EquipmentDef,
  InstallationState,
  PortState,
  ProbeReading,
  ProjectDocument,
} from '@labo-sono/engine';
import {
  RJ45,
  deepFreeze,
  electricSource,
  expectLevel,
  networkBox,
  portOf,
} from './support/l1-fixtures';
import { at, baseDocument, emptyDocument, l2Catalog, run, stateOf } from './support/l2-fixtures';

const READING_KEYS = [
  'cable',
  'faults',
  'mean',
  'peak',
  'phantom',
  'probe',
  'signals',
  'status',
  'unit',
  'warnings',
];

function read(
  catalog: Catalog,
  document: ProjectDocument,
): { state: InstallationState; readings: ProbeReading[] } {
  const state = stateOf(catalog, document);
  return { state, readings: readProbes(document, state) };
}

function single(readings: ProbeReading[]): ProbeReading {
  expect(readings).toHaveLength(1);
  const reading = readings[0];
  if (reading === undefined) {
    throw new Error('une lecture est attendue');
  }
  return reading;
}

// La lecture reprend l'unité, le niveau, l'état et les signaux du port. Le 48 V, lui, se lit sur les
// deux ports du câble (partie 8, point 14) : il est contrôlé à part.
function expectReadingOfPort(reading: ProbeReading, port: PortState): void {
  expect(reading.unit).toBe(port.unit);
  expect(reading.peak).toBe(port.peak);
  expect(reading.mean).toBe(port.mean);
  expect(reading.status).toBe(port.status);
  expect(reading.signals).toEqual(port.signals);
}

// Câble XLR asymétrique de test : il ne conduit pas le 48 V (lot L1 : le 48 V suit les câbles
// symétriques à deux fiches XLR 3 points).
const XLR_UNBALANCED_L2: CableDef = {
  id: 'xlr-unbalanced',
  label: 'Câble XLR asymétrique de test',
  ends: [
    { connector: 'xlr3', gender: 'female' },
    { connector: 'xlr3', gender: 'male' },
  ],
  balanced: false,
  lengthsM: [1, 5],
};

// Source ligne de test sur embase coaxiale (+4 dBu, 100 Ω) : une sortie analogique qu'un câble
// coaxial peut relier à une sortie numérique.
function coaxSource(id: string): EquipmentDef {
  const base = electricSource({ id, profile: 'tone', impedanceOhm: 100, balanced: false });
  return {
    ...base,
    ports: base.ports.map((port) => {
      const { gender: _gender, ...rest } = port;
      return { ...rest, connector: 'bnc' as const };
    }),
  };
}

// Catalogue de test, plus le câble asymétrique, la source coaxiale, un boîtier réseau et son câble.
function probeCatalog(): Catalog {
  const base = l2Catalog();
  return {
    ...base,
    equipment: [...base.equipment, coaxSource('coax-src'), networkBox('net')],
    cables: [...base.cables, XLR_UNBALANCED_L2, RJ45],
  };
}

// Réunion de deux listes de codes, dans l'ordre de la liste de référence.
function union<T extends string>(
  order: readonly T[],
  first: readonly T[],
  second: readonly T[],
): T[] {
  return order.filter((code) => first.includes(code) || second.includes(code));
}

function xlr(def: string, from: [string, string], to: [string, string], lengthM = 1): Action {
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

describe('lecture d’une sonde', () => {
  // Plateau de base : voix de 94 dB SPL à 1 m, visée à 0,1 m (+20 dB), micro de 2 mV/Pa et 200 Ω
  // sur une entrée de 2 kΩ :
  //   à vide : 20 log(0,002 / 0,775) + 20 = -31,7654 dBu ;
  //   pont diviseur : 20 log(2000 / 2200) = -0,8279 dB ; sur le câble c6 : -32,5933 dBu.
  // La valeur attendue est calculée par la formule, sans arrondi intermédiaire.
  const expectedDbu = 20 * Math.log10(0.002 / 0.775) + 20 + 20 * Math.log10(2000 / 2200);

  it('rend le niveau du câble, avec son unité, son état, l’origine et le trajet du signal', () => {
    const catalog = l2Catalog();
    const document = run(catalog, baseDocument(catalog), [{ type: 'add-probe', cable: 'c6' }]);
    const { state, readings } = read(catalog, document);
    const reading = single(readings);
    expect(Object.keys(reading).sort()).toEqual(READING_KEYS);
    expect(reading.probe).toBe('p8');
    expect(reading.cable).toBe('c6');
    expect(reading.unit).toBe('dBu');
    expect(expectedDbu).toBeCloseTo(-32.5933, 3);
    expectLevel(reading.peak, expectedDbu, 'crête lue par la sonde');
    expectLevel(reading.mean, expectedDbu, 'niveau moyen lu par la sonde');
    expect(reading.status).toBe('ok');
    expect(reading.signals.map((signal) => signal.origin)).toEqual(['s3']);
    expect(reading.signals[0]?.path[0]).toEqual({ device: 'd1', port: 'out' });
    expect(reading.faults).toEqual([]);
    expect(reading.warnings).toEqual([]);
    expect(reading.phantom).toBe(false);
    // C'est la lecture du port de l'extrémité 0 du câble : la sortie du micro.
    expectReadingOfPort(reading, portOf(state, 'd1.out'));
  });

  it('rend une lecture par sonde, dans l’ordre des sondes du document', () => {
    const catalog = l2Catalog();
    const document = run(catalog, baseDocument(catalog), [
      { type: 'add-probe', cable: 'c7' },
      { type: 'add-probe', cable: 'c6' },
      { type: 'add-probe', cable: 'c7' },
    ]);
    const { state, readings } = read(catalog, document);
    expect(readings.map((reading) => `${reading.probe}:${reading.cable}`)).toEqual([
      'p8:c7',
      'p9:c6',
      'p10:c7',
    ]);
    // c7 : guitare d4 vers boîte de direct d5 ; extrémité 0 sur la sortie de la guitare.
    const guitar = readings[0];
    if (guitar === undefined) {
      throw new Error('lecture attendue');
    }
    expectReadingOfPort(guitar, portOf(state, 'd4.out'));
    expect(guitar.signals.map((signal) => signal.origin)).toEqual(['d4']);
    expect(readings[2]).toEqual({ ...guitar, probe: 'p10' });
  });

  it('sans sonde : liste vide', () => {
    const catalog = l2Catalog();
    expect(read(catalog, baseDocument(catalog)).readings).toEqual([]);
    expect(read(catalog, emptyDocument()).readings).toEqual([]);
  });

  it('câble sans signal : « absent », sans niveau ni signal', () => {
    const catalog = l2Catalog();
    const document = run(catalog, baseDocument(catalog), [
      { type: 'unaim-microphone', microphone: 'd1' },
      { type: 'add-probe', cable: 'c6' },
    ]);
    const reading = single(read(catalog, document).readings);
    expect(reading.status).toBe('absent');
    expect(reading.peak).toBeNull();
    expect(reading.mean).toBeNull();
    expect(reading.signals).toEqual([]);
    // Sans signal, l'unité reste celle du port de l'extrémité 0 : la sortie du micro, en dBu.
    expect(reading.unit).toBe('dBu');
  });

  // Deux boîtiers réseau reliés par un câble réseau : leurs ports n'ont pas de niveau audio.
  it('câble entre deux ports sans niveau audio : unité null, niveaux null, aucun signal', () => {
    const catalog = probeCatalog();
    const document = run(catalog, emptyDocument(), [
      { type: 'add-device', def: 'net', at: at(1, 1) },
      { type: 'add-device', def: 'net', at: at(2, 1) },
      xlr('rj45', ['d1', 'net'], ['d2', 'net']),
      { type: 'add-probe', cable: 'c3' },
    ]);
    const { state, readings } = read(catalog, document);
    const reading = single(readings);
    expect(portOf(state, 'd1.net').unit).toBeNull();
    expect(reading.unit).toBeNull();
    expect(reading.peak).toBeNull();
    expect(reading.mean).toBeNull();
    expect(reading.signals).toEqual([]);
    expect(reading.status).toBe(portOf(state, 'd1.net').status);
  });

  it('le 48 V présent sur le câble se lit sur la sonde', () => {
    const catalog = l2Catalog();
    const document = run(catalog, baseDocument(catalog), [
      { type: 'set-param', device: 'd2', param: 'phantom', value: true },
      { type: 'add-probe', cable: 'c6' },
    ]);
    const { state, readings } = read(catalog, document);
    expect(portOf(state, 'd1.out').phantom).toBe(true);
    expect(portOf(state, 'd2.in').phantom).toBe(true);
    expect(single(readings).phantom).toBe(true);
  });

  // Partie 8, point 14 : le 48 V présent sur l'un des deux ports suffit. Un câble XLR asymétrique
  // ne conduit pas le 48 V : l'entrée du préampli (extrémité 1) le porte, la sortie du micro
  // (extrémité 0) non.
  it('48 V présent sur un seul des deux ports, celui de l’extrémité 1 : la sonde le signale', () => {
    const catalog = probeCatalog();
    const document = run(catalog, emptyDocument(), [
      { type: 'add-device', def: 'mic', at: at(2, 2) },
      { type: 'add-device', def: 'pre', at: at(2, 3) },
      { type: 'set-param', device: 'd2', param: 'phantom', value: true },
      xlr('xlr-unbalanced', ['d1', 'out'], ['d2', 'in']),
      { type: 'add-probe', cable: 'c3' },
    ]);
    const { state, readings } = read(catalog, document);
    expect(portOf(state, 'd1.out').phantom).toBe(false);
    expect(portOf(state, 'd2.in').phantom).toBe(true);
    expect(single(readings).phantom).toBe(true);
  });

  it('48 V absent des deux ports : la sonde ne le signale pas', () => {
    const catalog = probeCatalog();
    const document = run(catalog, emptyDocument(), [
      { type: 'add-device', def: 'mic', at: at(2, 2) },
      { type: 'add-device', def: 'pre', at: at(2, 3) },
      xlr('xlr-unbalanced', ['d1', 'out'], ['d2', 'in']),
      { type: 'add-probe', cable: 'c3' },
    ]);
    expect(single(read(catalog, document).readings).phantom).toBe(false);
  });

  it('la lecture suit le document : gain changé en amont, niveau changé sur la sonde en aval', () => {
    const catalog = l2Catalog();
    // d8 : étage ligne en (5 ; 7), à 1 m du préampli d2 en (5 ; 6).
    const rig = run(catalog, baseDocument(catalog), [
      { type: 'add-device', def: 'stage', at: at(5, 7) },
      xlr('xlr', ['d2', 'out'], ['d8', 'in']),
      { type: 'add-probe', cable: 'c9' },
    ]);
    const quiet = single(read(catalog, rig).readings);
    const loud = single(
      read(
        catalog,
        run(catalog, rig, [{ type: 'set-param', device: 'd2', param: 'gain', value: 40 }]),
      ).readings,
    );
    // Sortie du préampli (100 Ω) chargée par 10 kΩ : -32,5933 + gain + 20 log(10000 / 10100).
    const loaded = expectedDbu + 20 * Math.log10(10000 / 10100);
    expectLevel(quiet.peak, loaded, 'gain nul');
    expectLevel(loud.peak, loaded + 40, 'gain de 40 dB');
    // -32,68 dBu après un chemin actif : « trop faible » ; +7,32 dBu : correct.
    expect(quiet.status).toBe('low');
    expect(loud.status).toBe('ok');
    expect(loud.signals.map((signal) => signal.amplified)).toEqual([true]);
  });
});

describe('défauts et avertissements : réunion des deux ports', () => {
  it('câble croisé : la sonde porte « polarity-inverted », quel que soit le bout qui le signale', () => {
    const catalog = l2Catalog();
    const document = run(catalog, emptyDocument(), [
      { type: 'add-device', def: 'mic', at: at(2, 2) },
      { type: 'add-device', def: 'pre', at: at(2, 3) },
      { type: 'add-source', profile: 'voice', effort: 'medium', at: at(2, 1) },
      { type: 'aim-microphone', microphone: 'd1', source: 's3', distanceM: 0.1 },
      xlr('xlr-crossed', ['d1', 'out'], ['d2', 'in']),
      { type: 'add-probe', cable: 'c4' },
    ]);
    const { state, readings } = read(catalog, document);
    const reading = single(readings);
    expect(reading.faults).toContain('polarity-inverted');
    expect(reading.faults).toEqual(
      union(FAULT_CODES, portOf(state, 'd1.out').faults, portOf(state, 'd2.in').faults),
    );
  });

  // Guitare (jack asymétrique) sur 9 m de câble, au-delà des 6 m admis.
  it('jack de 9 m : la sonde porte « unbalanced-long »', () => {
    const catalog = l2Catalog();
    const document = run(catalog, emptyDocument(), [
      { type: 'add-device', def: 'gtr', at: at(10, 2) },
      { type: 'add-device', def: 'di', at: at(10, 3) },
      {
        type: 'add-cable',
        def: 'jack-ts',
        lengthM: 9,
        ends: [
          { device: 'd2', port: 'in' },
          { device: 'd1', port: 'out' },
        ],
      },
      { type: 'add-probe', cable: 'c3' },
    ]);
    const { state, readings } = read(catalog, document);
    const reading = single(readings);
    expect(reading.faults).toContain('unbalanced-long');
    expect(reading.faults).toEqual(
      union(FAULT_CODES, portOf(state, 'd2.in').faults, portOf(state, 'd1.out').faults),
    );
    // Extrémité 0 sur l'entrée de la boîte de direct : même réseau, même niveau que la guitare.
    expect(reading.peak).toBe(portOf(state, 'd2.in').peak);
    expectLevel(reading.peak, -10, 'guitare à vide, boîte de direct non chargée');
  });

  // Source ligne à l'effort fort : +14 dBu à vide, 14 + 20 log(10000 / 10100) = 13,91 dBu sur une
  // entrée de 10 kΩ, au-dessus de la fenêtre cible (+9 dBu).
  it('avertissements : la sonde porte « reduced-headroom » d’une ligne trop chaude', () => {
    const catalog = l2Catalog();
    const document = run(catalog, emptyDocument(), [
      { type: 'add-device', def: 'line', at: at(2, 2) },
      { type: 'add-device', def: 'stage', at: at(2, 3) },
      { type: 'set-param', device: 'd1', param: 'effort', value: 'high' },
      xlr('xlr', ['d1', 'out'], ['d2', 'in']),
      { type: 'add-probe', cable: 'c3' },
    ]);
    const { state, readings } = read(catalog, document);
    const reading = single(readings);
    expectLevel(reading.peak, 14 + 20 * Math.log10(10000 / 10100), 'ligne à l’effort fort');
    expect(reading.warnings).toContain('reduced-headroom');
    expect(reading.warnings).toEqual(
      union(WARNING_CODES, portOf(state, 'd1.out').warnings, portOf(state, 'd2.in').warnings),
    );
  });
});

// Partie 2.8 : « Défauts et avertissements : réunion de ceux des deux ports. » Les deux bouts d'un
// câble sont sur le même réseau, mais ne portent pas toujours les mêmes avertissements : « marge
// réduite » ne concerne qu'un port de nature ligne (lot L1, réponses A et B).
//
//   d1 : source ligne (100 Ω), effort fort : +14 dBu à vide
//   d2 : splitter passif, ports de nature micro, chemins transparents (fils)
//   d3 : étage ligne, entrée de 10 kΩ
//   c4 : d1.out (ligne) vers d2.in (micro) ; c5 : d2.direct (micro) vers d3.in (ligne)
//   niveau du réseau : 14 + 20 log(10000 / 10100) = 13,91 dBu, au-dessus de la fenêtre (+9 dBu)
// Sur c5, l'extrémité 0 (d2.direct, nature micro) ne porte aucun avertissement ; l'extrémité 1
// (d3.in, nature ligne) porte « reduced-headroom ». Sur c4, c'est l'inverse.
describe('avertissement porté par un seul bout du câble', () => {
  function hotLineThroughSplitter(catalog: Catalog): ProjectDocument {
    return run(catalog, emptyDocument(), [
      { type: 'add-device', def: 'line', at: at(2, 2) },
      { type: 'add-device', def: 'split', at: at(2, 3) },
      { type: 'add-device', def: 'stage', at: at(2, 4) },
      { type: 'set-param', device: 'd1', param: 'effort', value: 'high' },
      xlr('xlr', ['d1', 'out'], ['d2', 'in']),
      xlr('xlr', ['d2', 'direct'], ['d3', 'in']),
    ]);
  }

  it('avertissement présent seulement à l’extrémité 1 : la sonde le porte', () => {
    const catalog = l2Catalog();
    const document = run(catalog, hotLineThroughSplitter(catalog), [
      { type: 'add-probe', cable: 'c5' },
    ]);
    expect(document.installation.cables[1]?.ends).toEqual([
      { device: 'd2', port: 'direct' },
      { device: 'd3', port: 'in' },
    ]);
    const { state, readings } = read(catalog, document);
    // Le montage donne bien un avertissement au seul bout 1.
    expect(portOf(state, 'd2.direct').warnings).toEqual([]);
    expect(portOf(state, 'd3.in').warnings).toEqual(['reduced-headroom']);
    const reading = single(readings);
    expectLevel(reading.peak, 14 + 20 * Math.log10(10000 / 10100), 'ligne à l’effort fort');
    expect(reading.warnings).toEqual(['reduced-headroom']);
  });

  it('avertissement présent seulement à l’extrémité 0 : la sonde le porte aussi', () => {
    const catalog = l2Catalog();
    const document = run(catalog, hotLineThroughSplitter(catalog), [
      { type: 'add-probe', cable: 'c4' },
    ]);
    const { state, readings } = read(catalog, document);
    expect(portOf(state, 'd1.out').warnings).toEqual(['reduced-headroom']);
    expect(portOf(state, 'd2.in').warnings).toEqual([]);
    expect(single(readings).warnings).toEqual(['reduced-headroom']);
  });

  it('une sonde sur chaque câble : chacune porte la réunion des deux bouts du sien', () => {
    const catalog = l2Catalog();
    const document = run(catalog, hotLineThroughSplitter(catalog), [
      { type: 'add-probe', cable: 'c5' },
      { type: 'add-probe', cable: 'c4' },
    ]);
    const { state, readings } = read(catalog, document);
    expect(readings.map((reading) => reading.cable)).toEqual(['c5', 'c4']);
    expect(readings.map((reading) => reading.warnings)).toEqual([
      union(WARNING_CODES, portOf(state, 'd2.direct').warnings, portOf(state, 'd3.in').warnings),
      union(WARNING_CODES, portOf(state, 'd1.out').warnings, portOf(state, 'd2.in').warnings),
    ]);
    expect(readings.map((reading) => reading.warnings)).toEqual([
      ['reduced-headroom'],
      ['reduced-headroom'],
    ]);
  });
});

describe('câble qui relie deux domaines', () => {
  // d1 : source ligne (+4 dBu, 100 Ω) ; d2 : convertisseur A/N (entrée 10 kΩ) ; d3 : entrée ligne
  // analogique sur embase coaxiale. Le câble coaxial relie la sortie numérique de d2 à l'entrée
  // analogique de d3 : aucun signal ne passe (lot L1).
  //   sortie numérique : 4 + 20 log(10000 / 10100) - 18 = -14,086 dBFS.
  function rig(
    catalog: Catalog,
    ends: [[string, string], [string, string]],
    withSource: boolean,
  ): ProjectDocument {
    const actions: Action[] = [
      { type: 'add-device', def: 'line', at: at(1, 1) },
      { type: 'add-device', def: 'adc', at: at(2, 1) },
      { type: 'add-device', def: 'coax', at: at(3, 1) },
    ];
    if (withSource) {
      actions.push(xlr('xlr', ['d1', 'out'], ['d2', 'in']));
    }
    actions.push(xlr('bnc', ends[0], ends[1]), {
      type: 'add-probe',
      cable: withSource ? 'c5' : 'c4',
    });
    return run(catalog, emptyDocument(), actions);
  }

  it('extrémité 0 sans signal, extrémité 1 qui en porte un : la lecture est celle de l’extrémité 1', () => {
    const catalog = l2Catalog();
    const { state, readings } = read(
      catalog,
      rig(
        catalog,
        [
          ['d3', 'in'],
          ['d2', 'out'],
        ],
        true,
      ),
    );
    const reading = single(readings);
    expect(portOf(state, 'd3.in').status).toBe('absent');
    expect(reading.unit).toBe('dBFS');
    expectLevel(reading.peak, 4 + 20 * Math.log10(10000 / 10100) - 18, 'sortie numérique');
    expectReadingOfPort(reading, portOf(state, 'd2.out'));
  });

  it('extrémité 0 qui porte le signal : la lecture est la sienne', () => {
    const catalog = l2Catalog();
    const { state, readings } = read(
      catalog,
      rig(
        catalog,
        [
          ['d2', 'out'],
          ['d3', 'in'],
        ],
        true,
      ),
    );
    const reading = single(readings);
    expect(reading.unit).toBe('dBFS');
    expectReadingOfPort(reading, portOf(state, 'd2.out'));
  });

  // Partie 8, point 14 : sans signal, l'unité est celle du port de l'extrémité 0.
  it.each<[string, [[string, string], [string, string]], 'dBu' | 'dBFS']>([
    [
      'extrémité 0 analogique',
      [
        ['d3', 'in'],
        ['d2', 'out'],
      ],
      'dBu',
    ],
    [
      'extrémité 0 numérique',
      [
        ['d2', 'out'],
        ['d3', 'in'],
      ],
      'dBFS',
    ],
  ])('aucun des deux bouts ne porte de signal, %s : « absent », unité %s', (_what, ends, unit) => {
    const catalog = l2Catalog();
    const reading = single(read(catalog, rig(catalog, ends, false)).readings);
    expect(reading.status).toBe('absent');
    expect(reading.peak).toBeNull();
    expect(reading.mean).toBeNull();
    expect(reading.signals).toEqual([]);
    expect(reading.unit).toBe(unit);
  });

  // Partie 8, point 14 : si les deux extrémités portent un signal, la lecture est celle de
  // l'extrémité 0. Erreur plausible : un câble coaxial entre la sortie analogique d'une source
  // (+4 dBu à vide : rien ne la charge, le câble ne transporte rien) et la sortie numérique du
  // convertisseur (-14,086 dBFS).
  //   d1 : source ligne XLR ; d2 : convertisseur ; d3 : source ligne coaxiale ;
  //   c4 : d1.out vers d2.in ; c5 : le câble coaxial, sondé.
  function bothLive(catalog: Catalog, ends: [[string, string], [string, string]]): ProjectDocument {
    return run(catalog, emptyDocument(), [
      { type: 'add-device', def: 'line', at: at(1, 1) },
      { type: 'add-device', def: 'adc', at: at(2, 1) },
      { type: 'add-device', def: 'coax-src', at: at(3, 1) },
      xlr('xlr', ['d1', 'out'], ['d2', 'in']),
      xlr('bnc', ends[0], ends[1]),
      { type: 'add-probe', cable: 'c5' },
    ]);
  }

  it('les deux bouts portent un signal, extrémité 0 analogique : lecture en dBu, +4 dBu', () => {
    const catalog = probeCatalog();
    const { state, readings } = read(
      catalog,
      bothLive(catalog, [
        ['d3', 'out'],
        ['d2', 'out'],
      ]),
    );
    const reading = single(readings);
    expect(portOf(state, 'd2.out').status).not.toBe('absent');
    expect(portOf(state, 'd3.out').status).not.toBe('absent');
    expect(reading.unit).toBe('dBu');
    expectLevel(reading.peak, 4, 'sortie analogique à vide');
    expectReadingOfPort(reading, portOf(state, 'd3.out'));
    expect(reading.signals.map((signal) => signal.origin)).toEqual(['d3']);
  });

  it('les deux bouts portent un signal, extrémité 0 numérique : lecture en dBFS, -14,086 dBFS', () => {
    const catalog = probeCatalog();
    const { state, readings } = read(
      catalog,
      bothLive(catalog, [
        ['d2', 'out'],
        ['d3', 'out'],
      ]),
    );
    const reading = single(readings);
    expect(reading.unit).toBe('dBFS');
    expectLevel(reading.peak, 4 + 20 * Math.log10(10000 / 10100) - 18, 'sortie numérique');
    expectReadingOfPort(reading, portOf(state, 'd2.out'));
    expect(reading.signals.map((signal) => signal.origin)).toEqual(['d1']);
  });
});

describe('pureté de readProbes', () => {
  it('ne modifie ni le document ni l’état, même gelés ; deux appels rendent la même lecture', () => {
    const catalog = l2Catalog();
    const document = deepFreeze(
      run(catalog, baseDocument(catalog), [{ type: 'add-probe', cable: 'c6' }]),
    );
    const state = deepFreeze(stateOf(catalog, document));
    const before = JSON.stringify([document, state]);
    const first = readProbes(document, state);
    const second = readProbes(document, state);
    expect(JSON.stringify(second)).toBe(JSON.stringify(first));
    expect(JSON.stringify([document, state])).toBe(before);
  });
});
