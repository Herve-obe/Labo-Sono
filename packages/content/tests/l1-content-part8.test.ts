// Tests d'acceptation du lot L1 pour le paquet @labo-sono/content : précisions écrites après la
// première relecture (contrat du lot L1, partie 8, points 33 à 38 et 43 ; décisions D-035 et
// D-036). Écrits avant la correction du code et des données.
//
// Chaque refus est accompagné d'un témoin : la même donnée, sans le défaut, est acceptée. Un test
// ne peut donc pas passer pour une autre raison que la règle qu'il vérifie.
//
// Les valeurs attendues viennent du contrat, de docs/lots/L1-hypotheses.md et de calculs à la main
// écrits en commentaire. Les niveaux se comparent à 0,001 dB près.
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { evaluate } from '@labo-sono/engine';
import type {
  CableInstance,
  DeviceInstance,
  Installation,
  InstallationState,
  PortState,
} from '@labo-sono/engine';
import {
  catalog,
  equipment,
  equipmentSchema,
  portSchema,
  referenceValues,
  sourceProfileSchema,
  sourceProfiles,
} from '@labo-sono/content';

const repoDir = fileURLToPath(new URL('../../..', import.meta.url));
const dataDir = join(repoDir, 'packages/content/data');

// ---------------------------------------------------------------------------------------------
// Outils
// ---------------------------------------------------------------------------------------------

type JsonObject = Record<string, unknown>;

interface SchemaLike {
  safeParse(data: unknown): { success: boolean };
}

function accepts(schema: SchemaLike, data: unknown): boolean {
  return schema.safeParse(data).success;
}

function isRecord(value: unknown): value is JsonObject {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function listOf(value: unknown): JsonObject[] {
  return Array.isArray(value) ? (value as unknown[]).filter(isRecord) : [];
}

// Copie modifiable d'une donnée exportée (les exports du paquet sont gelés).
function clone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

function readJson(file: string): unknown {
  return JSON.parse(readFileSync(join(dataDir, file), 'utf8')) as unknown;
}

// Toutes les valeurs rangées sous une clé donnée, à n'importe quelle profondeur.
function valuesUnderKey(value: unknown, key: string, into: unknown[] = []): unknown[] {
  if (Array.isArray(value)) {
    for (const item of value as unknown[]) {
      valuesUnderKey(item, key, into);
    }
  } else if (isRecord(value)) {
    for (const [name, item] of Object.entries(value)) {
      if (name === key) {
        into.push(item);
      }
      valuesUnderKey(item, key, into);
    }
  }
  return into;
}

// Équipement du catalogue réel, en copie modifiable et sans type : les tests y changent une valeur.
function realEquipment(id: string): JsonObject {
  const found = equipment.find((item) => item.id === id);
  if (found === undefined) {
    throw new Error(`équipement absent du catalogue : ${id}`);
  }
  return clone(found) as unknown as JsonObject;
}

function realProfile(id: string): JsonObject {
  const found = sourceProfiles.find((item) => item.id === id);
  if (found === undefined) {
    throw new Error(`profil absent du catalogue : ${id}`);
  }
  return clone(found) as unknown as JsonObject;
}

function portOfItem(item: JsonObject, portId: string): JsonObject {
  const found = listOf(item.ports).find((port) => port.id === portId);
  if (found === undefined) {
    throw new Error(`port absent : ${String(item.id)}.${portId}`);
  }
  return found;
}

// Remplace des champs d'un port, sans toucher au reste de l'équipement.
function withPort(item: JsonObject, portId: string, changes: JsonObject): JsonObject {
  portOfItem(item, portId);
  return {
    ...item,
    ports: listOf(item.ports).map((port) => (port.id === portId ? { ...port, ...changes } : port)),
  };
}

const NOTE = 'Valeur de test.';
const assume = (...paths: string[]): JsonObject[] => paths.map((path) => ({ path, note: NOTE }));
// Lot L2 (contrat du lot L2, partie 8, point 15) : un rattachement vers une valeur chiffrée nomme
// la grandeur visée (« quantity ») ; un rattachement vers un champ sans nombre n'en porte pas.
const reference = (path: string, referenceValue: string, quantity?: string): JsonObject =>
  quantity === undefined ? { path, referenceValue } : { path, referenceValue, quantity };

const ANALOG_IN: JsonObject = {
  id: 'in',
  label: 'Entrée',
  connector: 'xlr3',
  gender: 'female',
  direction: 'in',
  signal: 'line',
  balanced: true,
};
const ANALOG_OUT: JsonObject = {
  id: 'out',
  label: 'Sortie',
  connector: 'xlr3',
  gender: 'male',
  direction: 'out',
  signal: 'line',
  balanced: true,
};
const DIGITAL_IN: JsonObject = {
  id: 'in',
  label: 'Entrée numérique',
  connector: 'bnc',
  direction: 'in',
  signal: 'digital',
};
const DIGITAL_OUT: JsonObject = {
  id: 'out',
  label: 'Sortie numérique',
  connector: 'bnc',
  direction: 'out',
  signal: 'digital',
};

// Équipement d'exemple sans aucune valeur chiffrée, écrit d'après le contrat (partie 2.2) : une
// entrée, une sortie, un chemin actif sans étage.
function rig(overrides: JsonObject = {}): JsonObject {
  return {
    id: 'test-stage',
    family: 'processing',
    label: 'Étage de test',
    ports: [ANALOG_IN, ANALOG_OUT],
    params: [],
    behavior: 'test-stage',
    paths: [{ from: 'in', to: 'out', coupling: 'active', stages: [] }],
    generators: [],
    phantomSupplies: [],
    assumptions: [],
    ...overrides,
  };
}

// Micro d'exemple : une sensibilité, une impédance, un niveau acoustique maximal.
function testMic(assumptions: JsonObject[], references?: JsonObject[]): JsonObject {
  return {
    id: 'test-mic',
    family: 'microphone',
    label: 'Micro de test',
    ports: [
      {
        id: 'out',
        label: 'Sortie',
        connector: 'xlr3',
        gender: 'male',
        direction: 'out',
        signal: 'mic',
        balanced: true,
        impedanceOhm: 200,
        sensitivity: { value: 2, unit: 'mV/Pa' },
      },
    ],
    params: [],
    behavior: 'microphone',
    paths: [],
    generators: [{ kind: 'capsule', port: 'out', maxSplDb: 130 }],
    phantomSupplies: [],
    assumptions,
    ...(references === undefined ? {} : { references }),
  };
}

// ---------------------------------------------------------------------------------------------
// Point 33 : rattachement à une valeur de référence
// ---------------------------------------------------------------------------------------------

// Contrat, partie 8, point 33 : « un rattachement (references) désigne une valeur feuille, jamais
// un groupe [...]. Le schéma vérifie que la valeur et son unité égalent une grandeur de la valeur
// de référence citée. »
//
// Grandeurs utilisées, lues dans le PRD (conventions de l'en-tête et section 6) et reprises par
// data/reference-values.json :
//   line-levels        : ligne professionnelle +4 dBu ; ligne grand public -10 dBV ;
//   alignment-level    : -18 dBFS correspond à 0 dBu ;
//   reference-pressure : 94 dB SPL pour 1 Pa ;
//   phantom-power      : 48 V, tolérance 4 V.
//
// Lot L2 (contrat du lot L2, partie 8, point 15) : ce point est modifié. Le rattachement nomme la
// grandeur (« quantity », la clé de la grandeur : « professional », « consumer », « analog »,
// « splAtOnePascal », « nominal ») ; chaque grandeur dit quelles fins de chemin elle admet
// (« fields ») ; une grandeur sans « fields » n'admet aucun rattachement chiffré. Seules
// « line-levels.professional » (« nominalLevel ») et « line-levels.consumer » (« nominalLevel »,
// « mean.medium ») en portent. Trois cas acceptés au lot L1 sont donc refusés désormais : un
// niveau maximal de +4 dBu, un niveau nominal de 0 dBu rattaché au niveau d'alignement, un niveau
// moyen de +4 dBu ou de 94 dB SPL dans un profil. Chacun est signalé à son test.
describe('point 33 : un rattachement cite une grandeur égale, valeur et unité', () => {
  it('les valeurs de référence citées par ces tests portent les grandeurs du PRD', () => {
    const quantities = (id: string): string[] => {
      const found = referenceValues.find((value) => value.id === id);
      if (found === undefined) {
        throw new Error(`valeur de référence absente : ${id}`);
      }
      const raw = clone(found) as unknown as JsonObject;
      return listOf(raw.quantities).map(
        (quantity) => `${String(quantity.value)} ${String(quantity.unit)}`,
      );
    };
    expect(quantities('line-levels')).toEqual(expect.arrayContaining(['4 dBu', '-10 dBV']));
    expect(quantities('alignment-level')).toEqual(expect.arrayContaining(['-18 dBFS', '0 dBu']));
    expect(quantities('reference-pressure')).toEqual(expect.arrayContaining(['94 dB SPL']));
    expect(quantities('phantom-power')).toEqual(expect.arrayContaining(['48 V']));
  });

  // Étage de test dont la sortie déclare un niveau, rattaché à une grandeur d'une valeur de
  // référence.
  const levelRig = (
    field: 'nominalLevel' | 'maxLevel',
    level: JsonObject,
    referenceValue: string,
    quantity: string,
  ): JsonObject =>
    rig({
      ports: [ANALOG_IN, { ...ANALOG_OUT, [field]: level }],
      references: [reference(`ports.out.${field}`, referenceValue, quantity)],
    });

  describe('niveau d’un port', () => {
    it.each([
      ['+4 dBu, ligne professionnelle', { value: 4, unit: 'dBu' }, 'line-levels', 'professional'],
      ['-10 dBV, ligne grand public', { value: -10, unit: 'dBV' }, 'line-levels', 'consumer'],
    ])('un niveau nominal de %s est accepté', (_what, level, referenceValue, quantity) => {
      expect(
        accepts(equipmentSchema, levelRig('nominalLevel', level, referenceValue, quantity)),
      ).toBe(true);
    });

    // Lot L2 (partie 8, point 15) : ce cas était accepté au lot L1. La grandeur « analog » du
    // niveau d'alignement ne porte pas de « fields » : elle n'admet plus aucun rattachement
    // chiffré, même de valeur et d'unité égales (0 dBu).
    it('un niveau nominal de 0 dBu ne se rattache plus au niveau d’alignement analogique', () => {
      expect(
        accepts(
          equipmentSchema,
          levelRig('nominalLevel', { value: 0, unit: 'dBu' }, 'alignment-level', 'analog'),
        ),
      ).toBe(false);
    });

    // Lot L2 (partie 8, point 15) : « un niveau maximal de +4 dBu ne se rattache plus à
    // line-levels ». Ce test attendait l'acceptation ; il vérifie désormais le refus.
    it('un niveau maximal ne se rattache plus à « line-levels », même à +4 dBu', () => {
      // Témoin : le niveau nominal de +4 dBu, lui, se rattache.
      expect(
        accepts(
          equipmentSchema,
          levelRig('nominalLevel', { value: 4, unit: 'dBu' }, 'line-levels', 'professional'),
        ),
      ).toBe(true);
      expect(
        accepts(
          equipmentSchema,
          levelRig('maxLevel', { value: 4, unit: 'dBu' }, 'line-levels', 'professional'),
        ),
      ).toBe(false);
      expect(
        accepts(
          equipmentSchema,
          levelRig('maxLevel', { value: 22, unit: 'dBu' }, 'line-levels', 'professional'),
        ),
      ).toBe(false);
    });

    it.each([
      ['17 dBu rattaché à +4 dBu', { value: 17, unit: 'dBu' }, 'line-levels', 'professional'],
      ['4,5 dBu rattaché à +4 dBu', { value: 4.5, unit: 'dBu' }, 'line-levels', 'professional'],
      ['-4 dBu rattaché à +4 dBu', { value: -4, unit: 'dBu' }, 'line-levels', 'professional'],
      [
        '+4 dBV : la valeur est juste, pas l’unité',
        { value: 4, unit: 'dBV' },
        'line-levels',
        'professional',
      ],
      [
        '-10 dBu : la valeur est juste, pas l’unité',
        { value: -10, unit: 'dBu' },
        'line-levels',
        'consumer',
      ],
      [
        '0 dBu rattaché aux niveaux ligne : grandeur d’une autre valeur de référence',
        { value: 0, unit: 'dBu' },
        'line-levels',
        'analog',
      ],
      [
        '+4 dBu rattaché au niveau d’alignement',
        { value: 4, unit: 'dBu' },
        'alignment-level',
        'analog',
      ],
      [
        '48 dBu rattaché au 48 V : un volt n’est pas un dBu',
        { value: 48, unit: 'dBu' },
        'phantom-power',
        'nominal',
      ],
    ])('un niveau nominal de %s est refusé', (_what, level, referenceValue, quantity) => {
      // Témoin : la même donnée, au niveau ligne du PRD, est acceptée.
      expect(
        accepts(
          equipmentSchema,
          levelRig('nominalLevel', { value: 4, unit: 'dBu' }, 'line-levels', 'professional'),
        ),
      ).toBe(true);
      expect(
        accepts(equipmentSchema, levelRig('nominalLevel', level, referenceValue, quantity)),
      ).toBe(false);
    });
  });

  describe('niveau moyen d’un profil de source', () => {
    // Profil de test : la plage moyenne est rattachée, le reste est couvert par des hypothèses.
    const profile = (
      kind: 'acoustic' | 'electric',
      unit: string,
      medium: number,
      referenceValue: string,
      quantity: string,
    ): JsonObject => ({
      id: 'test-source',
      label: 'Source de test',
      kind,
      unit,
      mean: { low: medium - 10, medium, high: medium + 10 },
      crestDb: 10,
      assumptions: assume('mean.low', 'mean.high', 'crestDb'),
      references: [reference('mean.medium', referenceValue, quantity)],
    });

    it('un niveau moyen de -10 dBV, ligne grand public, est accepté', () => {
      expect(
        accepts(sourceProfileSchema, profile('electric', 'dBV', -10, 'line-levels', 'consumer')),
      ).toBe(true);
    });

    // Lot L2 (partie 8, point 15) : ces deux cas étaient acceptés au lot L1. « professional »
    // n'admet que « nominalLevel », pas « mean.medium » ; « splAtOnePascal » ne porte pas de
    // « fields ». Valeur et unité restent égales à la grandeur : c'est le champ qui ne convient plus.
    it.each([
      ['+4 dBu, ligne professionnelle', 'electric', 'dBu', 4, 'line-levels', 'professional'],
      [
        '94 dB SPL, pression de référence',
        'acoustic',
        'dB SPL',
        94,
        'reference-pressure',
        'splAtOnePascal',
      ],
    ] as const)(
      'un niveau moyen de %s ne se rattache plus',
      (_what, kind, unit, medium, id, quantity) => {
        expect(accepts(sourceProfileSchema, profile(kind, unit, medium, id, quantity))).toBe(false);
      },
    );

    it.each([
      ['-3 dBV rattaché aux niveaux ligne', 'electric', 'dBV', -3, 'line-levels', 'consumer'],
      [
        '-10 dBu : la valeur est juste, pas l’unité',
        'electric',
        'dBu',
        -10,
        'line-levels',
        'consumer',
      ],
      [
        '+4 dBV : la valeur est juste, pas l’unité',
        'electric',
        'dBV',
        4,
        'line-levels',
        'professional',
      ],
      ['94 dB SPL rattaché aux niveaux ligne', 'acoustic', 'dB SPL', 94, 'line-levels', 'consumer'],
      [
        '60 dB SPL rattaché à la pression de référence',
        'acoustic',
        'dB SPL',
        60,
        'reference-pressure',
        'splAtOnePascal',
      ],
    ] as const)('un niveau moyen de %s est refusé', (_what, kind, unit, medium, id, quantity) => {
      // Témoin : la même forme de profil, à -10 dBV, est acceptée.
      expect(
        accepts(sourceProfileSchema, profile('electric', 'dBV', -10, 'line-levels', 'consumer')),
      ).toBe(true);
      expect(accepts(sourceProfileSchema, profile(kind, unit, medium, id, quantity))).toBe(false);
    });
  });

  describe('une valeur feuille, jamais un groupe', () => {
    // Sortie au niveau ligne du PRD, sans autre valeur chiffrée.
    const lineOut = (references: JsonObject[]): JsonObject =>
      rig({
        ports: [ANALOG_IN, { ...ANALOG_OUT, nominalLevel: { value: 4, unit: 'dBu' } }],
        references,
      });

    it.each(['ports', 'ports.out'])('dans un équipement, « %s » est refusé', (path) => {
      // Témoin : le chemin de la valeur feuille est accepté.
      expect(
        accepts(
          equipmentSchema,
          lineOut([reference('ports.out.nominalLevel', 'line-levels', 'professional')]),
        ),
      ).toBe(true);
      expect(
        accepts(equipmentSchema, lineOut([reference(path, 'line-levels', 'professional')])),
      ).toBe(false);
    });

    it('un groupe est refusé même quand la valeur feuille est déjà rattachée', () => {
      expect(
        accepts(
          equipmentSchema,
          lineOut([
            reference('ports.out.nominalLevel', 'line-levels', 'professional'),
            reference('ports.in', 'line-levels', 'professional'),
          ]),
        ),
      ).toBe(false);
    });

    it.each(['ports', 'generators'])(
      'dans un micro, un rattachement sur « %s » ne remplace pas une hypothèse',
      (path) => {
        const fine = ['ports.out.sensitivity', 'ports.out.impedanceOhm', 'generators.0.maxSplDb'];
        // Témoin : le micro de test, couvert valeur par valeur, est accepté.
        expect(accepts(equipmentSchema, testMic(assume(...fine)))).toBe(true);
        const kept = fine.filter((entry) => !entry.startsWith(`${path}.`));
        expect(
          accepts(
            equipmentSchema,
            testMic(assume(...kept), [reference(path, 'reference-pressure', 'splAtOnePascal')]),
          ),
        ).toBe(false);
      },
    );
  });

  describe('champ sans nombre : alimentation fantôme', () => {
    // « Un rattachement vers une valeur de référence sans grandeur chiffrée (phantom-power) reste
    // admis pour un champ qui ne porte pas de nombre (phantomSupplies.<rang>). » Lot L2 (partie 8,
    // point 15) : ce rattachement ne porte pas « quantity ».
    it('« phantomSupplies.0 » se rattache à « phantom-power »', () => {
      const supply = rig({
        params: [{ id: 'phantom', label: '48 V', kind: 'boolean', default: false }],
        phantomSupplies: [{ ports: ['in'], when: { param: 'phantom' } }],
        references: [reference('phantomSupplies.0', 'phantom-power')],
      });
      expect(accepts(equipmentSchema, supply)).toBe(true);
    });
  });

  // Contrat, partie 8, point 51 : « pour un champ sans unité écrite, l'unité est celle que porte
  // son nom [...] ; un ratio ne se rattache pas. » Un rapport de transformateur n'a pas d'unité :
  // il reste une hypothèse, même quand son nombre est celui d'une grandeur de référence
  // (4 comme +4 dBu, 48 comme 48 V, 1 comme 1 V eff.).
  describe('rapport d’un transformateur', () => {
    const transformer = (ratio: number, sourcing: JsonObject): JsonObject =>
      rig({
        paths: [
          { from: 'in', to: 'out', coupling: 'passive', stages: [{ kind: 'transformer', ratio }] },
        ],
        ...sourcing,
      });
    const RATIO_PATH = 'paths.0.stages.0.ratio';

    // Lot L2 (partie 8, point 15) : chaque rattachement nomme une grandeur de la valeur de référence
    // (4 : « professional » ; 48 : « nominal » ; 1 : « zeroDbv »). Le refus reste celui du rapport.
    it.each([
      [4, 'line-levels', 'professional'],
      [10, 'line-levels', 'professional'],
      [48, 'phantom-power', 'nominal'],
      [1, 'electrical-levels', 'zeroDbv'],
    ])('un rapport de %d rattaché à « %s » est refusé', (ratio, referenceValue, quantity) => {
      expect(referenceValues.map((value) => value.id)).toContain(referenceValue);
      // Témoin : la même donnée, avec une hypothèse sur ce chemin, est acceptée.
      expect(
        accepts(equipmentSchema, transformer(ratio, { assumptions: assume(RATIO_PATH) })),
      ).toBe(true);
      expect(
        accepts(
          equipmentSchema,
          transformer(ratio, { references: [reference(RATIO_PATH, referenceValue, quantity)] }),
        ),
      ).toBe(false);
    });

    it('le rattachement est refusé même quand une hypothèse couvre déjà le rapport', () => {
      expect(
        accepts(
          equipmentSchema,
          transformer(4, {
            assumptions: assume(RATIO_PATH),
            references: [reference(RATIO_PATH, 'line-levels', 'professional')],
          }),
        ),
      ).toBe(false);
    });
  });

  // Contournements relevés par le relecteur sur les données réelles (réserve bloquante, D-036).
  describe('contournements relevés à la relecture, sur le catalogue réel', () => {
    it('témoins : les données réelles utilisées ci-dessous sont acceptées telles quelles', () => {
      expect(accepts(equipmentSchema, realEquipment('input-mic'))).toBe(true);
      expect(accepts(equipmentSchema, realEquipment('mic-dynamic-instrument'))).toBe(true);
      expect(accepts(sourceProfileSchema, realProfile('line-player'))).toBe(true);
    });

    it('entrée micro : un niveau nominal de 17 dBu rattaché aux niveaux ligne est refusé', () => {
      const item = realEquipment('input-mic');
      // La donnée réelle rattache bien le niveau nominal de la sortie à « line-levels », grandeur
      // « professional » (lot L2, partie 8, point 15 : « les rattachements du lot L1 reçoivent leur
      // quantity »).
      expect(listOf(item.references)).toContainEqual(
        reference('ports.out.nominalLevel', 'line-levels', 'professional'),
      );
      expect(accepts(equipmentSchema, item)).toBe(true);
      const forged = withPort(item, 'out', { nominalLevel: { value: 17, unit: 'dBu' } });
      expect(accepts(equipmentSchema, forged)).toBe(false);
    });

    it('entrée micro : +4 dBV rattaché aux niveaux ligne est refusé (unité)', () => {
      const item = realEquipment('input-mic');
      expect(accepts(equipmentSchema, item)).toBe(true);
      const forged = withPort(item, 'out', { nominalLevel: { value: 4, unit: 'dBV' } });
      expect(accepts(equipmentSchema, forged)).toBe(false);
    });

    it('lecteur : un niveau moyen de -3 dBV rattaché aux niveaux ligne est refusé', () => {
      const item = realProfile('line-player');
      // Lot L2 (partie 8, point 15) : le rattachement nomme la grandeur « consumer ».
      expect(listOf(item.references)).toContainEqual(
        reference('mean.medium', 'line-levels', 'consumer'),
      );
      expect(accepts(sourceProfileSchema, item)).toBe(true);
      const mean = item.mean as JsonObject;
      const forged = { ...item, mean: { ...mean, medium: -3 } };
      expect(accepts(sourceProfileSchema, forged)).toBe(false);
    });

    it('lecteur : -10 dBu rattaché aux niveaux ligne est refusé (unité)', () => {
      const item = realProfile('line-player');
      expect(accepts(sourceProfileSchema, item)).toBe(true);
      expect(accepts(sourceProfileSchema, { ...item, unit: 'dBu' })).toBe(false);
    });

    it('micro : sans hypothèse, deux rattachements sur « ports » et « generators » sont refusés', () => {
      const item = realEquipment('mic-dynamic-instrument');
      expect(accepts(equipmentSchema, item)).toBe(true);
      const forged = {
        ...item,
        assumptions: [],
        references: [
          reference('ports', 'reference-pressure', 'splAtOnePascal'),
          reference('generators', 'reference-pressure', 'splAtOnePascal'),
        ],
      };
      expect(accepts(equipmentSchema, forged)).toBe(false);
    });
  });
});

// ---------------------------------------------------------------------------------------------
// Point 34 : portée d'une hypothèse
// ---------------------------------------------------------------------------------------------

// Contrat, partie 8, point 34 : « dans un équipement, un chemin d'hypothèse descend au moins
// jusqu'à un port (ports.<id>), un étage (paths.<rang>.stages.<rang>) ou un générateur
// (generators.<rang>). Les chemins ports, paths, paths.<rang>, paths.<rang>.stages et generators
// seuls sont refusés. Dans un profil, mean reste admis pour les trois plages. »
describe('point 34 : une hypothèse descend au moins jusqu’au port, à l’étage ou au générateur', () => {
  // Étage de test à gain fixe : la seule valeur soumise est le « db » de l'étage.
  const fixedGain = (assumptions: JsonObject[]): JsonObject =>
    rig({
      paths: [{ from: 'in', to: 'out', coupling: 'active', stages: [{ kind: 'gain', db: 20 }] }],
      assumptions,
    });

  it('les chemins admis les plus larges sont acceptés : port, étage, générateur', () => {
    expect(accepts(equipmentSchema, testMic(assume('ports.out', 'generators.0')))).toBe(true);
    expect(accepts(equipmentSchema, fixedGain(assume('paths.0.stages.0')))).toBe(true);
  });

  it('« ports » seul ne couvre plus les valeurs des ports', () => {
    expect(accepts(equipmentSchema, testMic(assume('ports.out', 'generators.0')))).toBe(true);
    expect(accepts(equipmentSchema, testMic(assume('ports', 'generators.0')))).toBe(false);
  });

  it('« generators » seul ne couvre plus le niveau acoustique maximal', () => {
    expect(accepts(equipmentSchema, testMic(assume('ports.out', 'generators.0')))).toBe(true);
    expect(accepts(equipmentSchema, testMic(assume('ports.out', 'generators')))).toBe(false);
  });

  it.each(['paths', 'paths.0', 'paths.0.stages'])(
    '« %s » seul ne couvre plus la valeur d’un étage',
    (path) => {
      expect(accepts(equipmentSchema, fixedGain(assume('paths.0.stages.0')))).toBe(true);
      expect(accepts(equipmentSchema, fixedGain(assume(path)))).toBe(false);
    },
  );

  // Lecture retenue par le testeur : « sont refusés » porte sur le chemin lui-même. Un chemin de
  // groupe fait refuser la donnée même quand chaque valeur est déjà couverte par un chemin admis.
  // Signalé au chef de projet : le contrat ne donne pas d'exemple de ce cas.
  describe('un chemin de groupe est refusé même quand tout est déjà couvert', () => {
    it.each(['ports', 'generators'])('dans un micro : « %s »', (path) => {
      const fine = ['ports.out.sensitivity', 'ports.out.impedanceOhm', 'generators.0.maxSplDb'];
      expect(accepts(equipmentSchema, testMic(assume(...fine)))).toBe(true);
      expect(accepts(equipmentSchema, testMic(assume(...fine, path)))).toBe(false);
    });

    it.each(['paths', 'paths.0', 'paths.0.stages'])('dans un étage : « %s »', (path) => {
      expect(accepts(equipmentSchema, fixedGain(assume('paths.0.stages.0.db')))).toBe(true);
      expect(accepts(equipmentSchema, fixedGain(assume('paths.0.stages.0.db', path)))).toBe(false);
    });
  });

  it('dans un profil, « mean » reste admis pour les trois plages', () => {
    const profile = {
      id: 'test-voice',
      label: 'Voix de test',
      kind: 'acoustic',
      unit: 'dB SPL',
      mean: { low: 60, medium: 70, high: 80 },
      crestDb: 12,
      assumptions: assume('mean', 'crestDb'),
    };
    expect(accepts(sourceProfileSchema, profile)).toBe(true);
  });

  // Contournement relevé par le relecteur sur une donnée réelle (D-036).
  it('micro du catalogue : deux hypothèses sur « ports » et « generators » sont refusées', () => {
    const item = realEquipment('mic-dynamic-instrument');
    expect(accepts(equipmentSchema, item)).toBe(true);
    expect(accepts(equipmentSchema, { ...item, assumptions: assume('ports', 'generators') })).toBe(
      false,
    );
  });

  it('dans le catalogue, aucun chemin d’hypothèse d’un équipement n’est un chemin de groupe', () => {
    const group = /^(?:ports|generators|paths(?:\.\d+)?(?:\.stages)?)$/;
    for (const item of equipment) {
      const raw = clone(item) as unknown as JsonObject;
      for (const entry of listOf(raw.assumptions)) {
        expect(group.test(String(entry.path)), `${item.id} : « ${String(entry.path)} »`).toBe(
          false,
        );
      }
    }
  });

  // Un rapport de transformateur ne se rattache pas (point 51) : « ratio » n'est pas une feuille
  // admise ici.
  it('dans le catalogue, tout rattachement désigne une valeur feuille ou une alimentation fantôme', () => {
    const leaf =
      /^(?:ports\.[a-z0-9-]+\.(?:nominalLevel|maxLevel|impedanceOhm|sensitivity|powerW)|paths\.\d+\.stages\.\d+\.db|generators\.\d+\.maxSplDb|phantomSupplies\.\d+)$/;
    expect(leaf.test('paths.0.stages.0.db')).toBe(true);
    expect(leaf.test('paths.0.stages.0.ratio')).toBe(false);
    for (const item of equipment) {
      const raw = clone(item) as unknown as JsonObject;
      for (const entry of listOf(raw.references)) {
        expect(leaf.test(String(entry.path)), `${item.id} : « ${String(entry.path)} »`).toBe(true);
      }
    }
    const profileLeaf = /^(?:mean\.(?:low|medium|high)|crestDb)$/;
    for (const profile of sourceProfiles) {
      const raw = clone(profile) as unknown as JsonObject;
      for (const entry of listOf(raw.references)) {
        expect(
          profileLeaf.test(String(entry.path)),
          `${profile.id} : « ${String(entry.path)} »`,
        ).toBe(true);
      }
    }
  });
});

// ---------------------------------------------------------------------------------------------
// Point 35 : chemins internes
// ---------------------------------------------------------------------------------------------

// Contrat, partie 8, point 35 : « un chemin actif entre un port analogique et un port numérique
// porte exactement un étage adc ; l'inverse, exactement un étage dac ; un chemin entre deux ports
// du même domaine n'en porte aucun. Un chemin passif ne porte ni adc ni dac. Le port d'entrée d'un
// chemin passif ne déclare pas d'impédance (elle est celle de la charge, ramenée par le chemin). »
//
// Lot L2 (contrat du lot L2, partie 8, point 1) : la dernière phrase est modifiée. « Le port
// d'entrée d'un chemin passif peut déclarer une impédance : elle se met en parallèle avec la charge
// ramenée par le chemin. [...] Le schéma du contenu ne refuse plus ce cas. » Les trois tests qui
// attendaient ce refus sont inversés ou remplacés ci-dessous.
describe('point 35 : chemins internes et changement de domaine', () => {
  type Domain = 'analog' | 'digital';
  const ADC = { kind: 'adc' };
  const DAC = { kind: 'dac' };
  const POLARITY = { kind: 'polarity' };

  const converter = (
    from: Domain,
    to: Domain,
    coupling: 'active' | 'passive',
    stages: JsonObject[],
  ): JsonObject =>
    rig({
      ports: [
        from === 'analog' ? ANALOG_IN : DIGITAL_IN,
        to === 'analog' ? ANALOG_OUT : DIGITAL_OUT,
      ],
      paths: [{ from: 'in', to: 'out', coupling, stages }],
    });

  it.each([
    ['analogique vers numérique, un « adc »', 'analog', 'digital', [ADC]],
    [
      'analogique vers numérique, un « adc » après un autre étage',
      'analog',
      'digital',
      [POLARITY, ADC],
    ],
    ['numérique vers analogique, un « dac »', 'digital', 'analog', [DAC]],
    [
      'numérique vers analogique, un « dac » avant un autre étage',
      'digital',
      'analog',
      [DAC, POLARITY],
    ],
    ['analogique vers analogique, sans conversion', 'analog', 'analog', []],
    ['analogique vers analogique, avec un étage de polarité', 'analog', 'analog', [POLARITY]],
    ['numérique vers numérique, sans conversion', 'digital', 'digital', []],
  ] as const)('un chemin actif est accepté : %s', (_what, from, to, stages) => {
    expect(accepts(equipmentSchema, converter(from, to, 'active', [...stages]))).toBe(true);
  });

  it.each([
    ['analogique vers numérique, sans « adc »', 'analog', 'digital', []],
    ['analogique vers numérique, deux « adc »', 'analog', 'digital', [ADC, ADC]],
    ['analogique vers numérique, un « dac » à la place du « adc »', 'analog', 'digital', [DAC]],
    ['numérique vers analogique, sans « dac »', 'digital', 'analog', []],
    ['numérique vers analogique, deux « dac »', 'digital', 'analog', [DAC, DAC]],
    ['numérique vers analogique, un « adc » à la place du « dac »', 'digital', 'analog', [ADC]],
    ['analogique vers analogique, avec un « adc »', 'analog', 'analog', [ADC]],
    ['analogique vers analogique, avec un « dac »', 'analog', 'analog', [DAC]],
    ['analogique vers analogique, avec un « adc » puis un « dac »', 'analog', 'analog', [ADC, DAC]],
    ['numérique vers numérique, avec un « adc »', 'digital', 'digital', [ADC]],
    ['numérique vers numérique, avec un « dac »', 'digital', 'digital', [DAC]],
  ] as const)('un chemin actif est refusé : %s', (_what, from, to, stages) => {
    // Témoins : les deux conversions bien décrites sont acceptées.
    expect(accepts(equipmentSchema, converter('analog', 'digital', 'active', [ADC]))).toBe(true);
    expect(accepts(equipmentSchema, converter('digital', 'analog', 'active', [DAC]))).toBe(true);
    expect(accepts(equipmentSchema, converter(from, to, 'active', [...stages]))).toBe(false);
  });

  it.each([
    ['un « adc »', 'analog', 'analog', [ADC]],
    ['un « dac »', 'analog', 'analog', [DAC]],
    ['un « adc », même vers un port numérique', 'analog', 'digital', [ADC]],
    ['un « dac », même depuis un port numérique', 'digital', 'analog', [DAC]],
  ] as const)('un chemin passif ne porte pas %s', (_what, from, to, stages) => {
    // Témoin : le chemin passif sans étage, entre deux ports analogiques, est accepté.
    expect(accepts(equipmentSchema, converter('analog', 'analog', 'passive', []))).toBe(true);
    expect(accepts(equipmentSchema, converter(from, to, 'passive', [...stages]))).toBe(false);
  });

  describe('impédance du port d’entrée', () => {
    // Entrée de 10 kΩ, couverte par une hypothèse : seule la nature du chemin change.
    const loaded = (coupling: 'active' | 'passive'): JsonObject =>
      rig({
        ports: [{ ...ANALOG_IN, impedanceOhm: 10000 }, ANALOG_OUT],
        paths: [{ from: 'in', to: 'out', coupling, stages: [] }],
        assumptions: assume('ports.in.impedanceOhm'),
      });

    it('le port d’entrée d’un chemin actif peut déclarer une impédance', () => {
      expect(accepts(equipmentSchema, loaded('active'))).toBe(true);
    });

    // Lot L2 (partie 8, point 1) : ce test attendait le refus ; il vérifie désormais l'acceptation.
    it('le port d’entrée d’un chemin passif peut lui aussi déclarer une impédance', () => {
      expect(accepts(equipmentSchema, converter('analog', 'analog', 'passive', []))).toBe(true);
      expect(accepts(equipmentSchema, loaded('passive'))).toBe(true);
    });

    // La valeur déclarée reste une valeur chiffrée, soumise à la règle de provenance (D-012).
    it('cette impédance reste soumise à la règle de provenance : sans hypothèse, elle est refusée', () => {
      expect(accepts(equipmentSchema, loaded('passive'))).toBe(true);
      expect(accepts(equipmentSchema, { ...loaded('passive'), assumptions: [] })).toBe(false);
    });

    // Lot L2 (partie 8, point 1) : ce test attendait le refus d'une impédance d'entrée écrite sur
    // la boîte de direct passive. Le schéma ne refuse plus ce cas ; la donnée réelle, elle, ne
    // change pas : l'entrée de la boîte de direct ne déclare rien, son impédance reste celle de la
    // charge ramenée par le transformateur (10² × 2 kΩ = 200 kΩ sur une entrée micro).
    it('boîte de direct passive du catalogue : son entrée ne déclare toujours pas d’impédance', () => {
      const item = realEquipment('di-passive');
      expect(accepts(equipmentSchema, item)).toBe(true);
      expect(portOfItem(item, 'in').impedanceOhm).toBeUndefined();
      const declared = {
        ...withPort(item, 'in', { impedanceOhm: 200000 }),
        assumptions: [...listOf(item.assumptions), ...assume('ports.in.impedanceOhm')],
      };
      expect(accepts(equipmentSchema, declared)).toBe(true);
    });

    // Lot L2 (partie 8, point 1, et partie 7.1) : ce test attendait qu'aucun port d'entrée d'un
    // chemin passif ne déclare d'impédance. L'enceinte active en déclare une (10 kΩ, avec un renvoi
    // en parallèle) ; c'est le seul cas du catalogue.
    it('dans le catalogue, seule l’enceinte active déclare une impédance à l’entrée d’un chemin passif', () => {
      const declared: string[] = [];
      for (const item of equipment) {
        for (const path of item.paths) {
          if (path.coupling !== 'passive') {
            continue;
          }
          const port = item.ports.find((candidate) => candidate.id === path.from);
          if (port?.impedanceOhm !== undefined) {
            declared.push(`${item.id}.${path.from} : ${port.impedanceOhm}`);
          }
        }
      }
      expect(declared).toEqual(['speaker-active.in : 10000']);
    });
  });
});

// ---------------------------------------------------------------------------------------------
// Point 36 : « accepts » dans le schéma
// ---------------------------------------------------------------------------------------------

// Contrat, partie 8, point 36 : « accepts : réservé aux ports qui ne sont pas des sorties ; liste
// non vide, sans doublon, de natures analogiques (mic, line, instrument, speaker) ; elle contient
// la nature du port. »
describe('point 36 : natures admises par un port (« accepts »)', () => {
  // Étage de test dont l'entrée, de nature ligne, déclare une liste « accepts ».
  const withInputAccepts = (list: unknown, inputChanges: JsonObject = {}): JsonObject =>
    rig({ ports: [{ ...ANALOG_IN, accepts: list, ...inputChanges }, ANALOG_OUT] });
  const witness = (): boolean => accepts(equipmentSchema, withInputAccepts(['line', 'instrument']));

  it('une entrée ligne qui admet aussi le niveau instrument est acceptée', () => {
    expect(witness()).toBe(true);
  });

  it.each([
    ['sa seule nature', ['line']],
    ['sa nature citée en second', ['instrument', 'line']],
    ['les quatre natures analogiques', ['mic', 'line', 'instrument', 'speaker']],
  ])('une entrée ligne est acceptée avec %s', (_what, list) => {
    expect(accepts(equipmentSchema, withInputAccepts(list))).toBe(true);
  });

  it('portSchema accepte lui aussi le champ sur une entrée', () => {
    expect(accepts(portSchema, { ...ANALOG_IN, accepts: ['line', 'instrument'] })).toBe(true);
  });

  it('un port bidirectionnel n’est pas une sortie : « accepts » y est admis', () => {
    const insert = {
      id: 'insert',
      label: 'Insertion',
      connector: 'jack635-trs',
      direction: 'bidir',
      signal: 'line',
      accepts: ['line', 'instrument'],
    };
    expect(accepts(equipmentSchema, rig({ ports: [ANALOG_IN, ANALOG_OUT, insert] }))).toBe(true);
  });

  it('« accepts » est refusé sur une sortie', () => {
    expect(witness()).toBe(true);
    const onOutput = rig({
      ports: [ANALOG_IN, { ...ANALOG_OUT, accepts: ['line', 'instrument'] }],
    });
    expect(accepts(equipmentSchema, onOutput)).toBe(false);
  });

  it.each([
    ['une liste vide', []],
    ['un doublon', ['line', 'instrument', 'line']],
    ['une liste qui ne contient pas la nature du port', ['instrument']],
    [
      'une liste qui ne contient pas la nature du port (deux autres natures)',
      ['mic', 'instrument'],
    ],
    ['la nature « digital »', ['line', 'digital']],
    ['la nature « network »', ['line', 'network']],
    ['la nature « phantom »', ['line', 'phantom']],
    ['la nature « clock »', ['line', 'clock']],
    ['une nature inconnue', ['line', 'aux']],
    ['un texte à la place de la liste', 'line'],
  ])('une entrée ligne est refusée avec %s', (_what, list) => {
    expect(witness()).toBe(true);
    expect(accepts(equipmentSchema, withInputAccepts(list))).toBe(false);
  });

  it('une entrée numérique ne déclare pas « accepts »', () => {
    expect(witness()).toBe(true);
    const digital = (extra: JsonObject): JsonObject =>
      rig({
        ports: [{ ...DIGITAL_IN, ...extra }, DIGITAL_OUT],
      });
    expect(accepts(equipmentSchema, digital({}))).toBe(true);
    expect(accepts(equipmentSchema, digital({ accepts: ['digital'] }))).toBe(false);
    expect(accepts(equipmentSchema, digital({ accepts: ['line'] }))).toBe(false);
  });
});

// ---------------------------------------------------------------------------------------------
// Point 37 : catalogue
// ---------------------------------------------------------------------------------------------

// Contrat, partie 8, point 37, et D-035 : « le clavier sort un signal de nature line
// (asymétrique) ; l'entrée de la boîte de direct active admet instrument et line [...]. Aucune
// valeur chiffrée ne change. »
describe('point 37 : natures du clavier et de la boîte de direct active', () => {
  it('la sortie du clavier est de nature ligne, asymétrique', () => {
    const out = portOfItem(realEquipment('keyboard'), 'out');
    expect(out.signal).toBe('line');
    expect(out.balanced).toBe(false);
    expect(out.direction).toBe('out');
  });

  it('l’entrée de la boîte de direct active admet « instrument » et « line »', () => {
    const input = portOfItem(realEquipment('di-active'), 'in');
    expect(input.signal).toBe('instrument');
    expect(input.direction).toBe('in');
    expect(Array.isArray(input.accepts), 'liste « accepts » attendue').toBe(true);
    const list = Array.isArray(input.accepts) ? (input.accepts as unknown[]).map(String) : [];
    expect([...list].sort()).toEqual(['instrument', 'line']);
  });

  it('les autres sources du catalogue gardent leur nature', () => {
    const signalOf = (id: string): unknown => portOfItem(realEquipment(id), 'out').signal;
    expect(signalOf('electric-guitar-passive')).toBe('instrument');
    expect(signalOf('electric-bass-passive')).toBe('instrument');
    expect(signalOf('electric-bass-active')).toBe('instrument');
    expect(signalOf('line-player')).toBe('line');
    expect(signalOf('smartphone')).toBe('line');
  });
});

// De bout en bout : le catalogue réel, calculé par le moteur.
//
// Le moteur ne refait pas le contrôle mécanique (contrat, partie 2.8) : « une installation chargée
// telle quelle est calculée ». Deux des installations ci-dessous relient donc directement un jack
// ou un RCA à une embase XLR ou jack, ce que les câbles du catalogue ne permettent pas (il n'existe
// pas de câble jack vers XLR ni RCA vers jack au lot L1). Le calcul électrique ne dépend que des
// ports reliés et de la symétrie du câble.
describe('point 37 : de bout en bout, catalogue réel et moteur', () => {
  const TOLERANCE_DB = 0.001;

  const device = (
    id: string,
    def: string,
    params: DeviceInstance['params'] = {},
  ): DeviceInstance => ({
    id,
    def,
    params,
  });

  // « from » reçoit l'extrémité 0 de la description du câble, « to » l'extrémité 1.
  const cable = (id: string, def: string, from: string, to: string): CableInstance => {
    const [fromDevice = '', fromPort = ''] = from.split('.');
    const [toDevice = '', toPort = ''] = to.split('.');
    return {
      id,
      def,
      lengthM: 3,
      ends: [
        { device: fromDevice, port: fromPort },
        { device: toDevice, port: toPort },
      ],
    };
  };

  const installationOf = (devices: DeviceInstance[], cables: CableInstance[]): Installation => ({
    devices,
    cables,
    acousticSources: [],
    placements: [],
  });

  const portOf = (state: InstallationState, ref: string): PortState => {
    const found = state.ports.find((port) => `${port.device}.${port.port}` === ref);
    if (found === undefined) {
      throw new Error(`port absent de l'état : ${ref}`);
    }
    return found;
  };

  const expectPeak = (state: InstallationState, ref: string, expected: number): void => {
    const peak = portOf(state, ref).peak;
    expect(peak, `${ref} : un signal est attendu`).not.toBeNull();
    expect(
      Math.abs((peak ?? Number.NaN) - expected),
      `${ref} : ${String(peak)} dBu, ${String(expected)} dBu attendus`,
    ).toBeLessThanOrEqual(TOLERANCE_DB);
  };

  const codesOf = (state: InstallationState): string[] => state.faults.map((fault) => fault.code);

  // Source, boîte de direct active, entrée micro qui fournit le 48 V. Le câble XLR présente son
  // extrémité femelle (rang 0) à la sortie mâle de la boîte et son extrémité mâle à l'entrée.
  const throughActiveDi = (
    sourceDef: string,
    sourceCable: string,
    diParams: DeviceInstance['params'] = {},
  ): Installation =>
    installationOf(
      [
        device('src', sourceDef),
        device('di', 'di-active', diParams),
        device('pre', 'input-mic', { phantom: true }),
      ],
      [cable('c1', sourceCable, 'src.out', 'di.in'), cable('c2', 'xlr3-mf', 'di.out', 'pre.in')],
    );

  // Clavier à l'effort moyen : niveau moyen -10 dBu, facteur de crête 10 dB, soit une crête de
  // 0 dBu à vide ; sortie de 100 Ω (L1-hypotheses.md, partie 2).
  //   entrée de la boîte (1 MΩ) : 20 log(1 000 000 / 1 000 100) = -0,0009 dB, soit -0,0009 dBu ;
  //   boîte à gain unité, sortie de 150 Ω sur l'entrée micro de 2 kΩ :
  //     20 log(2000 / 2150) = 20 × log10(0,930233) = -0,6282 dB ;
  //   entrée micro : -0,0009 - 0,6282 = -0,6290 dBu (le document annonce -0,6 dBu, partie 5).
  it('clavier, boîte de direct active alimentée en 48 V, entrée micro : aucun défaut', () => {
    const state = evaluate(catalog, throughActiveDi('keyboard', 'jack635-ts'));
    expect(codesOf(state)).toEqual([]);
    expect(portOf(state, 'di.out').phantom).toBe(true);
    expectPeak(state, 'di.in', -0.0009);
    expectPeak(state, 'pre.in', -0.629);
  });

  // Même chaîne, atténuateur de la boîte sur -20 dB : -0,6290 - 20 = -20,6290 dBu (le document
  // annonce -20,6 dBu, partie 5).
  it('clavier, boîte de direct active avec l’atténuateur de -20 dB : -20,63 dBu à l’entrée micro', () => {
    const state = evaluate(
      catalog,
      throughActiveDi('keyboard', 'jack635-ts', { attenuation: -20 }),
    );
    expect(codesOf(state)).toEqual([]);
    expectPeak(state, 'pre.in', -20.629);
  });

  // Lecteur à l'effort moyen : -10 dBV de niveau moyen, crête de 0 dBV, soit
  //   20 log(1 / 0,775) = 20 × log10(1,290323) = +2,2140 dBu à vide ; sortie de 1 kΩ.
  //   entrée de la boîte (1 MΩ) : 20 log(1 000 000 / 1 001 000) = -0,0087 dB, soit +2,2053 dBu ;
  //   entrée micro : 2,2053 - 0,6282 = +1,5771 dBu.
  // Le câble RCA relie ici un RCA à un jack : voir le commentaire du bloc.
  it('lecteur de niveau ligne sur la boîte de direct active : aucun défaut', () => {
    const state = evaluate(catalog, throughActiveDi('line-player', 'rca'));
    expect(codesOf(state)).toEqual([]);
    expectPeak(state, 'di.in', 2.2053);
    expectPeak(state, 'pre.in', 1.5771);
  });

  // Guitare passive à l'effort moyen : -20 dBu de niveau moyen, crête de -10 dBu à vide ; 10 kΩ.
  //   entrée de la boîte (1 MΩ) : 20 log(1 000 000 / 1 010 000) = -0,0864 dB, soit -10,0864 dBu ;
  //   entrée micro : -10,0864 - 0,6282 = -10,7146 dBu.
  it('guitare passive sur la boîte de direct active : toujours aucun défaut', () => {
    const state = evaluate(catalog, throughActiveDi('electric-guitar-passive', 'jack635-ts'));
    expect(codesOf(state)).toEqual([]);
    expectPeak(state, 'di.in', -10.0864);
    expectPeak(state, 'pre.in', -10.7146);
  });

  // Clavier (100 Ω, crête de 0 dBu à vide) sur l'entrée ligne de 10 kΩ :
  //   20 log(10 000 / 10 100) = -0,0864 dB, soit -0,0864 dBu.
  // La charge (10 kΩ) dépasse 5 × 100 Ω : pas de défaut d'impédance. Câble de 3 m : pas de défaut
  // de longueur. Le câble jack relie ici un jack à une embase XLR : voir le commentaire du bloc.
  describe('clavier sur l’entrée ligne', () => {
    const direct = installationOf(
      [device('src', 'keyboard'), device('line', 'input-line')],
      [cable('c1', 'jack635-ts', 'src.out', 'line.in')],
    );

    it('aucun défaut : le niveau ligne du clavier est admis par l’entrée ligne', () => {
      const state = evaluate(catalog, direct);
      expect(codesOf(state)).toEqual([]);
      expectPeak(state, 'line.in', -0.0864);
    });

    // D-035, « conséquence à montrer à Hervé » : la sortie du clavier est désormais jugée comme un
    // point de niveau ligne. À l'effort moyen, chargée, sa crête (-0,0864 dBu) correspond à moins
    // de -18 dBFS : elle était « trop faible », comme l'entrée ligne qui la reçoit.
    // Lot L2 (D-041, réponse 4 ; contrat du lot L2, partie 2.7) : « low » ne vaut que pour un signal
    // qui a traversé un chemin actif. La sortie d'une source et l'entrée qu'elle alimente ne sont
    // plus jamais « trop faibles » ; la sortie de l'entrée ligne, au gain nul, l'est. Avant le lot
    // L2, ce test attendait « low » sur src.out et sur line.in.
    it('à l’effort moyen, ni la sortie du clavier ni l’entrée qu’elle alimente ne sont « trop faibles »', () => {
      const state = evaluate(catalog, direct);
      expect(portOf(state, 'src.out').status).toBe('ok');
      expect(portOf(state, 'line.in').status).toBe('ok');
      expect(portOf(state, 'line.out').status).toBe('low');
    });
  });

  // Guitare passive (10 kΩ, crête de -10 dBu à vide) sur l'entrée ligne de 10 kΩ :
  //   20 log(10 000 / 20 000) = -6,0206 dB, soit -16,0206 dBu.
  // La nature « instrument » n'est pas admise par une entrée ligne : défaut « niveau inadapté ». La
  // charge (10 kΩ) est inférieure à 5 × 10 kΩ, sans être inférieure à 10 kΩ (rapport de 1).
  // Lot L2 (D-041, contrat du lot L2, partie 2.7) : ce rapport lève l'avertissement « source
  // chargée » et non plus le défaut d'impédance. Avant le lot L2, ce test attendait
  // ['level-mismatch', 'impedance'].
  it('guitare passive sur l’entrée ligne : « niveau inadapté » et avertissement « source chargée »', () => {
    const state = evaluate(
      catalog,
      installationOf(
        [device('src', 'electric-guitar-passive'), device('line', 'input-line')],
        [cable('c1', 'jack635-ts', 'src.out', 'line.in')],
      ),
    );
    expect(codesOf(state)).toEqual(['level-mismatch']);
    expect(portOf(state, 'line.in').faults).toContain('level-mismatch');
    expect(portOf(state, 'src.out').warnings).toContain('loaded-source');
    expect(portOf(state, 'line.in').warnings).toContain('loaded-source');
    expectPeak(state, 'line.in', -16.0206);
  });
});

// ---------------------------------------------------------------------------------------------
// Point 38 : notes d'hypothèse
// ---------------------------------------------------------------------------------------------

// Contrat, partie 8, point 38 : « les notes d'hypothèse sont destinées au Mémo. Elles ne citent ni
// Hervé, ni un numéro de décision, ni une confirmation attendue. »
describe('point 38 : les notes destinées au Mémo ne parlent pas du projet', () => {
  const FORBIDDEN: [string, RegExp][] = [
    ['le prénom « Hervé »', /herv[ée]/i],
    ['un numéro de décision', /\bD-0\d+/],
    ['une confirmation attendue', /confirmation|à confirmer/i],
  ];
  // « cables.json » : ses notes d'hypothèse (longueurs) sont reprises par le Mémo comme les autres
  // (contrat du lot L2, partie 8.5, point 28).
  const FILES = ['equipment.json', 'source-profiles.json', 'engine-settings.json', 'cables.json'];

  const notesOf = (file: string): string[] =>
    valuesUnderKey(readJson(file), 'note').filter(
      (note): note is string => typeof note === 'string',
    );

  it.each(FILES)('%s porte des notes', (file) => {
    expect(notesOf(file).length).toBeGreaterThan(0);
  });

  describe.each(FILES)('%s', (file) => {
    it.each(FORBIDDEN)('aucune note ne cite %s', (_what, pattern) => {
      const offending = notesOf(file)
        .filter((note) => pattern.test(note))
        .map((note) => (note.length > 90 ? `${note.slice(0, 90)}...` : note));
      expect(offending).toEqual([]);
    });
  });
});

// ---------------------------------------------------------------------------------------------
// Point 43 : régénération des cas de référence
// ---------------------------------------------------------------------------------------------

// Contrat, partie 8, point 43 : « un test lance
// packages/content/scripts/generate-reference-cases.mjs --check ». Le script compare le fichier
// data/reference-cases.json à ce qu'il écrirait, sans rien écrire ; il sort avec le code 0 quand le
// fichier est à jour.
describe('point 43 : les cas de référence du paquet sont à jour', () => {
  it('le script de génération, lancé avec --check, sort sans erreur', () => {
    const script = join(repoDir, 'packages/content/scripts/generate-reference-cases.mjs');
    const result = spawnSync(process.execPath, [script, '--check'], {
      cwd: repoDir,
      encoding: 'utf8',
    });
    expect(result.error, 'le script doit pouvoir être lancé').toBeUndefined();
    expect(result.status, `${result.stdout}\n${result.stderr}`).toBe(0);
  });
});
