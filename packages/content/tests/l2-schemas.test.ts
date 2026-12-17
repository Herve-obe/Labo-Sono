// Tests d'acceptation du lot L2 : schémas et exports du paquet de contenu (contrat du lot L2,
// partie 3, points 1, 6 et 7).
//
// Les exemples sont écrits à la main d'après les formes de la partie 2.2 du contrat. Les schémas
// contrôlent la forme seule : les invariants d'un document sont l'affaire de validateDocument, dans
// le moteur.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import * as content from '@labo-sono/content';
import {
  cableSchema,
  cables,
  catalog,
  equipment,
  equipmentSchema,
  parseProjectDocument,
  planSchema,
  plans,
  projectDocumentSchema,
  referenceValues,
} from '@labo-sono/content';
import type { CableDef, EquipmentDef, PlanDef, ProjectDocument } from '@labo-sono/engine';

const dataDir = fileURLToPath(new URL('../data', import.meta.url));

type JsonObject = Record<string, unknown>;

interface SchemaLike {
  safeParse: (data: unknown) => { success: boolean };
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

function readJson(file: string): unknown {
  return JSON.parse(readFileSync(join(dataDir, file), 'utf8')) as unknown;
}

function clone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

// ---------------------------------------------------------------------------------------------
// Exports
// ---------------------------------------------------------------------------------------------

describe('exports du lot L2', () => {
  it.each(['plans', 'planSchema', 'projectDocumentSchema', 'parseProjectDocument'])(
    'le paquet exporte « %s »',
    (name) => {
      expect((content as Record<string, unknown>)[name]).toBeDefined();
    },
  );

  it('le catalogue est complété de « plans »', () => {
    expect(Object.keys(catalog).sort()).toEqual([
      'cables',
      'equipment',
      'plans',
      'settings',
      'sourceProfiles',
    ]);
    expect(catalog.plans).toEqual(plans);
    expect(catalog.cables).toEqual(cables);
    expect(catalog.equipment).toEqual(equipment);
  });

  it('les données exportées sont gelées, comme au lot L1', () => {
    expect(Object.isFrozen(plans)).toBe(true);
    expect(Object.isFrozen(plans[0])).toBe(true);
    expect(Object.isFrozen(plans[0]?.zones)).toBe(true);
    expect(Object.isFrozen(cables[0]?.lengthsM)).toBe(true);
  });

  it('les exports ont les types du moteur', () => {
    // Contrôle de compilation (pnpm typecheck) : ces affectations n'existent que pour le typage.
    const typedPlans: readonly PlanDef[] = plans;
    const typedCables: readonly CableDef[] = cables;
    const typedEquipment: readonly EquipmentDef[] = equipment;
    expect(typedPlans.length + typedCables.length + typedEquipment.length).toBeGreaterThan(0);
  });
});

// ---------------------------------------------------------------------------------------------
// planSchema
// ---------------------------------------------------------------------------------------------

const PLAN: JsonObject = {
  id: 'test-hall',
  label: 'Salle de test',
  widthM: 20,
  depthM: 12,
  zones: [
    { id: 'stage', label: 'Scène', kind: 'stage', xM: 0, yM: 0, widthM: 20, depthM: 4 },
    { id: 'audience', label: 'Salle', kind: 'audience', xM: 0, yM: 4, widthM: 20, depthM: 6 },
    { id: 'control', label: 'Régie', kind: 'control', xM: 8, yM: 10, widthM: 4, depthM: 2 },
  ],
};

function planWith(changes: JsonObject, zoneChanges?: JsonObject): JsonObject {
  const plan = { ...clone(PLAN), ...changes };
  if (zoneChanges !== undefined) {
    plan.zones = listOf(plan.zones).map((zone, index) =>
      index === 0 ? { ...zone, ...zoneChanges } : zone,
    );
  }
  return plan;
}

function without(item: JsonObject, key: string): JsonObject {
  const { [key]: _removed, ...rest } = item;
  return rest;
}

describe('planSchema', () => {
  it('accepte un plan écrit d’après le contrat, et le plan sans zone', () => {
    expect(accepts(planSchema, PLAN)).toBe(true);
    expect(accepts(planSchema, planWith({ zones: [] }))).toBe(true);
  });

  it('valide chaque plan de data/plans.json', () => {
    const file = readJson('plans.json');
    expect(Array.isArray(file)).toBe(true);
    expect(listOf(file).length).toBeGreaterThan(0);
    for (const plan of listOf(file)) {
      expect(accepts(planSchema, plan), String(plan.id)).toBe(true);
    }
  });

  it.each(['id', 'label', 'widthM', 'depthM', 'zones'])('refuse un plan sans « %s »', (key) => {
    expect(accepts(planSchema, without(PLAN, key))).toBe(false);
  });

  it.each(['id', 'label', 'kind', 'xM', 'yM', 'widthM', 'depthM'])(
    'refuse une zone sans « %s »',
    (key) => {
      const plan = clone(PLAN);
      plan.zones = listOf(plan.zones).map((zone, index) =>
        index === 0 ? without(zone, key) : zone,
      );
      expect(accepts(planSchema, plan)).toBe(false);
    },
  );

  it('refuse un genre de zone hors de PLAN_ZONE_KINDS', () => {
    expect(accepts(planSchema, planWith({}, { kind: 'backstage' }))).toBe(false);
  });

  it.each<[string, JsonObject]>([
    ['largeur écrite en texte', { widthM: '20' }],
    ['largeur nulle', { widthM: 0 }],
    ['profondeur négative', { depthM: -12 }],
    ['libellé vide', { label: '' }],
    ['champ inconnu', { color: 'red' }],
  ])('refuse un plan mal formé : %s', (_what, changes) => {
    expect(accepts(planSchema, planWith(changes))).toBe(false);
  });

  it('refuse autre chose qu’un objet', () => {
    for (const value of [null, 'small-venue', 12, [PLAN]]) {
      expect(accepts(planSchema, value)).toBe(false);
    }
  });
});

// ---------------------------------------------------------------------------------------------
// projectDocumentSchema et parseProjectDocument
// ---------------------------------------------------------------------------------------------

const EMPTY_DOCUMENT: ProjectDocument = {
  format: 'labo-sono-installation',
  version: 1,
  plan: 'small-venue',
  seq: 0,
  installation: { devices: [], cables: [], acousticSources: [], placements: [] },
  layout: { devices: {}, sources: {} },
  probes: [],
};

// Document garni, écrit à la main : un micro, une entrée micro, une voix, un câble, une sonde.
const FILLED_DOCUMENT: ProjectDocument = {
  format: 'labo-sono-installation',
  version: 1,
  plan: 'small-venue',
  seq: 5,
  installation: {
    devices: [
      { id: 'd1', def: 'mic-dynamic-vocal', params: {} },
      { id: 'd2', def: 'input-mic', params: { gain: 29.6, phantom: false, mode: 'a' } },
    ],
    cables: [
      {
        id: 'c4',
        def: 'xlr3-mf',
        lengthM: 10,
        ends: [
          { device: 'd1', port: 'out' },
          { device: 'd2', port: 'in' },
        ],
      },
    ],
    acousticSources: [{ id: 's3', profile: 'sung-voice', effort: 'high' }],
    placements: [{ source: 's3', microphone: 'd1', distanceM: 0.05 }],
  },
  layout: {
    devices: { d1: { main: { xM: 8, yM: 2.5 } }, d2: { main: { xM: 7, yM: 10.5 } } },
    sources: { s3: { xM: 8, yM: 2 } },
  },
  probes: [{ id: 'p5', cable: 'c4' }],
};

type Damage = (document: JsonObject) => void;

const installationOf = (document: JsonObject): JsonObject =>
  isRecord(document.installation) ? document.installation : {};
const layoutOf = (document: JsonObject): JsonObject =>
  isRecord(document.layout) ? document.layout : {};
const firstCable = (document: JsonObject): JsonObject =>
  listOf(installationOf(document).cables)[0] ?? {};

const MALFORMED: [string, Damage][] = [
  ['format inconnu', (d) => void (d.format = 'autre')],
  ['version 2', (d) => void (d.version = 2)],
  ['version écrite en texte', (d) => void (d.version = '1')],
  ['sans plan', (d) => void delete d.plan],
  ['compteur écrit en texte', (d) => void (d.seq = '5')],
  ['compteur négatif', (d) => void (d.seq = -1)],
  ['compteur non entier', (d) => void (d.seq = 2.5)],
  ['sans installation', (d) => void delete d.installation],
  ['sans liste de câbles', (d) => void delete installationOf(d).cables],
  ['sans disposition', (d) => void delete d.layout],
  ['sans positions des sources', (d) => void delete layoutOf(d).sources],
  ['sondes qui ne sont pas une liste', (d) => void (d.probes = {})],
  ['sonde sans câble', (d) => void (d.probes = [{ id: 'p5' }])],
  ['position sans yM', (d) => void (layoutOf(d).sources = { s3: { xM: 8 } })],
  ['position écrite en texte', (d) => void (layoutOf(d).sources = { s3: { xM: '8', yM: 2 } })],
  [
    'câble à trois extrémités',
    (d) => {
      const cable = firstCable(d);
      const ends = Array.isArray(cable.ends) ? (cable.ends as unknown[]) : [];
      cable.ends = [...ends, ends[0]];
    },
  ],
  ['câble sans longueur', (d) => void delete firstCable(d).lengthM],
  [
    'niveau de jeu inconnu',
    (d) =>
      void (installationOf(d).acousticSources = [
        { id: 's3', profile: 'sung-voice', effort: 'extreme' },
      ]),
  ],
  [
    'visée sans distance',
    (d) => void (installationOf(d).placements = [{ source: 's3', microphone: 'd1' }]),
  ],
  ['appareil sans modèle', (d) => void (installationOf(d).devices = [{ id: 'd1', params: {} }])],
];

// Copie du document garni, en donnée libre, abîmée par « damage ».
function malformed(damage: Damage): unknown {
  const document = clone(FILLED_DOCUMENT) as unknown as JsonObject;
  damage(document);
  return document;
}

describe('projectDocumentSchema', () => {
  it('accepte un document vide et un document garni', () => {
    expect(accepts(projectDocumentSchema, EMPTY_DOCUMENT)).toBe(true);
    expect(accepts(projectDocumentSchema, FILLED_DOCUMENT)).toBe(true);
  });

  it('rend le document tel quel, sans rien ajouter ni retirer', () => {
    const result = projectDocumentSchema.safeParse(clone(FILLED_DOCUMENT));
    expect(result.success).toBe(true);
    expect(result.success ? result.data : null).toEqual(FILLED_DOCUMENT);
  });

  // Forme seule : un document bien formé qui cite un plan ou un modèle inconnu, ou dont un câble est
  // trop court, passe le schéma. C'est validateDocument qui le refusera.
  it('ne contrôle pas les invariants : plan inconnu, modèle inconnu, câble trop court', () => {
    const document = clone(FILLED_DOCUMENT);
    document.plan = 'stadium';
    document.installation.devices.forEach((device) => {
      device.def = 'theremin';
    });
    document.installation.cables.forEach((cable) => {
      cable.lengthM = 1;
    });
    expect(accepts(projectDocumentSchema, document)).toBe(true);
  });

  it.each(MALFORMED)('refuse un document mal formé : %s', (_what, damage) => {
    expect(accepts(projectDocumentSchema, malformed(damage))).toBe(false);
  });

  it('refuse autre chose qu’un objet', () => {
    for (const value of [null, undefined, 'document', 3, [], [EMPTY_DOCUMENT]]) {
      expect(accepts(projectDocumentSchema, value)).toBe(false);
    }
  });
});

describe('parseProjectDocument', () => {
  it('rend un résultat Zod : succès avec le document', () => {
    const result = parseProjectDocument(clone(FILLED_DOCUMENT));
    expect(result.success).toBe(true);
    if (!result.success) {
      throw new Error('succès attendu');
    }
    expect(result.data).toEqual(FILLED_DOCUMENT);
  });

  it('rend un résultat Zod : échec avec ses erreurs, sans lever d’exception', () => {
    for (const value of [
      null,
      undefined,
      'texte',
      42,
      [],
      {},
      { format: 'labo-sono-installation' },
    ]) {
      let result: ReturnType<typeof parseProjectDocument> | undefined;
      expect(() => {
        result = parseProjectDocument(value);
      }).not.toThrow();
      expect(result?.success).toBe(false);
      if (result !== undefined && !result.success) {
        expect(result.error.issues.length).toBeGreaterThan(0);
      }
    }
  });

  it('relit un document passé par JSON, comme à l’import d’un fichier', () => {
    const text = JSON.stringify(FILLED_DOCUMENT, null, 2);
    const result = parseProjectDocument(JSON.parse(text) as unknown);
    expect(result.success).toBe(true);
  });

  it.each(MALFORMED)('refuse un document mal formé : %s', (_what, damage) => {
    expect(parseProjectDocument(malformed(damage)).success).toBe(false);
  });
});

// ---------------------------------------------------------------------------------------------
// cableSchema : longueurs
// ---------------------------------------------------------------------------------------------

const CABLE: JsonObject = {
  id: 'test-cable',
  label: 'Câble de test',
  ends: [
    { connector: 'xlr3', gender: 'female' },
    { connector: 'xlr3', gender: 'male' },
  ],
  balanced: true,
  lengthsM: [1, 2.5, 5],
};

describe('cableSchema : « lengthsM »', () => {
  it('accepte une liste croissante, même d’une seule longueur', () => {
    expect(accepts(cableSchema, CABLE)).toBe(true);
    expect(accepts(cableSchema, { ...CABLE, lengthsM: [3] })).toBe(true);
  });

  it.each<[string, unknown]>([
    ['liste vide', []],
    ['liste décroissante', [5, 2.5, 1]],
    ['liste en désordre', [1, 5, 2.5]],
    ['doublon', [1, 2.5, 2.5, 5]],
    ['longueur nulle', [0, 1]],
    ['longueur négative', [-1, 1]],
    ['longueur écrite en texte', ['1', '2.5']],
    ['autre chose qu’une liste', 5],
  ])('refuse : %s', (_what, lengthsM) => {
    expect(accepts(cableSchema, { ...CABLE, lengthsM })).toBe(false);
  });

  it('refuse un câble sans « lengthsM »', () => {
    expect(accepts(cableSchema, without(CABLE, 'lengthsM'))).toBe(false);
  });

  it('valide chaque câble de data/cables.json, qui porte tous des longueurs', () => {
    const file = listOf(readJson('cables.json'));
    expect(file.length).toBeGreaterThan(0);
    for (const cable of file) {
      expect(accepts(cableSchema, cable), String(cable.id)).toBe(true);
      expect(Array.isArray(cable.lengthsM), String(cable.id)).toBe(true);
    }
  });
});

// ---------------------------------------------------------------------------------------------
// equipmentSchema : parties
// ---------------------------------------------------------------------------------------------

const wirePort = (id: string, direction: 'in' | 'out'): JsonObject => ({
  id,
  label: id,
  connector: 'xlr3',
  gender: direction === 'in' ? 'female' : 'male',
  direction,
  signal: 'mic',
  balanced: true,
});

// Boîtier de test en deux parties, sans aucune valeur chiffrée hors de la liaison.
const TWO_PARTS: JsonObject = {
  id: 'test-stagebox',
  family: 'transport',
  label: 'Boîtier de test',
  ports: [wirePort('box-send-1', 'in'), wirePort('fan-send-1', 'out')],
  params: [],
  behavior: 'test-stagebox',
  paths: [
    { from: 'box-send-1', to: 'fan-send-1', coupling: 'passive', transparent: true, stages: [] },
  ],
  generators: [],
  phantomSupplies: [],
  assumptions: [{ path: 'linkLengthM', note: 'Valeur de test.' }],
  parts: [
    { id: 'box', label: 'Boîtier', ports: ['box-send-1'] },
    { id: 'fan', label: 'Éclaté', ports: ['fan-send-1'] },
  ],
  linkLengthM: 30,
};

describe('equipmentSchema : « parts » et « linkLengthM »', () => {
  it('accepte un appareil en deux parties, avec la longueur de sa liaison', () => {
    expect(accepts(equipmentSchema, TWO_PARTS)).toBe(true);
  });

  it('accepte toujours un appareil sans « parts »', () => {
    expect(
      accepts(
        equipmentSchema,
        without(without({ ...TWO_PARTS, assumptions: [] }, 'parts'), 'linkLengthM'),
      ),
    ).toBe(true);
  });

  it.each<[string, unknown]>([
    ['partie sans identifiant', [{ label: 'Boîtier', ports: ['box-send-1'] }]],
    ['partie sans libellé', [{ id: 'box', ports: ['box-send-1'] }]],
    ['partie sans liste de ports', [{ id: 'box', label: 'Boîtier' }]],
    ['parties qui ne sont pas une liste', { box: ['box-send-1'] }],
  ])('refuse des parties mal formées : %s', (_what, parts) => {
    expect(accepts(equipmentSchema, { ...TWO_PARTS, parts })).toBe(false);
  });

  it.each<[string, unknown]>([
    ['longueur écrite en texte', '30'],
    ['longueur négative', -30],
  ])('refuse une liaison mal formée : %s', (_what, linkLengthM) => {
    expect(accepts(equipmentSchema, { ...TWO_PARTS, linkLengthM })).toBe(false);
  });

  it('valide chaque équipement de data/equipment.json', () => {
    const file = listOf(readJson('equipment.json'));
    for (const item of file) {
      expect(accepts(equipmentSchema, item), String(item.id)).toBe(true);
    }
  });

  it('dans les données, chaque port d’un appareil en parties appartient à une partie et à une seule', () => {
    const withParts = listOf(readJson('equipment.json')).filter((item) => item.parts !== undefined);
    expect(withParts.map((item) => item.id)).toEqual(['stagebox-analog']);
    for (const item of withParts) {
      const owned = listOf(item.parts).flatMap((part) =>
        Array.isArray(part.ports) ? part.ports.map(String) : [],
      );
      expect([...owned].sort()).toEqual(
        listOf(item.ports)
          .map((port) => String(port.id))
          .sort(),
      );
      expect(new Set(owned).size).toBe(owned.length);
    }
  });
});

// ---------------------------------------------------------------------------------------------
// Règle D-012 resserrée (O-18) et provenance des valeurs ajoutées
// ---------------------------------------------------------------------------------------------

// Contrat, partie 3, point 6 : « un rattachement nomme la grandeur visée dans la valeur de
// référence (quantity), et le schéma vérifie que le champ convient à cette grandeur : un niveau
// maximal ne se rattache pas à un niveau nominal. »
//
// Grandeurs de « line-levels » (PRD, conventions de l'en-tête) : « professional », +4 dBu ;
// « consumer », -10 dBV. Ce sont deux niveaux nominaux.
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

// Étage de test dont la sortie déclare un niveau, rattaché à une grandeur de « line-levels ».
function levelRig(
  field: 'nominalLevel' | 'maxLevel',
  level: JsonObject,
  quantity?: string,
): JsonObject {
  const reference: JsonObject = { path: `ports.out.${field}`, referenceValue: 'line-levels' };
  if (quantity !== undefined) {
    reference.quantity = quantity;
  }
  return {
    id: 'test-stage',
    family: 'processing',
    label: 'Étage de test',
    ports: [ANALOG_IN, { ...ANALOG_OUT, [field]: level }],
    params: [],
    behavior: 'test-stage',
    paths: [{ from: 'in', to: 'out', coupling: 'active', stages: [] }],
    generators: [],
    phantomSupplies: [],
    assumptions: [],
    references: [reference],
  };
}

// Valeurs chiffrées d'un équipement soumises à la règle de provenance (D-012, D-036) : champs des
// ports, niveau acoustique maximal des générateurs, étages chiffrés, longueur de la liaison.
function sourcedPaths(item: JsonObject): string[] {
  const found: string[] = [];
  for (const port of listOf(item.ports)) {
    for (const field of ['nominalLevel', 'maxLevel', 'impedanceOhm', 'sensitivity', 'powerW']) {
      if (port[field] !== undefined) {
        found.push(`ports.${String(port.id)}.${field}`);
      }
    }
  }
  listOf(item.paths).forEach((path, pathIndex) => {
    listOf(path.stages).forEach((stage, stageIndex) => {
      for (const field of ['db', 'ratio']) {
        if (typeof stage[field] === 'number') {
          found.push(`paths.${pathIndex}.stages.${stageIndex}.${field}`);
        }
      }
    });
  });
  listOf(item.generators).forEach((generator, index) => {
    if (generator.maxSplDb !== undefined) {
      found.push(`generators.${index}.maxSplDb`);
    }
  });
  if (item.linkLengthM !== undefined) {
    found.push('linkLengthM');
  }
  return found;
}

const NEW_EQUIPMENT = [
  'input-instrument',
  'input-consumer',
  'computer',
  'stagebox-analog',
  'splitter-active',
  'amp-2ch',
  'speaker-passive',
  'speaker-active',
  'monitor-passive',
];

function rawEquipment(id: string): JsonObject {
  const found = listOf(readJson('equipment.json')).find((item) => item.id === id);
  if (found === undefined) {
    throw new Error(`équipement absent de equipment.json : ${id}`);
  }
  return found;
}

function referenceOf(item: JsonObject, path: string): JsonObject | undefined {
  return listOf(item.references).find((entry) => entry.path === path);
}

describe('règle D-012 resserrée : un rattachement nomme la grandeur visée', () => {
  it('« line-levels » porte les grandeurs « professional » (+4 dBu) et « consumer » (-10 dBV)', () => {
    const lineLevels = referenceValues.find((value) => value.id === 'line-levels');
    const quantities = listOf(clone(lineLevels as unknown as JsonObject).quantities);
    expect(quantities.find((quantity) => quantity.key === 'professional')).toMatchObject({
      value: 4,
      unit: 'dBu',
    });
    expect(quantities.find((quantity) => quantity.key === 'consumer')).toMatchObject({
      value: -10,
      unit: 'dBV',
    });
  });

  it('un niveau nominal de +4 dBu se rattache à la grandeur « professional »', () => {
    expect(
      accepts(equipmentSchema, levelRig('nominalLevel', { value: 4, unit: 'dBu' }, 'professional')),
    ).toBe(true);
  });

  it('un niveau nominal de -10 dBV se rattache à la grandeur « consumer »', () => {
    expect(
      accepts(equipmentSchema, levelRig('nominalLevel', { value: -10, unit: 'dBV' }, 'consumer')),
    ).toBe(true);
  });

  it('un niveau maximal ne se rattache pas à un niveau nominal, même de valeur égale', () => {
    expect(
      accepts(equipmentSchema, levelRig('maxLevel', { value: 4, unit: 'dBu' }, 'professional')),
    ).toBe(false);
    expect(
      accepts(equipmentSchema, levelRig('maxLevel', { value: -10, unit: 'dBV' }, 'consumer')),
    ).toBe(false);
  });

  it('la valeur doit égaler la grandeur nommée, pas une autre grandeur de la même valeur de référence', () => {
    // +4 dBu est une grandeur de « line-levels », mais pas la grandeur « consumer ».
    expect(
      accepts(equipmentSchema, levelRig('nominalLevel', { value: 4, unit: 'dBu' }, 'consumer')),
    ).toBe(false);
    expect(
      accepts(
        equipmentSchema,
        levelRig('nominalLevel', { value: -10, unit: 'dBV' }, 'professional'),
      ),
    ).toBe(false);
  });

  it('une grandeur inconnue de la valeur de référence est refusée', () => {
    expect(
      accepts(equipmentSchema, levelRig('nominalLevel', { value: 4, unit: 'dBu' }, 'broadcast')),
    ).toBe(false);
  });

  it('un rattachement de niveau qui ne nomme aucune grandeur est refusé', () => {
    expect(accepts(equipmentSchema, levelRig('nominalLevel', { value: 4, unit: 'dBu' }))).toBe(
      false,
    );
  });

  it('dans les données, chaque rattachement d’un niveau nomme une grandeur de sa valeur de référence', () => {
    let checked = 0;
    for (const item of listOf(readJson('equipment.json'))) {
      for (const entry of listOf(item.references)) {
        if (!/^ports\.[a-z0-9-]+\.(nominalLevel|maxLevel)$/.test(String(entry.path))) {
          continue;
        }
        const target = referenceValues.find((value) => value.id === entry.referenceValue);
        const keys = listOf(clone(target as unknown as JsonObject).quantities).map(
          (quantity) => quantity.key,
        );
        expect(keys, `${String(item.id)} : ${String(entry.path)}`).toContain(entry.quantity);
        checked += 1;
      }
    }
    expect(checked).toBeGreaterThan(0);
  });

  it('aucun niveau maximal des données n’est rattaché à « line-levels »', () => {
    for (const item of listOf(readJson('equipment.json'))) {
      for (const entry of listOf(item.references)) {
        if (String(entry.path).endsWith('.maxLevel')) {
          expect(entry.referenceValue, `${String(item.id)} : ${String(entry.path)}`).not.toBe(
            'line-levels',
          );
        }
      }
    }
  });
});

describe('provenance des valeurs ajoutées au lot L2 (D-036)', () => {
  it.each(NEW_EQUIPMENT)(
    '%s : chaque valeur chiffrée est couverte par « assumptions » ou par « references »',
    (id) => {
      const item = rawEquipment(id);
      const covered = [...listOf(item.assumptions), ...listOf(item.references)].map((entry) =>
        String(entry.path),
      );
      const orphans = sourcedPaths(item).filter(
        (path) => !covered.some((entry) => entry === path || path.startsWith(`${entry}.`)),
      );
      expect(orphans).toEqual([]);
    },
  );

  it.each(NEW_EQUIPMENT)(
    '%s : chaque hypothèse porte une note en français, sans tiret long',
    (id) => {
      for (const entry of listOf(rawEquipment(id).assumptions)) {
        const note = String(entry.note ?? '');
        expect(note.trim().length, String(entry.path)).toBeGreaterThan(0);
        expect(note, String(entry.path)).not.toMatch(/[\u2013\u2014]/);
      }
    },
  );

  // PRD, conventions : ligne professionnelle à +4 dBu, ligne grand public à -10 dBV.
  it.each([
    ['input-instrument', 'ports.out.nominalLevel', 'professional'],
    ['input-consumer', 'ports.out.nominalLevel', 'professional'],
    ['input-consumer', 'ports.in-rca.nominalLevel', 'consumer'],
    ['input-consumer', 'ports.in-minijack.nominalLevel', 'consumer'],
  ])('%s : « %s » est rattaché à « line-levels », grandeur « %s »', (id, path, quantity) => {
    expect(referenceOf(rawEquipment(id), path)).toEqual({
      path,
      referenceValue: 'line-levels',
      quantity,
    });
  });

  it('le profil « computer » couvre ses niveaux par des hypothèses', () => {
    const profile = listOf(readJson('source-profiles.json')).find(
      (candidate) => candidate.id === 'computer',
    );
    const covered = [...listOf(profile?.assumptions), ...listOf(profile?.references)].map((entry) =>
      String(entry.path),
    );
    expect(covered.length).toBeGreaterThan(0);
    for (const path of ['mean.low', 'mean.medium', 'mean.high', 'crestDb']) {
      expect(
        covered.some((entry) => entry === path || path.startsWith(`${entry}.`)),
        path,
      ).toBe(true);
    }
  });
});
