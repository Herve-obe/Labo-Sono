// Tests d'acceptation du lot L2 : données ajoutées au catalogue (contrat du lot L2, partie 7,
// valeurs validées par Hervé le 17/12/2026, D-042).
//
// Les tableaux ci-dessous sont recopiés à la main de la partie 7 du contrat. Ils ne sont jamais lus
// dans les fichiers contrôlés. Un écart entre un fichier et ces tableaux est à signaler au chef de
// projet : on ne corrige ni le tableau ni la donnée sans revenir au contrat.
//
// Les fichiers sont lus au moment du test, pas au chargement : tant qu'une donnée manque, chaque
// test échoue pour son propre compte.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { catalog, engineSettings, plans } from '@labo-sono/content';

const dataDir = fileURLToPath(new URL('../data', import.meta.url));

type JsonObject = Record<string, unknown>;

function isRecord(value: unknown): value is JsonObject {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function listOf(value: unknown): JsonObject[] {
  return Array.isArray(value) ? (value as unknown[]).filter(isRecord) : [];
}

function readJson(file: string): unknown {
  return JSON.parse(readFileSync(join(dataDir, file), 'utf8')) as unknown;
}

function equipmentOf(id: string): JsonObject {
  const found = listOf(readJson('equipment.json')).find((item) => item.id === id);
  if (found === undefined) {
    throw new Error(`équipement absent de equipment.json : ${id}`);
  }
  return found;
}

function portOf(equipmentId: string, portId: string): JsonObject {
  const found = listOf(equipmentOf(equipmentId).ports).find((port) => port.id === portId);
  if (found === undefined) {
    throw new Error(`port absent : ${equipmentId}.${portId}`);
  }
  return found;
}

// Champs techniques d'un port : tout sauf son identifiant et son libellé.
function technical(port: JsonObject): JsonObject {
  const { id: _id, label: _label, ...rest } = port;
  // Un besoin de 48 V « tolerated » est la valeur par défaut : il peut être écrit ou absent.
  if (rest.phantom === 'tolerated') {
    delete rest.phantom;
  }
  return rest;
}

// Chemins internes, écrits « entrée > sortie : couplage [transparent] étages ».
function pathsOf(equipmentId: string): string[] {
  return listOf(equipmentOf(equipmentId).paths)
    .map(
      (path) =>
        `${String(path.from)} > ${String(path.to)} : ${String(path.coupling)}${
          path.transparent === true ? ' transparent' : ''
        } ${JSON.stringify(path.stages)}`,
    )
    .sort();
}

const dbu = (value: number): JsonObject => ({ value, unit: 'dBu' });
const dbv = (value: number): JsonObject => ({ value, unit: 'dBV' });

// ---------------------------------------------------------------------------------------------
// Partie 7.1 : ports
// ---------------------------------------------------------------------------------------------

// Sortie ligne professionnelle des entrées génériques : XLR mâle, symétrique, 100 Ω, nominal
// +4 dBu, maximal +22 dBu.
const LINE_OUT: JsonObject = {
  connector: 'xlr3',
  gender: 'male',
  direction: 'out',
  signal: 'line',
  balanced: true,
  impedanceOhm: 100,
  nominalLevel: dbu(4),
  maxLevel: dbu(22),
};

const CONSUMER_IN = (connector: string): JsonObject => ({
  connector,
  direction: 'in',
  signal: 'line',
  balanced: false,
  impedanceOhm: 10000,
  nominalLevel: dbv(-10),
  maxLevel: dbu(11.2),
});

// Voies du boîtier de scène : toutes symétriques, sans impédance ni niveau.
const BOX_SEND: JsonObject = {
  connector: 'xlr3',
  gender: 'female',
  direction: 'in',
  signal: 'mic',
  balanced: true,
};
const BOX_RETURN: JsonObject = {
  connector: 'xlr3',
  gender: 'male',
  direction: 'out',
  signal: 'line',
  balanced: true,
};
const FAN_SEND: JsonObject = {
  connector: 'xlr3',
  gender: 'male',
  direction: 'out',
  signal: 'mic',
  balanced: true,
};
const FAN_RETURN: JsonObject = {
  connector: 'xlr3',
  gender: 'female',
  direction: 'in',
  signal: 'line',
  balanced: true,
};

const SENDS = ['1', '2', '3', '4', '5', '6', '7', '8'];
const RETURNS = ['a', 'b', 'c', 'd'];

const SPLITTER_OUT: JsonObject = {
  connector: 'xlr3',
  gender: 'male',
  direction: 'out',
  signal: 'mic',
  balanced: true,
  impedanceOhm: 50,
  maxLevel: dbu(21),
};
const AMP_IN: JsonObject = {
  connector: 'xlr3',
  gender: 'female',
  direction: 'in',
  signal: 'line',
  balanced: true,
  impedanceOhm: 20000,
  maxLevel: dbu(22),
};
// Sortie d'enceinte : « symétrique : sans objet », le champ est absent.
const AMP_OUT: JsonObject = {
  connector: 'speakon-nl4',
  direction: 'out',
  signal: 'speaker',
  impedanceOhm: 0.04,
  maxLevel: dbu(38.2),
  powerW: 500,
};
const PASSIVE_SPEAKER_IN: JsonObject = {
  connector: 'speakon-nl4',
  direction: 'in',
  signal: 'speaker',
  impedanceOhm: 8,
  sensitivity: { value: 96, unit: 'dB SPL (1 W, 1 m)' },
  powerW: 250,
};

// Équipement, port, champs techniques attendus.
const EXPECTED_PORTS: [string, string, JsonObject][] = [
  [
    'input-instrument',
    'in',
    {
      connector: 'jack635-ts',
      direction: 'in',
      signal: 'instrument',
      balanced: false,
      impedanceOhm: 1000000,
      maxLevel: dbu(17),
      accepts: ['instrument', 'line'],
    },
  ],
  ['input-instrument', 'out', LINE_OUT],
  ['input-consumer', 'in-rca', CONSUMER_IN('rca')],
  ['input-consumer', 'in-minijack', CONSUMER_IN('minijack35')],
  ['input-consumer', 'out', LINE_OUT],
  [
    'computer',
    'out',
    {
      connector: 'minijack35',
      direction: 'out',
      signal: 'line',
      balanced: false,
      impedanceOhm: 10,
    },
  ],
  ...SENDS.map((n): [string, string, JsonObject] => ['stagebox-analog', `box-send-${n}`, BOX_SEND]),
  ...RETURNS.map((x): [string, string, JsonObject] => [
    'stagebox-analog',
    `box-return-${x}`,
    BOX_RETURN,
  ]),
  ...SENDS.map((n): [string, string, JsonObject] => ['stagebox-analog', `fan-send-${n}`, FAN_SEND]),
  ...RETURNS.map((x): [string, string, JsonObject] => [
    'stagebox-analog',
    `fan-return-${x}`,
    FAN_RETURN,
  ]),
  [
    'splitter-active',
    'in',
    {
      connector: 'xlr3',
      gender: 'female',
      direction: 'in',
      signal: 'mic',
      balanced: true,
      impedanceOhm: 2000,
      maxLevel: dbu(21),
    },
  ],
  ['splitter-active', 'out-1', SPLITTER_OUT],
  ['splitter-active', 'out-2', SPLITTER_OUT],
  ['splitter-active', 'out-3', SPLITTER_OUT],
  ['amp-2ch', 'in-1', AMP_IN],
  ['amp-2ch', 'in-2', AMP_IN],
  ['amp-2ch', 'out-1', AMP_OUT],
  ['amp-2ch', 'out-2', AMP_OUT],
  ['speaker-passive', 'in', PASSIVE_SPEAKER_IN],
  ['monitor-passive', 'in', PASSIVE_SPEAKER_IN],
  [
    'speaker-active',
    'in',
    {
      connector: 'xlr3',
      gender: 'female',
      direction: 'in',
      signal: 'line',
      balanced: true,
      impedanceOhm: 10000,
      maxLevel: dbu(22),
    },
  ],
  [
    'speaker-active',
    'thru',
    { connector: 'xlr3', gender: 'male', direction: 'out', signal: 'line', balanced: true },
  ],
];

// Identifiant, libellé, famille, ports dans l'ordre de la description.
const EXPECTED_EQUIPMENT: [string, string, string, string[]][] = [
  ['input-instrument', 'Entrée instrument générique', 'console', ['in', 'out']],
  [
    'input-consumer',
    'Entrée ligne grand public générique',
    'console',
    ['in-rca', 'in-minijack', 'out'],
  ],
  ['computer', 'Ordinateur (sortie casque)', 'source', ['out']],
  [
    'stagebox-analog',
    'Boîtier de scène et multipaire 8/4',
    'transport',
    [
      ...SENDS.map((n) => `box-send-${n}`),
      ...RETURNS.map((x) => `box-return-${x}`),
      ...SENDS.map((n) => `fan-send-${n}`),
      ...RETURNS.map((x) => `fan-return-${x}`),
    ],
  ],
  ['splitter-active', 'Splitter actif', 'transport', ['in', 'out-1', 'out-2', 'out-3']],
  ['amp-2ch', 'Amplificateur 2 canaux', 'loudspeaker', ['in-1', 'in-2', 'out-1', 'out-2']],
  ['speaker-passive', 'Enceinte passive', 'loudspeaker', ['in']],
  ['monitor-passive', 'Retour de scène passif', 'loudspeaker', ['in']],
  ['speaker-active', 'Enceinte active', 'loudspeaker', ['in', 'thru']],
];

const L1_EQUIPMENT_COUNT = 20;

describe('partie 7.1 : équipements ajoutés', () => {
  // Contrat, partie 8, point 17 : « l'ordre des équipements est celui de la partie 7.1 (le tableau
  // de la partie 3 est corrigé) ». EXPECTED_EQUIPMENT est écrit dans cet ordre.
  it('les vingt équipements du lot L1 restent en tête, les neuf nouveaux suivent dans l’ordre de la partie 7.1', () => {
    const ids = listOf(readJson('equipment.json')).map((item) => String(item.id));
    expect(ids).toHaveLength(29);
    expect(ids.slice(0, 2)).toEqual(['mic-dynamic-vocal', 'mic-dynamic-instrument']);
    expect(ids.slice(L1_EQUIPMENT_COUNT)).toEqual([
      'input-instrument',
      'input-consumer',
      'computer',
      'stagebox-analog',
      'splitter-active',
      'amp-2ch',
      'speaker-passive',
      'monitor-passive',
      'speaker-active',
    ]);
    expect(ids.slice(L1_EQUIPMENT_COUNT)).toEqual(EXPECTED_EQUIPMENT.map(([id]) => id));
    expect(new Set(ids).size).toBe(29);
  });

  it.each(EXPECTED_EQUIPMENT)(
    '%s : libellé « %s », famille « %s », ports dans l’ordre',
    (id, label, family, ports) => {
      const item = equipmentOf(id);
      expect(item.label).toBe(label);
      expect(item.family).toBe(family);
      expect(listOf(item.ports).map((port) => String(port.id))).toEqual(ports);
    },
  );

  it.each(EXPECTED_PORTS)(
    '%s, port « %s » : connecteur, genre, sens, nature, impédance et niveaux',
    (id, port, expected) => {
      expect(technical(portOf(id, port))).toEqual(expected);
    },
  );

  it('chaque port ajouté porte un libellé en français', () => {
    for (const [id, , , ports] of EXPECTED_EQUIPMENT) {
      for (const port of ports) {
        expect(String(portOf(id, port).label ?? '').trim().length, `${id}.${port}`).toBeGreaterThan(
          0,
        );
      }
    }
  });

  // ------------------------------------------------------------------------------------------
  // Réglages et chemins
  // ------------------------------------------------------------------------------------------

  it('input-instrument : réglage « gain » et chemin actif comme « input-line »', () => {
    expect(equipmentOf('input-instrument').params).toEqual(equipmentOf('input-line').params);
    expect(pathsOf('input-line')).toHaveLength(1);
    expect(pathsOf('input-instrument')).toEqual(pathsOf('input-line'));
    // Rappel du lot L1 : gain de 0 dB au repos, sans bornes.
    expect(listOf(equipmentOf('input-instrument').params)[0]).toMatchObject({
      id: 'gain',
      kind: 'number',
      default: 0,
      unit: 'dB',
    });
  });

  it('input-consumer : réglage « gain » comme « input-line », deux chemins actifs avec le même étage de gain', () => {
    expect(equipmentOf('input-consumer').params).toEqual(equipmentOf('input-line').params);
    const stages = JSON.stringify(listOf(equipmentOf('input-line').paths)[0]?.stages);
    expect(stages).toContain('gain');
    expect(pathsOf('input-consumer')).toEqual([
      `in-minijack > out : active ${stages}`,
      `in-rca > out : active ${stages}`,
    ]);
  });

  it('computer : réglage « volume » comme le smartphone, générateur électrique de profil « computer »', () => {
    const item = equipmentOf('computer');
    expect(item.params).toEqual(equipmentOf('smartphone').params);
    expect(listOf(item.params).map((param) => param.id)).toEqual(['volume']);
    expect(item.generators).toEqual([
      { kind: 'electric', port: 'out', profile: 'computer', effortParam: 'volume' },
    ]);
    expect(item.paths).toEqual([]);
  });

  it('profil « computer » : dBu, -26, -16 et -6 à vide, facteur de crête de 10 dB', () => {
    const profiles = listOf(readJson('source-profiles.json'));
    const profile = profiles.find((candidate) => candidate.id === 'computer');
    expect(profile).toMatchObject({
      id: 'computer',
      kind: 'electric',
      unit: 'dBu',
      mean: { low: -26, medium: -16, high: -6 },
      crestDb: 10,
    });
    // Le profil s'ajoute aux vingt profils du lot L1.
    expect(profiles).toHaveLength(21);
  });

  it('stagebox-analog : deux parties, « Boîtier de scène » et « Éclaté régie », liaison de 30 m', () => {
    const item = equipmentOf('stagebox-analog');
    expect(item.linkLengthM).toBe(30);
    expect(item.parts).toEqual([
      {
        id: 'box',
        label: 'Boîtier de scène',
        ports: [...SENDS.map((n) => `box-send-${n}`), ...RETURNS.map((x) => `box-return-${x}`)],
      },
      {
        id: 'fan',
        label: 'Éclaté régie',
        ports: [...SENDS.map((n) => `fan-send-${n}`), ...RETURNS.map((x) => `fan-return-${x}`)],
      },
    ]);
    expect(item.params).toEqual([]);
    expect(item.generators).toEqual([]);
    expect(item.phantomSupplies).toEqual([]);
  });

  it('stagebox-analog : libellés « Départ 1 » à « Départ 8 » et « Retour A » à « Retour D » sur le boîtier', () => {
    for (const n of SENDS) {
      expect(portOf('stagebox-analog', `box-send-${n}`).label).toBe(`Départ ${n}`);
    }
    for (const x of RETURNS) {
      expect(portOf('stagebox-analog', `box-return-${x}`).label).toBe(`Retour ${x.toUpperCase()}`);
    }
  });

  // Contrat, partie 8, point 16 : « les ports de l'éclaté portent les mêmes libellés que ceux du
  // boîtier (« Départ 1 », « Retour A ») ».
  it('stagebox-analog : les ports de l’éclaté portent les mêmes libellés que ceux du boîtier', () => {
    for (const n of SENDS) {
      expect(portOf('stagebox-analog', `fan-send-${n}`).label).toBe(`Départ ${n}`);
    }
    for (const x of RETURNS) {
      expect(portOf('stagebox-analog', `fan-return-${x}`).label).toBe(`Retour ${x.toUpperCase()}`);
    }
  });

  it('stagebox-analog : douze chemins passifs transparents, sans étage', () => {
    expect(pathsOf('stagebox-analog')).toEqual(
      [
        ...SENDS.map((n) => `box-send-${n} > fan-send-${n} : passive transparent []`),
        ...RETURNS.map((x) => `fan-return-${x} > box-return-${x} : passive transparent []`),
      ].sort(),
    );
  });

  it('splitter-active : réglage « 48 V » faux par défaut, qui alimente le port « in »', () => {
    const item = equipmentOf('splitter-active');
    expect(item.params).toEqual([
      { id: 'phantom', label: '48 V', kind: 'boolean', default: false },
    ]);
    expect(item.phantomSupplies).toEqual([{ ports: ['in'], when: { param: 'phantom' } }]);
  });

  it('splitter-active : trois chemins actifs, chacun avec un étage de gain de 0 dB', () => {
    const stage = JSON.stringify([{ kind: 'gain', db: 0 }]);
    expect(pathsOf('splitter-active')).toEqual([
      `in > out-1 : active ${stage}`,
      `in > out-2 : active ${stage}`,
      `in > out-3 : active ${stage}`,
    ]);
  });

  it.each([
    ['attenuation-1', 'Atténuateur 1'],
    ['attenuation-2', 'Atténuateur 2'],
  ])('amp-2ch : réglage « %s » (« %s »), de -40 à 0 dB, pas de 1, 0 par défaut', (id, label) => {
    const param = listOf(equipmentOf('amp-2ch').params).find((candidate) => candidate.id === id);
    expect(param).toEqual({
      id,
      label,
      kind: 'number',
      min: -40,
      max: 0,
      step: 1,
      default: 0,
      unit: 'dB',
    });
  });

  it('amp-2ch : deux réglages, deux chemins actifs : atténuateur, puis gain fixe de 32 dB', () => {
    expect(listOf(equipmentOf('amp-2ch').params).map((param) => param.id)).toEqual([
      'attenuation-1',
      'attenuation-2',
    ]);
    const stages = (n: number): string =>
      JSON.stringify([
        { kind: 'gain', db: { param: `attenuation-${n}` } },
        { kind: 'gain', db: 32 },
      ]);
    expect(pathsOf('amp-2ch')).toEqual([
      `in-1 > out-1 : active ${stages(1)}`,
      `in-2 > out-2 : active ${stages(2)}`,
    ]);
  });

  it.each(['speaker-passive', 'monitor-passive'])(
    '%s : ni réglage, ni chemin, ni générateur',
    (id) => {
      const item = equipmentOf(id);
      expect(item.params).toEqual([]);
      expect(item.paths).toEqual([]);
      expect(item.generators).toEqual([]);
      expect(item.parts).toBeUndefined();
    },
  );

  it('speaker-active : un chemin passif transparent, sans étage, de « in » vers « thru »', () => {
    expect(pathsOf('speaker-active')).toEqual(['in > thru : passive transparent []']);
    expect(equipmentOf('speaker-active').params).toEqual([]);
  });

  // Contrat, partie 8, point 1 : le port d'entrée d'un chemin passif peut déclarer une impédance
  // (elle se met en parallèle avec la charge ramenée par le chemin). C'est le cas de l'enceinte
  // active : 10 kΩ sur « in », rien sur « thru » (partie 7.1).
  it('speaker-active : l’entrée du chemin passif déclare ses 10 kΩ, le renvoi ne déclare rien', () => {
    expect(portOf('speaker-active', 'in').impedanceOhm).toBe(10000);
    expect(portOf('speaker-active', 'thru').impedanceOhm).toBeUndefined();
    expect(portOf('speaker-active', 'thru').maxLevel).toBeUndefined();
    expect(portOf('speaker-active', 'thru').nominalLevel).toBeUndefined();
  });

  it('seul le boîtier de scène est en plusieurs parties', () => {
    const withParts = listOf(readJson('equipment.json'))
      .filter((item) => item.parts !== undefined || item.linkLengthM !== undefined)
      .map((item) => item.id);
    expect(withParts).toEqual(['stagebox-analog']);
  });
});

// ---------------------------------------------------------------------------------------------
// Partie 7.2 : câbles
// ---------------------------------------------------------------------------------------------

const EXPECTED_LENGTHS: [string, number[]][] = [
  ['xlr3-mf', [1, 2.5, 5, 10, 15, 20, 30]],
  ['jack635-ts', [1.5, 3, 6, 9]],
  ['jack635-trs', [1.5, 3, 6, 9]],
  ['minijack35', [0.6, 1.5, 3]],
  ['rca', [0.6, 1.5, 3, 6]],
  ['usb-a-b', [1, 2, 3]],
  ['speakon-nl2', [1.5, 3, 5, 10, 15, 20]],
  ['speakon-nl4', [5, 10, 15, 20]],
  ['xlr3f-jack635-trs', [1.5, 3, 6]],
  ['jack635-trs-xlr3m', [1.5, 3, 6]],
  ['minijack35-rca', [0.9, 1.5, 3, 6]],
];

// Identifiant, libellé, extrémité 0, extrémité 1, symétrique.
const EXPECTED_NEW_CABLES: [string, string, JsonObject, JsonObject, boolean][] = [
  [
    'speakon-nl2',
    'Câble d’enceinte speakON 2 points',
    { connector: 'speakon-nl2' },
    { connector: 'speakon-nl2' },
    false,
  ],
  [
    'speakon-nl4',
    'Câble d’enceinte speakON 4 points',
    { connector: 'speakon-nl4' },
    { connector: 'speakon-nl4' },
    false,
  ],
  [
    'xlr3f-jack635-trs',
    'Adaptateur XLR femelle vers jack TRS',
    { connector: 'xlr3', gender: 'female' },
    { connector: 'jack635-trs' },
    true,
  ],
  [
    'jack635-trs-xlr3m',
    'Adaptateur jack TRS vers XLR mâle',
    { connector: 'jack635-trs' },
    { connector: 'xlr3', gender: 'male' },
    true,
  ],
  [
    'minijack35-rca',
    'Câble mini-jack vers RCA',
    { connector: 'minijack35' },
    { connector: 'rca' },
    false,
  ],
];

function cableOf(id: string): JsonObject {
  const found = listOf(readJson('cables.json')).find((cable) => cable.id === id);
  if (found === undefined) {
    throw new Error(`câble absent de cables.json : ${id}`);
  }
  return found;
}

// L'apostrophe peut être droite ou typographique.
const plain = (text: unknown): string => String(text).replace(/\u2019/g, "'");

describe('partie 7.2 : câbles', () => {
  it('le fichier contient les onze câbles du contrat, dans l’ordre', () => {
    expect(listOf(readJson('cables.json')).map((cable) => cable.id)).toEqual(
      EXPECTED_LENGTHS.map(([id]) => id),
    );
  });

  it.each(EXPECTED_LENGTHS)('%s : longueurs %j', (id, lengths) => {
    expect(cableOf(id).lengthsM).toEqual(lengths);
  });

  it.each(EXPECTED_NEW_CABLES)(
    '%s : « %s », ses deux extrémités, symétrique ou non',
    (id, label, end0, end1, balanced) => {
      const cable = cableOf(id);
      expect(plain(cable.label)).toBe(plain(label));
      expect(cable.ends).toEqual([end0, end1]);
      expect(cable.balanced).toBe(balanced);
      expect(cable.invertsPolarity ?? false).toBe(false);
    },
  );
});

// ---------------------------------------------------------------------------------------------
// Partie 7.3 : plan
// ---------------------------------------------------------------------------------------------

const SMALL_VENUE = {
  id: 'small-venue',
  label: 'Petite salle',
  widthM: 16,
  depthM: 12,
  zones: [
    { id: 'stage', label: 'Scène', kind: 'stage', xM: 3, yM: 0, widthM: 10, depthM: 4 },
    { id: 'audience', label: 'Salle', kind: 'audience', xM: 0, yM: 4, widthM: 16, depthM: 8 },
    { id: 'control', label: 'Régie', kind: 'control', xM: 6.5, yM: 10, widthM: 3, depthM: 2 },
  ],
};

describe('partie 7.3 : plan « small-venue »', () => {
  it('plans.json contient un seul plan, « Petite salle », 16 m sur 12 m, avec ses trois zones', () => {
    expect(readJson('plans.json')).toEqual([SMALL_VENUE]);
  });

  it.each(SMALL_VENUE.zones)(
    'zone « $id » : « $label », en ($xM ; $yM), $widthM m sur $depthM m',
    (zone) => {
      const found = listOf(listOf(readJson('plans.json'))[0]?.zones).find(
        (candidate) => candidate.id === zone.id,
      );
      expect(found).toEqual(zone);
    },
  );

  it('l’export « plans » et le catalogue rendent ce plan', () => {
    expect(plans).toEqual([SMALL_VENUE]);
    expect(catalog.plans).toEqual([SMALL_VENUE]);
  });

  it('chaque zone tient dans le plan', () => {
    for (const zone of SMALL_VENUE.zones) {
      expect(zone.xM + zone.widthM, zone.id).toBeLessThanOrEqual(SMALL_VENUE.widthM);
      expect(zone.yM + zone.depthM, zone.id).toBeLessThanOrEqual(SMALL_VENUE.depthM);
    }
  });
});

// ---------------------------------------------------------------------------------------------
// Partie 7.4 : réglages du moteur
// ---------------------------------------------------------------------------------------------

// Les sept réglages du lot L1 (D-028) et les trois du lot L2.
const EXPECTED_SETTINGS = {
  alignmentDbuAt0Dbfs: 18,
  targetPeakDbfs: { min: -18, max: -6 },
  targetPeakDbu: { min: 0, max: 9 },
  lowPeakBelowDbfs: -18,
  unbalancedMaxLengthM: 6,
  minLoadToSourceRatio: 5,
  minDistanceM: 0.05,
  impedanceFaultRatio: 1,
  maxAimDistanceM: 10,
  gridM: 0.25,
};

function settingOf(key: string): JsonObject {
  const file = readJson('engine-settings.json');
  const entry = isRecord(file) ? file[key] : undefined;
  if (!isRecord(entry)) {
    throw new Error(`réglage absent de engine-settings.json : ${key}`);
  }
  return entry;
}

describe('partie 7.4 : réglages du moteur', () => {
  it('le fichier contient les dix réglages, et aucun autre', () => {
    const file = readJson('engine-settings.json');
    expect(Object.keys(isRecord(file) ? file : {}).sort()).toEqual(
      Object.keys(EXPECTED_SETTINGS).sort(),
    );
  });

  it.each([
    ['impedanceFaultRatio', 1],
    ['maxAimDistanceM', 10],
    ['gridM', 0.25],
    ['minLoadToSourceRatio', 5],
  ])('%s vaut %s', (key, value) => {
    expect(settingOf(key).value).toBe(value);
  });

  it.each(['impedanceFaultRatio', 'maxAimDistanceM', 'gridM'])(
    '%s porte sa provenance, sa source et sa note',
    (key) => {
      const entry = settingOf(key);
      expect(Object.keys(entry).sort()).toEqual(['note', 'provenance', 'source', 'value']);
      expect(['prd', 'norme', 'hypothese']).toContain(entry.provenance);
      for (const field of ['source', 'note']) {
        expect(String(entry[field]).trim().length, `${key}.${field}`).toBeGreaterThan(0);
        expect(String(entry[field]), `${key}.${field}`).not.toMatch(/[\u2013\u2014]/);
      }
    },
  );

  // Ces trois valeurs ne viennent ni du PRD ni d'une norme : ce sont des hypothèses du simulateur
  // (L2-hypotheses.md), validées par Hervé.
  it.each(['impedanceFaultRatio', 'maxAimDistanceM', 'gridM'])(
    '%s est une hypothèse du simulateur',
    (key) => {
      expect(settingOf(key).provenance).toBe('hypothese');
    },
  );

  it('la note de minLoadToSourceRatio dit qu’il s’agit du seuil de l’avertissement « source chargée »', () => {
    const note = String(settingOf('minLoadToSourceRatio').note).toLowerCase();
    expect(note).toContain('avertissement');
    expect(note).toContain('source chargée');
  });

  it('l’export « engineSettings » et le catalogue rendent ces dix valeurs, à plat', () => {
    expect(engineSettings).toEqual(EXPECTED_SETTINGS);
    expect(catalog.settings).toEqual(EXPECTED_SETTINGS);
  });
});
