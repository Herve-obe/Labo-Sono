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
  engineSettingsSchema,
  equipment,
  equipmentSchema,
  parseProjectDocument,
  planSchema,
  plans,
  projectDocumentSchema,
  referenceValueSchema,
  referenceValues,
  sourceProfileSchema,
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

  // Une zone tient dans le plan, bords compris. Plan de test : 20 m sur 12 m. La première zone, la
  // scène, part de (0 ; 0) et mesure 20 m sur 4 m : elle touche les bords gauche, haut et droit.
  //   largeur 20,25 m             : 0 + 20,25 > 20, dépasse à droite
  //   décalée de 0,25 m à droite  : 0,25 + 20 > 20, dépasse à droite
  //   profondeur 12,25 m          : 0 + 12,25 > 12, dépasse en bas
  //   descendue à yM = 8,25 m     : 8,25 + 4 > 12, dépasse en bas
  it.each<[string, JsonObject]>([
    ['trop large de 0,25 m', { widthM: 20.25 }],
    ['décalée de 0,25 m vers la droite', { xM: 0.25 }],
    ['trop profonde', { depthM: 12.25 }],
    ['descendue de 0,25 m de trop', { yM: 8.25 }],
    ['entièrement hors du plan, à droite', { xM: 30, widthM: 2 }],
    ['entièrement hors du plan, en bas', { yM: 20, depthM: 1 }],
  ])('refuse une zone hors du plan : %s', (_what, zoneChanges) => {
    expect(accepts(planSchema, planWith({}, zoneChanges))).toBe(false);
  });

  // Témoins : la même zone, poussée jusqu'au bord sans le dépasser, est acceptée.
  //   yM = 8 m : 8 + 4 = 12, le bas de la zone est le bas du plan ;
  //   xM = 5 m et largeur de 15 m : 5 + 15 = 20, le bord droit.
  it('accepte une zone qui touche le bord du plan sans le dépasser', () => {
    expect(accepts(planSchema, planWith({}, { yM: 8 }))).toBe(true);
    expect(accepts(planSchema, planWith({}, { xM: 5, widthM: 15 }))).toBe(true);
    expect(accepts(planSchema, planWith({}, { xM: 0, yM: 0, widthM: 20, depthM: 12 }))).toBe(true);
  });

  // Le même contrôle, vu du plan : réduit à 19 m de large, il ne contient plus la scène (20 m) ;
  // réduit à 11 m de profondeur, il ne contient plus la régie (de 10 m à 12 m).
  it('refuse un plan plus petit que ses zones', () => {
    expect(accepts(planSchema, planWith({ widthM: 19 }))).toBe(false);
    expect(accepts(planSchema, planWith({ depthM: 11 }))).toBe(false);
    // Témoin : agrandi, le plan garde ses zones.
    expect(accepts(planSchema, planWith({ widthM: 30, depthM: 20 }))).toBe(true);
  });

  // L'identifiant d'une zone est unique dans le plan.
  it('refuse deux zones de même identifiant', () => {
    const plan = clone(PLAN);
    plan.zones = listOf(plan.zones).map((zone, index) =>
      index === 2 ? { ...zone, id: 'stage' } : zone,
    );
    expect(listOf(plan.zones).map((zone) => zone.id)).toEqual(['stage', 'audience', 'stage']);
    expect(accepts(planSchema, plan)).toBe(false);
    // Une zone recopiée telle quelle à la suite des autres porte aussi un identifiant en double.
    const doubled = clone(PLAN);
    doubled.zones = [...listOf(doubled.zones), listOf(doubled.zones)[0]];
    expect(accepts(planSchema, doubled)).toBe(false);
  });

  // Témoin : deux zones du même genre et de même emprise, d'identifiants distincts, sont admises ;
  // seul l'identifiant en double est refusé.
  it('accepte deux zones identiques en tout sauf leur identifiant', () => {
    const plan = clone(PLAN);
    plan.zones = [...listOf(plan.zones), { ...listOf(plan.zones)[0], id: 'stage-2' }];
    expect(accepts(planSchema, plan)).toBe(true);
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

// Nom du champ en trop des cas « champ inconnu » : il ne figure nulle part dans le format.
const EXTRA_KEY = 'comment';

// L'objet attendu à cet endroit du document garni ; son absence est une erreur du test, pas un cas.
function recordOf(value: unknown): JsonObject {
  if (!isRecord(value)) {
    throw new Error('objet attendu dans le document garni');
  }
  return value;
}
const firstOf = (list: unknown): JsonObject => recordOf(listOf(list)[0]);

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
  // Partie 8.5, point 32 : le format du fichier est exact, une clé inconnue est refusée « au
  // premier niveau comme aux suivants ».
  ['champ inconnu au premier niveau', (d) => void (d[EXTRA_KEY] = 'note du formateur')],
  ['champ inconnu dans l’installation', (d) => void (installationOf(d)[EXTRA_KEY] = 'note')],
  ['champ inconnu dans la disposition', (d) => void (layoutOf(d)[EXTRA_KEY] = 2)],
  [
    'champ inconnu dans un appareil',
    (d) => void (firstOf(installationOf(d).devices)[EXTRA_KEY] = 'note'),
  ],
  ['champ inconnu dans un câble', (d) => void (firstCable(d)[EXTRA_KEY] = 'note')],
  [
    'champ inconnu dans une extrémité de câble',
    (d) => void (firstOf(firstCable(d).ends)[EXTRA_KEY] = 'note'),
  ],
  [
    'champ inconnu dans une source acoustique',
    (d) => void (firstOf(installationOf(d).acousticSources)[EXTRA_KEY] = 'note'),
  ],
  [
    'champ inconnu dans une visée',
    (d) => void (firstOf(installationOf(d).placements)[EXTRA_KEY] = 'note'),
  ],
  ['champ inconnu dans une sonde', (d) => void (firstOf(d.probes)[EXTRA_KEY] = 'note')],
  [
    'champ inconnu dans la position d’une source',
    (d) => void (recordOf(recordOf(layoutOf(d).sources).s3)[EXTRA_KEY] = 0),
  ],
  [
    'champ inconnu dans la position d’un appareil',
    (d) => void (recordOf(recordOf(recordOf(layoutOf(d).devices).d1).main)[EXTRA_KEY] = 0),
  ],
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

  // Partie 8.5, point 32 : un fichier qui porte un champ en trop est refusé « avec son motif ».
  // Le document garni, sans ce champ, est accepté (test plus haut) : le champ est la seule cause
  // du refus, et l'erreur le nomme.
  it('champ en trop au premier niveau : une seule erreur, qui nomme le champ', () => {
    const result = parseProjectDocument({ ...clone(FILLED_DOCUMENT), [EXTRA_KEY]: 'note' });
    expect(result.success).toBe(false);
    if (result.success) {
      throw new Error('échec attendu');
    }
    expect(result.error.issues).toHaveLength(1);
    expect(result.error.issues[0]?.path).toEqual([]);
    expect(JSON.stringify(result.error.issues)).toContain(EXTRA_KEY);
  });

  // Le champ en trop n'est pas confondu avec un champ connu mal rempli : même sur un document vide.
  it('champ en trop au premier niveau d’un document vide : refusé aussi', () => {
    expect(parseProjectDocument(clone(EMPTY_DOCUMENT)).success).toBe(true);
    expect(parseProjectDocument({ ...clone(EMPTY_DOCUMENT), [EXTRA_KEY]: '' }).success).toBe(false);
    expect(accepts(projectDocumentSchema, { ...clone(EMPTY_DOCUMENT), zoom: 2 })).toBe(false);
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

  // Contrat, partie 8, point 16 : « parts, quand il existe, compte au moins deux parties
  // d'identifiants distincts ; chaque port de l'équipement appartient à une partie et une seule ;
  // linkLengthM est alors obligatoire et strictement positif. Sans parts, linkLengthM est refusé.
  // linkLengthM est une valeur chiffrée : elle est couverte par une hypothèse de chemin
  // linkLengthM. »
  describe('invariants des parties (partie 8, point 16)', () => {
    // Boîtier de test à trois ports : un départ, sa sortie sur l'éclaté, et un second départ.
    const THREE_PORTS: JsonObject = {
      ...TWO_PARTS,
      ports: [
        wirePort('box-send-1', 'in'),
        wirePort('fan-send-1', 'out'),
        wirePort('box-send-2', 'in'),
      ],
      parts: [
        { id: 'box', label: 'Boîtier', ports: ['box-send-1', 'box-send-2'] },
        { id: 'fan', label: 'Éclaté', ports: ['fan-send-1'] },
      ],
    };

    it('témoins : deux parties, puis trois, qui se partagent tous les ports', () => {
      expect(accepts(equipmentSchema, TWO_PARTS)).toBe(true);
      expect(accepts(equipmentSchema, THREE_PORTS)).toBe(true);
      expect(
        accepts(equipmentSchema, {
          ...THREE_PORTS,
          parts: [
            { id: 'box', label: 'Boîtier', ports: ['box-send-1'] },
            { id: 'fan', label: 'Éclaté', ports: ['fan-send-1'] },
            { id: 'spare', label: 'Boîtier de secours', ports: ['box-send-2'] },
          ],
        }),
      ).toBe(true);
    });

    it.each<[string, unknown]>([
      ['aucune partie', []],
      ['une seule partie', [{ id: 'box', label: 'Boîtier', ports: ['box-send-1', 'fan-send-1'] }]],
      [
        'deux parties de même identifiant',
        [
          { id: 'box', label: 'Boîtier', ports: ['box-send-1'] },
          { id: 'box', label: 'Éclaté', ports: ['fan-send-1'] },
        ],
      ],
      [
        'un port qui appartient à deux parties',
        [
          { id: 'box', label: 'Boîtier', ports: ['box-send-1', 'fan-send-1'] },
          { id: 'fan', label: 'Éclaté', ports: ['fan-send-1'] },
        ],
      ],
    ])('refuse %s', (_what, parts) => {
      expect(accepts(equipmentSchema, TWO_PARTS)).toBe(true);
      expect(accepts(equipmentSchema, { ...TWO_PARTS, parts })).toBe(false);
    });

    // Partie 8, point 26 : « une partie qui cite un port inconnu, ou un port cité deux fois, est
    // refusée par le schéma ».
    it.each<[string, unknown]>([
      [
        'une partie qui cite un port inconnu, en plus des siens',
        [
          { id: 'box', label: 'Boîtier', ports: ['box-send-1', 'box-send-9'] },
          { id: 'fan', label: 'Éclaté', ports: ['fan-send-1'] },
        ],
      ],
      [
        'une partie qui cite un port inconnu à la place du sien',
        [
          { id: 'box', label: 'Boîtier', ports: ['box-send-1'] },
          { id: 'fan', label: 'Éclaté', ports: ['fan-send-9'] },
        ],
      ],
      [
        'un port cité deux fois dans la même partie',
        [
          { id: 'box', label: 'Boîtier', ports: ['box-send-1', 'box-send-1'] },
          { id: 'fan', label: 'Éclaté', ports: ['fan-send-1'] },
        ],
      ],
    ])('refuse %s', (_what, parts) => {
      expect(accepts(equipmentSchema, TWO_PARTS)).toBe(true);
      expect(accepts(equipmentSchema, { ...TWO_PARTS, parts })).toBe(false);
    });

    it('refuse un port qui n’appartient à aucune partie', () => {
      expect(accepts(equipmentSchema, THREE_PORTS)).toBe(true);
      expect(
        accepts(equipmentSchema, {
          ...THREE_PORTS,
          parts: [
            { id: 'box', label: 'Boîtier', ports: ['box-send-1'] },
            { id: 'fan', label: 'Éclaté', ports: ['fan-send-1'] },
          ],
        }),
      ).toBe(false);
    });

    it('avec « parts », la longueur de la liaison est obligatoire', () => {
      expect(accepts(equipmentSchema, TWO_PARTS)).toBe(true);
      expect(
        accepts(equipmentSchema, without({ ...TWO_PARTS, assumptions: [] }, 'linkLengthM')),
      ).toBe(false);
    });

    it('la longueur de la liaison est strictement positive : 0 m est refusé, 0,5 m est accepté', () => {
      expect(accepts(equipmentSchema, { ...TWO_PARTS, linkLengthM: 0.5 })).toBe(true);
      expect(accepts(equipmentSchema, { ...TWO_PARTS, linkLengthM: 0 })).toBe(false);
    });

    it('sans « parts », la longueur de liaison est refusée', () => {
      // Témoin : sans parties ni liaison, l'appareil est accepté.
      expect(
        accepts(
          equipmentSchema,
          without(without({ ...TWO_PARTS, assumptions: [] }, 'parts'), 'linkLengthM'),
        ),
      ).toBe(true);
      expect(accepts(equipmentSchema, without(TWO_PARTS, 'parts'))).toBe(false);
    });

    it('la longueur de la liaison est une valeur chiffrée : sans hypothèse, elle est refusée', () => {
      expect(accepts(equipmentSchema, TWO_PARTS)).toBe(true);
      expect(accepts(equipmentSchema, { ...TWO_PARTS, assumptions: [] })).toBe(false);
    });

    it('dans les données, « linkLengthM » du boîtier de scène est couvert par une hypothèse de ce chemin', () => {
      const item = listOf(readJson('equipment.json')).find(
        (candidate) => candidate.id === 'stagebox-analog',
      );
      expect(listOf(item?.assumptions).map((entry) => entry.path)).toContain('linkLengthM');
    });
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
// Contrat, partie 8, point 15 : « un rattachement vers une valeur chiffrée porte quantity, la clé
// (key) d'une grandeur de la valeur de référence. Chaque grandeur de reference-values.json peut
// porter fields, la liste des fins de chemin qu'elle admet (nominalLevel, mean.medium). Le schéma
// vérifie que la grandeur existe, que la valeur et l'unité du champ lui sont égales, et que le
// chemin du rattachement finit par l'une de ses fields ; une grandeur sans fields n'admet aucun
// rattachement chiffré. Un rattachement vers un champ sans nombre (phantomSupplies.<rang>) ne
// porte pas quantity. Données : line-levels.professional admet nominalLevel ;
// line-levels.consumer admet nominalLevel et mean.medium. »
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

const NOTE = 'Valeur de test.';

function attachment(path: string, referenceValue: string, quantity?: string): JsonObject {
  return quantity === undefined ? { path, referenceValue } : { path, referenceValue, quantity };
}

// Étage de test dont la sortie déclare un niveau, rattaché à une grandeur d'une valeur de référence
// (« line-levels » sauf mention).
function levelRig(
  field: 'nominalLevel' | 'maxLevel',
  level: JsonObject,
  quantity?: string,
  referenceValue = 'line-levels',
): JsonObject {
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
    references: [attachment(`ports.out.${field}`, referenceValue, quantity)],
  };
}

// Profil de source de test : une des trois plages est rattachée, le reste est couvert par des
// hypothèses.
function profileRig(
  unit: 'dBu' | 'dBV' | 'dB SPL',
  range: 'low' | 'medium' | 'high',
  value: number,
  referenceValue: string,
  quantity?: string,
): JsonObject {
  // Les trois plages sont espacées de 10 dB ; la plage rattachée porte la valeur demandée.
  const RANK = { low: 0, medium: 1, high: 2 } as const;
  const low = value - 10 * RANK[range];
  const mean = { low, medium: low + 10, high: low + 20 };
  return {
    id: 'test-source',
    label: 'Source de test',
    kind: unit === 'dB SPL' ? 'acoustic' : 'electric',
    unit,
    mean,
    crestDb: 10,
    assumptions: ['low', 'medium', 'high']
      .filter((name) => name !== range)
      .map((name) => ({ path: `mean.${name}`, note: NOTE }))
      .concat([{ path: 'crestDb', note: NOTE }]),
    references: [attachment(`mean.${range}`, referenceValue, quantity)],
  };
}

function rawQuantities(id: string): JsonObject[] {
  const found = listOf(readJson('reference-values.json')).find((value) => value.id === id);
  if (found === undefined) {
    throw new Error(`valeur de référence absente de reference-values.json : ${id}`);
  }
  return listOf(found.quantities);
}

function rawQuantity(id: string, key: string): JsonObject {
  const found = rawQuantities(id).find((quantity) => quantity.key === key);
  if (found === undefined) {
    throw new Error(`grandeur absente : ${id}.${key}`);
  }
  return found;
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
  'monitor-passive',
  'speaker-active',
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

  // ------------------------------------------------------------------------------------------
  // « fields » : les fins de chemin qu'une grandeur admet
  // ------------------------------------------------------------------------------------------

  describe('« fields » d’une grandeur (partie 8, point 15)', () => {
    const REFERENCE: JsonObject = {
      id: 'test-levels',
      label: 'Niveaux de test',
      text: '+4 dBu',
      quantities: [{ key: 'professional', value: 4, unit: 'dBu' }],
      source: { name: 'Définition' },
      provenance: 'prd',
    };
    const withFields = (fields: unknown): JsonObject => ({
      ...REFERENCE,
      quantities: [{ key: 'professional', value: 4, unit: 'dBu', fields }],
    });

    it('referenceValueSchema accepte une grandeur sans « fields », comme au lot L1', () => {
      expect(accepts(referenceValueSchema, REFERENCE)).toBe(true);
    });

    it('referenceValueSchema accepte une grandeur qui porte ses fins de chemin', () => {
      expect(accepts(referenceValueSchema, withFields(['nominalLevel']))).toBe(true);
      expect(accepts(referenceValueSchema, withFields(['nominalLevel', 'mean.medium']))).toBe(true);
    });

    // Une liste vide ne dit rien : une grandeur qui n'admet aucun rattachement n'écrit pas
    // « fields » du tout (point 15 : « une grandeur sans fields n'admet aucun rattachement »).
    it.each<[string, unknown]>([
      ['un texte au lieu d’une liste', 'nominalLevel'],
      ['une liste de nombres', [4]],
      ['une liste vide', []],
    ])('referenceValueSchema refuse des « fields » mal formés : %s', (_what, fields) => {
      expect(accepts(referenceValueSchema, withFields(fields))).toBe(false);
    });

    it('données : « line-levels.professional » admet « nominalLevel »', () => {
      expect(rawQuantity('line-levels', 'professional').fields).toEqual(['nominalLevel']);
    });

    it('données : « line-levels.consumer » admet « nominalLevel » et « mean.medium »', () => {
      expect(rawQuantity('line-levels', 'consumer').fields).toEqual([
        'nominalLevel',
        'mean.medium',
      ]);
    });

    it('l’export « referenceValues » rend ces « fields »', () => {
      const lineLevels = referenceValues.find((value) => value.id === 'line-levels');
      const quantities = listOf(clone(lineLevels as unknown as JsonObject).quantities);
      expect(quantities.map((quantity) => [quantity.key, quantity.fields])).toEqual([
        ['professional', ['nominalLevel']],
        ['consumer', ['nominalLevel', 'mean.medium']],
      ]);
    });

    // Partie 8, point 19 : « seules les deux grandeurs de line-levels reçoivent des fields au lot
    // L2. Tout autre rattachement chiffré est refusé tant que sa grandeur n'en porte pas. » Les
    // tests de refus ci-dessous (« une grandeur sans fields ») s'appuient sur des grandeurs qui n'en
    // portent pas : « alignment-level.analog », « reference-pressure.splAtOnePascal »,
    // « phantom-power.nominal ».
    it('données : aucune autre grandeur ne porte de « fields »', () => {
      const carriers = listOf(readJson('reference-values.json')).flatMap((value) =>
        listOf(value.quantities)
          .filter((quantity) => quantity.fields !== undefined)
          .map((quantity) => `${String(value.id)}.${String(quantity.key)}`),
      );
      expect(carriers).toEqual(['line-levels.professional', 'line-levels.consumer']);
    });
  });

  // ------------------------------------------------------------------------------------------
  // Niveau d'un port
  // ------------------------------------------------------------------------------------------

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

  it.each([
    ['17 dBu', { value: 17, unit: 'dBu' }],
    ['+4 dBV : la valeur est juste, pas l’unité', { value: 4, unit: 'dBV' }],
  ])('un niveau nominal de %s ne se rattache pas à « professional »', (_what, level) => {
    expect(accepts(equipmentSchema, levelRig('nominalLevel', level, 'professional'))).toBe(false);
  });

  it('une grandeur inconnue de la valeur de référence est refusée', () => {
    expect(
      accepts(equipmentSchema, levelRig('nominalLevel', { value: 4, unit: 'dBu' }, 'broadcast')),
    ).toBe(false);
    // « analog » existe, mais dans « alignment-level », pas dans « line-levels ».
    expect(
      accepts(equipmentSchema, levelRig('nominalLevel', { value: 4, unit: 'dBu' }, 'analog')),
    ).toBe(false);
  });

  it('un rattachement de niveau qui ne nomme aucune grandeur est refusé', () => {
    expect(accepts(equipmentSchema, levelRig('nominalLevel', { value: 4, unit: 'dBu' }))).toBe(
      false,
    );
  });

  // « Une grandeur sans fields n'admet aucun rattachement chiffré. » La grandeur « analog » du
  // niveau d'alignement vaut 0 dBu et ne porte pas de « fields » : valeur et unité sont égales,
  // le rattachement est tout de même refusé.
  it('une grandeur sans « fields » n’admet aucun rattachement chiffré, même de valeur et d’unité égales', () => {
    expect(rawQuantity('alignment-level', 'analog')).toMatchObject({ value: 0, unit: 'dBu' });
    expect(rawQuantity('alignment-level', 'analog').fields).toBeUndefined();
    const rig = levelRig('nominalLevel', { value: 0, unit: 'dBu' }, 'analog', 'alignment-level');
    expect(accepts(equipmentSchema, rig)).toBe(false);
    // Témoin : la même donnée, couverte par une hypothèse, est acceptée.
    expect(
      accepts(equipmentSchema, {
        ...rig,
        references: [],
        assumptions: [{ path: 'ports.out.nominalLevel', note: NOTE }],
      }),
    ).toBe(true);
  });

  // ------------------------------------------------------------------------------------------
  // Niveau moyen d'un profil de source
  // ------------------------------------------------------------------------------------------

  describe('niveau moyen d’un profil de source', () => {
    it('-10 dBV à l’effort moyen se rattache à « consumer », qui admet « mean.medium »', () => {
      expect(
        accepts(sourceProfileSchema, profileRig('dBV', 'medium', -10, 'line-levels', 'consumer')),
      ).toBe(true);
    });

    it('sans grandeur nommée, le rattachement du niveau moyen est refusé', () => {
      expect(accepts(sourceProfileSchema, profileRig('dBV', 'medium', -10, 'line-levels'))).toBe(
        false,
      );
    });

    // « professional » n'admet que « nominalLevel » : +4 dBu à l'effort moyen d'un profil ne s'y
    // rattache pas, alors que valeur et unité sont égales.
    it('+4 dBu à l’effort moyen ne se rattache pas à « professional », qui n’admet que « nominalLevel »', () => {
      expect(
        accepts(sourceProfileSchema, profileRig('dBu', 'medium', 4, 'line-levels', 'professional')),
      ).toBe(false);
    });

    it.each(['low', 'high'] as const)(
      '-10 dBV sur « mean.%s » ne se rattache pas à « consumer », qui admet « mean.medium »',
      (range) => {
        expect(
          accepts(sourceProfileSchema, profileRig('dBV', range, -10, 'line-levels', 'consumer')),
        ).toBe(false);
      },
    );

    it.each([
      ['-3 dBV', 'dBV', -3],
      ['-10 dBu : la valeur est juste, pas l’unité', 'dBu', -10],
    ] as const)('%s à l’effort moyen ne se rattache pas à « consumer »', (_what, unit, value) => {
      expect(
        accepts(sourceProfileSchema, profileRig(unit, 'medium', value, 'line-levels', 'consumer')),
      ).toBe(false);
    });

    it('94 dB SPL ne se rattache pas à la pression de référence, grandeur sans « fields »', () => {
      expect(rawQuantity('reference-pressure', 'splAtOnePascal')).toMatchObject({
        value: 94,
        unit: 'dB SPL',
      });
      expect(
        accepts(
          sourceProfileSchema,
          profileRig('dB SPL', 'medium', 94, 'reference-pressure', 'splAtOnePascal'),
        ),
      ).toBe(false);
    });
  });

  // ------------------------------------------------------------------------------------------
  // Champ sans nombre
  // ------------------------------------------------------------------------------------------

  describe('champ sans nombre : alimentation fantôme', () => {
    // Étage de test sans valeur chiffrée, qui fournit le 48 V à son entrée.
    const supply = (reference: JsonObject): JsonObject => ({
      id: 'test-stage',
      family: 'processing',
      label: 'Étage de test',
      ports: [ANALOG_IN, ANALOG_OUT],
      params: [{ id: 'phantom', label: '48 V', kind: 'boolean', default: false }],
      behavior: 'test-stage',
      paths: [{ from: 'in', to: 'out', coupling: 'active', stages: [] }],
      generators: [],
      phantomSupplies: [{ ports: ['in'], when: { param: 'phantom' } }],
      assumptions: [],
      references: [reference],
    });

    it('« phantomSupplies.0 » se rattache à « phantom-power » sans nommer de grandeur', () => {
      expect(
        accepts(equipmentSchema, supply(attachment('phantomSupplies.0', 'phantom-power'))),
      ).toBe(true);
    });

    // Partie 8, point 19 : « un rattachement vers phantomSupplies.<rang> qui porte quantity est
    // refusé ».
    it('« phantomSupplies.0 » ne porte pas de grandeur : avec « quantity », il est refusé', () => {
      expect(
        accepts(
          equipmentSchema,
          supply(attachment('phantomSupplies.0', 'phantom-power', 'nominal')),
        ),
      ).toBe(false);
    });
  });

  // ------------------------------------------------------------------------------------------
  // Données
  // ------------------------------------------------------------------------------------------

  // « Les rattachements du lot L1 reçoivent leur quantity. »
  it.each([
    ['input-mic', 'ports.out.nominalLevel', 'professional'],
    ['input-line', 'ports.out.nominalLevel', 'professional'],
  ])('données du lot L1 : %s, « %s » nomme la grandeur « %s »', (id, path, quantity) => {
    expect(referenceOf(rawEquipment(id), path)).toEqual({
      path,
      referenceValue: 'line-levels',
      quantity,
    });
  });

  it('données du lot L1 : le niveau moyen du lecteur nomme la grandeur « consumer »', () => {
    const profile = listOf(readJson('source-profiles.json')).find(
      (candidate) => candidate.id === 'line-player',
    );
    expect(listOf(profile?.references)).toEqual([
      { path: 'mean.medium', referenceValue: 'line-levels', quantity: 'consumer' },
    ]);
  });

  it('données du lot L1 : le 48 V de l’entrée micro reste rattaché sans grandeur', () => {
    expect(referenceOf(rawEquipment('input-mic'), 'phantomSupplies.0')).toEqual({
      path: 'phantomSupplies.0',
      referenceValue: 'phantom-power',
    });
  });

  it('dans les données, chaque rattachement chiffré nomme une grandeur qui admet la fin de son chemin', () => {
    let checked = 0;
    const items = [
      ...listOf(readJson('equipment.json')),
      ...listOf(readJson('source-profiles.json')),
    ];
    for (const item of items) {
      for (const entry of listOf(item.references)) {
        const path = String(entry.path);
        const what = `${String(item.id)} : ${path}`;
        if (/^phantomSupplies\.\d+$/.test(path)) {
          expect(entry.quantity, what).toBeUndefined();
          continue;
        }
        const quantity = rawQuantities(String(entry.referenceValue)).find(
          (candidate) => candidate.key === entry.quantity,
        );
        expect(quantity, what).toBeDefined();
        const fields = Array.isArray(quantity?.fields) ? quantity.fields.map(String) : [];
        expect(
          fields.some((field) => path === field || path.endsWith(`.${field}`)),
          `${what} : fins de chemin admises ${JSON.stringify(fields)}`,
        ).toBe(true);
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

// ---------------------------------------------------------------------------------------------
// engineSettingsSchema : réglages ajoutés au lot L2
// ---------------------------------------------------------------------------------------------

// Contrat, partie 2.2 : « impedanceFaultRatio : sous ce rapport charge/source, défaut impedance
// (1, validé ; 0 : jamais) » ; « maxAimDistanceM : distance maximale entre une source et le micro
// qui la vise ». Partie 2.3 : la distance d'une visée va de minDistanceM à maxAimDistanceM.
describe('engineSettingsSchema : bornes des réglages du lot L2', () => {
  // Le fichier de données, dont un réglage reçoit une autre valeur.
  function settingsWith(values: Record<string, number>): JsonObject {
    const raw = readJson('engine-settings.json');
    if (!isRecord(raw)) {
      throw new Error('engine-settings.json doit contenir un objet');
    }
    const changed: JsonObject = { ...raw };
    for (const [key, value] of Object.entries(values)) {
      const entry = raw[key];
      if (!isRecord(entry)) {
        throw new Error(`réglage absent de engine-settings.json : ${key}`);
      }
      changed[key] = { ...entry, value };
    }
    return changed;
  }

  it('témoin : le fichier de données est accepté, avec ou sans réécriture de ses propres valeurs', () => {
    expect(accepts(engineSettingsSchema, readJson('engine-settings.json'))).toBe(true);
    // Valeurs du contrat, partie 7.4 et lot L1 : 10 m, 0,05 m, rapport de 1.
    expect(
      accepts(
        engineSettingsSchema,
        settingsWith({ maxAimDistanceM: 10, minDistanceM: 0.05, impedanceFaultRatio: 1 }),
      ),
    ).toBe(true);
  });

  // La plage de visée va de minDistanceM (0,05 m) à maxAimDistanceM : elle ne peut pas être vide.
  it.each<[string, Record<string, number>]>([
    ['maximum de 0,04 m sous le minimum de 0,05 m', { maxAimDistanceM: 0.04 }],
    ['maximum de 0,01 m', { maxAimDistanceM: 0.01 }],
    ['minimum de 11 m au-dessus du maximum de 10 m', { minDistanceM: 11 }],
    ['minimum de 2 m et maximum de 1 m', { minDistanceM: 2, maxAimDistanceM: 1 }],
  ])(
    'refuse une distance maximale de visée inférieure à la distance minimale : %s',
    (_w, values) => {
      expect(accepts(engineSettingsSchema, settingsWith(values))).toBe(false);
    },
  );

  // Témoins : à égalité, la plage se réduit à une seule distance, mais elle n'est pas vide.
  it('accepte une distance maximale égale ou supérieure à la distance minimale', () => {
    expect(accepts(engineSettingsSchema, settingsWith({ maxAimDistanceM: 0.05 }))).toBe(true);
    expect(accepts(engineSettingsSchema, settingsWith({ maxAimDistanceM: 0.06 }))).toBe(true);
    expect(
      accepts(engineSettingsSchema, settingsWith({ minDistanceM: 2, maxAimDistanceM: 2 })),
    ).toBe(true);
    expect(
      accepts(engineSettingsSchema, settingsWith({ minDistanceM: 1, maxAimDistanceM: 2 })),
    ).toBe(true);
  });

  // « 0 : jamais » : un rapport nul est une valeur admise, elle éteint le défaut d'impédance.
  it('impedanceFaultRatio : 0 est accepté (le défaut n’est alors jamais levé)', () => {
    expect(accepts(engineSettingsSchema, settingsWith({ impedanceFaultRatio: 0 }))).toBe(true);
    expect(accepts(engineSettingsSchema, settingsWith({ impedanceFaultRatio: 0.5 }))).toBe(true);
    expect(accepts(engineSettingsSchema, settingsWith({ impedanceFaultRatio: 2 }))).toBe(true);
  });

  it.each([-1, -0.001])('impedanceFaultRatio : un rapport négatif (%s) est refusé', (value) => {
    expect(accepts(engineSettingsSchema, settingsWith({ impedanceFaultRatio: value }))).toBe(false);
  });
});

// ---------------------------------------------------------------------------------------------
// Partie 8.5, point 28 : hypothèses d'un câble
// ---------------------------------------------------------------------------------------------

// Contrat, partie 8.5, point 28 (D-045) : « CableDef reçoit assumptions?: Assumption[], de même
// forme que pour un équipement. Chaque câble de cables.json porte une hypothèse de chemin lengthsM.
// Les câbles des cas de référence n'en portent pas : le champ est facultatif dans le type et dans
// le schéma, et un test du contenu vérifie sa présence sur chaque câble du catalogue. »
describe('hypothèses d’un câble (partie 8.5, point 28)', () => {
  const LENGTHS_NOTE = 'Hypothèse du simulateur : longueurs de test.';
  const LENGTHS_ASSUMPTION = { path: 'lengthsM', note: LENGTHS_NOTE };

  // Hypothèses de chemin « lengthsM » d'un câble lu dans le fichier ou dans un export.
  const lengthAssumptions = (cable: { assumptions?: unknown }): JsonObject[] =>
    listOf(cable.assumptions).filter((entry) => entry.path === 'lengthsM');

  it('le schéma accepte un câble sans « assumptions », comme ceux des cas de référence', () => {
    expect(Object.hasOwn(CABLE, 'assumptions')).toBe(false);
    expect(accepts(cableSchema, CABLE)).toBe(true);
  });

  it('le schéma accepte un câble qui porte une hypothèse de chemin « lengthsM »', () => {
    expect(accepts(cableSchema, { ...CABLE, assumptions: [LENGTHS_ASSUMPTION] })).toBe(true);
  });

  it('le schéma rend l’hypothèse telle quelle, et n’en ajoute pas à un câble qui n’en porte pas', () => {
    const withNote = cableSchema.safeParse({ ...clone(CABLE), assumptions: [LENGTHS_ASSUMPTION] });
    expect(withNote.success ? withNote.data.assumptions : null).toEqual([LENGTHS_ASSUMPTION]);
    const bare = cableSchema.safeParse(clone(CABLE));
    expect(bare.success).toBe(true);
    expect(bare.success ? Object.hasOwn(bare.data, 'assumptions') : null).toBe(false);
  });

  // « De même forme que pour un équipement » : un chemin et une note, deux textes non vides.
  it.each<[string, unknown]>([
    ['hypothèse sans note', [{ path: 'lengthsM' }]],
    ['hypothèse sans chemin', [{ note: LENGTHS_NOTE }]],
    ['note vide', [{ path: 'lengthsM', note: '' }]],
    ['note qui n’est pas un texte', [{ path: 'lengthsM', note: 3 }]],
    ['champ inconnu dans l’hypothèse', [{ ...LENGTHS_ASSUMPTION, source: 'catalogue' }]],
    ['autre chose qu’une liste', LENGTHS_ASSUMPTION],
    ['liste de textes', ['lengthsM']],
  ])('le schéma refuse des hypothèses mal formées : %s', (_what, assumptions) => {
    expect(accepts(cableSchema, { ...CABLE, assumptions })).toBe(false);
  });

  it('le type CableDef du moteur accepte le champ, et s’en passe', () => {
    // Contrôle de compilation (pnpm typecheck) : ces affectations n'existent que pour le typage.
    const bare: CableDef = {
      id: 'test-cable',
      label: 'Câble de test',
      ends: [
        { connector: 'xlr3', gender: 'female' },
        { connector: 'xlr3', gender: 'male' },
      ],
      balanced: true,
      lengthsM: [1, 2.5, 5],
    };
    const noted: CableDef = { ...bare, assumptions: [LENGTHS_ASSUMPTION] };
    expect(accepts(cableSchema, bare)).toBe(true);
    expect(accepts(cableSchema, noted)).toBe(true);
    expect(noted.assumptions).toEqual([LENGTHS_ASSUMPTION]);
  });

  it('données : chaque câble de data/cables.json porte une hypothèse de chemin « lengthsM », et une seule', () => {
    const file = listOf(readJson('cables.json'));
    expect(file.length).toBeGreaterThan(0);
    for (const cable of file) {
      expect(lengthAssumptions(cable), String(cable.id)).toHaveLength(1);
    }
  });

  it('données : la note de cette hypothèse est un texte non vide, sans tiret long', () => {
    for (const cable of listOf(readJson('cables.json'))) {
      const note = lengthAssumptions(cable)[0]?.note;
      expect(typeof note, String(cable.id)).toBe('string');
      expect(String(note).trim().length, String(cable.id)).toBeGreaterThan(0);
      expect(String(note), String(cable.id)).not.toMatch(/[\u2013\u2014]/);
    }
  });

  it('l’export « cables » et le catalogue rendent cette hypothèse sur chaque câble', () => {
    const file = listOf(readJson('cables.json'));
    expect(cables.map((cable) => cable.id)).toEqual(file.map((cable) => cable.id));
    expect(catalog.cables).toEqual(cables);
    for (const cable of cables) {
      expect(lengthAssumptions(cable), cable.id).toHaveLength(1);
      expect(cable.assumptions, cable.id).toEqual(
        file.find((candidate) => candidate.id === cable.id)?.assumptions,
      );
    }
  });
});

// ---------------------------------------------------------------------------------------------
// Partie 8.5, point 29 : liaison stéréo
// ---------------------------------------------------------------------------------------------

// Contrat, partie 8.5, point 29 (D-045) : « Tout port mini-jack ou RCA d'un équipement du catalogue
// porte une hypothèse (assumptions) : une liaison stéréo est traitée comme un seul signal par
// connecteur. Sont concernés input-consumer, computer, line-player et smartphone. Le chemin de
// l'hypothèse est le connecteur du port (ports.<port>.connector). »
describe('liaison stéréo : hypothèse sur chaque port mini-jack ou RCA (partie 8.5, point 29)', () => {
  const STEREO_CONNECTORS = ['rca', 'minijack35'];

  // Ports mini-jack et RCA d'un équipement lu dans le fichier.
  const stereoPorts = (item: JsonObject): JsonObject[] =>
    listOf(item.ports).filter((port) => STEREO_CONNECTORS.includes(String(port.connector)));

  // Notes des hypothèses de chemin « ports.<port>.connector » de l'équipement.
  const connectorNotes = (item: { assumptions?: unknown }, portId: string): string[] =>
    listOf(item.assumptions)
      .filter((entry) => entry.path === `ports.${portId}.connector`)
      .map((entry) => String(entry.note ?? ''));

  it('les équipements qui portent un port mini-jack ou RCA sont les quatre du contrat', () => {
    const concerned = listOf(readJson('equipment.json'))
      .filter((item) => stereoPorts(item).length > 0)
      .map((item) => String(item.id));
    expect([...concerned].sort()).toEqual(
      ['computer', 'input-consumer', 'line-player', 'smartphone'].sort(),
    );
  });

  it.each(['input-consumer', 'computer', 'line-player', 'smartphone'])(
    '%s : chaque port mini-jack ou RCA porte une hypothèse « ports.<port>.connector » dont la note parle de stéréo',
    (id) => {
      const item = rawEquipment(id);
      const ports = stereoPorts(item);
      expect(ports.length, `${id} : au moins un port mini-jack ou RCA`).toBeGreaterThan(0);
      for (const port of ports) {
        const notes = connectorNotes(item, String(port.id));
        expect(notes, `${id}.${String(port.id)} : une hypothèse, et une seule`).toHaveLength(1);
        expect(notes[0]?.toLowerCase(), `${id}.${String(port.id)}`).toContain('stéréo');
      }
    },
  );

  // La règle est générale : elle vaut pour tout équipement du catalogue, présent ou à venir.
  it('données : aucun port mini-jack ou RCA de data/equipment.json n’est sans cette hypothèse', () => {
    const missing = listOf(readJson('equipment.json')).flatMap((item) =>
      stereoPorts(item)
        .filter(
          (port) =>
            !connectorNotes(item, String(port.id)).some((note) =>
              note.toLowerCase().includes('stéréo'),
            ),
        )
        .map((port) => `${String(item.id)}.${String(port.id)}`),
    );
    expect(missing).toEqual([]);
  });

  it('l’export « equipment » rend cette hypothèse sur chaque port mini-jack ou RCA', () => {
    const missing = equipment.flatMap((item) =>
      item.ports
        .filter((port) => STEREO_CONNECTORS.includes(port.connector))
        .filter(
          (port) =>
            !connectorNotes(item, port.id).some((note) => note.toLowerCase().includes('stéréo')),
        )
        .map((port) => `${item.id}.${port.id}`),
    );
    expect(missing).toEqual([]);
    expect(catalog.equipment).toEqual(equipment);
  });

  // Le rattachement du niveau nominal à une valeur de référence reste en place : l'hypothèse ne
  // couvre que le connecteur, pas le port entier.
  it('aucune hypothèse ne couvre un port mini-jack ou RCA entier', () => {
    const whole = listOf(readJson('equipment.json')).flatMap((item) =>
      stereoPorts(item)
        .filter((port) =>
          listOf(item.assumptions).some((entry) => entry.path === `ports.${String(port.id)}`),
        )
        .map((port) => `${String(item.id)}.${String(port.id)}`),
    );
    expect(whole).toEqual([]);
  });
});
