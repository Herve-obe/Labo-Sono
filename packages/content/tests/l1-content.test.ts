// Tests d'acceptation du lot L1 pour le paquet @labo-sono/content (contrat du lot L1, partie 3).
// Écrits avant le code. Ils portent sur les exports publics du paquet et sur ses fichiers de
// données, jamais sur les valeurs du catalogue réel, qui ne sont pas encore figées : les valeurs
// attendues ci-dessous viennent du contrat, du PRD et des décisions D-012, D-024 et D-029.
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { EFFORTS, PHANTOM_NEEDS, evaluate } from '@labo-sono/engine';
import type {
  Catalog,
  EngineSettings,
  EquipmentDef,
  Installation,
  SourceProfile,
} from '@labo-sono/engine';
import {
  cableSchema,
  cables,
  catalog,
  consoleRanges,
  engineSettings,
  engineSettingsSchema,
  equipment,
  equipmentSchema,
  exerciseLevels,
  faults,
  modules,
  portSchema,
  referenceCases,
  referenceValues,
  sourceProfileSchema,
  sourceProfiles,
} from '@labo-sono/content';

const packageDir = fileURLToPath(new URL('..', import.meta.url));
const dataDir = join(packageDir, 'data');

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

function readJson(file: string): unknown {
  return JSON.parse(readFileSync(join(dataDir, file), 'utf8')) as unknown;
}

function isRecord(value: unknown): value is JsonObject {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

// Copie modifiable d'une donnée exportée (les exports du paquet sont gelés).
function clone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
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

function emptyInstallation(parts: Partial<Installation> = {}): Installation {
  return {
    devices: parts.devices ?? [],
    cables: parts.cables ?? [],
    acousticSources: parts.acousticSources ?? [],
    placements: parts.placements ?? [],
  };
}

const KEBAB_CASE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const USB_CONNECTORS = ['usb-a', 'usb-b', 'usb-c'];

// D-029 : « un niveau analogique n'est pas égal à un niveau numérique. On n'écrit pas
// "-18 dBFS = 0 dBu" mais "-18 dBFS correspond à 0 dBu". »
const FORBIDDEN_EQUALITIES: [string, RegExp][] = [
  ['« dBFS = »', /dBFS\s*=/],
  ['« = 0 dBu »', /=\s*0\s*dBu/],
  ['« = ... dBFS »', /=\s*[+-]?\d+(?:[.,]\d+)?\s*dBFS/],
];

function forbiddenEqualitiesIn(text: string): string[] {
  return FORBIDDEN_EQUALITIES.filter(([, pattern]) => pattern.test(text)).map(([name]) => name);
}

// Équipement d'exemple écrit d'après le contrat (partie 2.2) : un micro, dont la seule valeur
// chiffrée (la sensibilité) est couverte par une hypothèse.
const TEST_MIC: JsonObject = {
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
      sensitivity: { value: 2, unit: 'mV/Pa' },
    },
  ],
  params: [],
  behavior: 'microphone',
  paths: [],
  generators: [{ kind: 'capsule', port: 'out' }],
  phantomSupplies: [],
  assumptions: [{ path: 'ports.out.sensitivity', note: 'Valeur de test.' }],
};

function micPort(extra: JsonObject = {}): JsonObject {
  const ports = TEST_MIC.ports as JsonObject[];
  return { ...ports[0], ...extra };
}

// Équipement d'exemple sans aucune valeur chiffrée : deux ports et trois paramètres booléens.
function stageRig(overrides: JsonObject = {}): JsonObject {
  return {
    id: 'test-stage',
    family: 'processing',
    label: 'Étage de test',
    ports: [
      {
        id: 'in',
        label: 'Entrée',
        connector: 'xlr3',
        gender: 'female',
        direction: 'in',
        signal: 'line',
        balanced: true,
      },
      {
        id: 'out',
        label: 'Sortie',
        connector: 'xlr3',
        gender: 'male',
        direction: 'out',
        signal: 'line',
        balanced: true,
      },
    ],
    params: [
      { id: 'polarity', label: 'Inversion de polarité', kind: 'boolean', default: false },
      { id: 'mute', label: 'Coupure', kind: 'boolean', default: false },
      { id: 'phantom', label: '48 V', kind: 'boolean', default: false },
    ],
    behavior: 'test-stage',
    paths: [
      {
        from: 'in',
        to: 'out',
        coupling: 'active',
        stages: [
          { kind: 'polarity', when: { param: 'polarity' } },
          { kind: 'mute', when: { param: 'mute' } },
        ],
      },
    ],
    generators: [],
    phantomSupplies: [{ ports: ['in'], when: { param: 'phantom' } }],
    assumptions: [],
    ...overrides,
  };
}

function withPath(path: JsonObject): JsonObject {
  return stageRig({ paths: [path] });
}

const BASE_PATH: JsonObject = { from: 'in', to: 'out', coupling: 'active', stages: [] };

// ---------------------------------------------------------------------------------------------
// Profils de source
// ---------------------------------------------------------------------------------------------

describe('profils de source (source-profiles.json)', () => {
  it('le paquet exporte une liste de profils, gelée, conforme au type du moteur', () => {
    // Affectation contrôlée à la compilation.
    const typed: readonly SourceProfile[] = sourceProfiles;
    expect(Array.isArray(typed)).toBe(true);
    expect(typed.length).toBeGreaterThan(0);
    expect(Object.isFrozen(typed)).toBe(true);
  });

  it('le fichier de données est validé, entrée par entrée, par sourceProfileSchema', () => {
    const raw = readJson('source-profiles.json');
    expect(Array.isArray(raw)).toBe(true);
    for (const entry of raw as unknown[]) {
      expect(accepts(sourceProfileSchema, entry), JSON.stringify(entry)).toBe(true);
    }
    expect(clone(sourceProfiles)).toEqual(raw);
  });

  it('les identifiants sont en kebab-case et sans doublon', () => {
    const ids = sourceProfiles.map((profile) => profile.id);
    for (const id of ids) {
      expect(id).toMatch(KEBAB_CASE);
    }
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('il y a des profils acoustiques et des profils électriques', () => {
    const kinds = new Set(sourceProfiles.map((profile) => profile.kind));
    expect([...kinds].sort()).toEqual(['acoustic', 'electric']);
  });

  // Contrat, partie 2.2 : « 'dB SPL' à 1 m pour une source acoustique ; niveau à vide sinon ».
  it("l'unité suit le genre : dB SPL pour une source acoustique, dBu ou dBV pour une source électrique", () => {
    for (const profile of sourceProfiles) {
      if (profile.kind === 'acoustic') {
        expect(profile.unit, profile.id).toBe('dB SPL');
      } else {
        expect(['dBu', 'dBV'], profile.id).toContain(profile.unit);
      }
    }
  });

  it('chaque profil donne un niveau moyen par effort, croissant du faible au fort', () => {
    for (const profile of sourceProfiles) {
      expect(Object.keys(profile.mean).sort(), profile.id).toEqual([...EFFORTS].sort());
      expect(profile.mean.low, profile.id).toBeLessThanOrEqual(profile.mean.medium);
      expect(profile.mean.medium, profile.id).toBeLessThanOrEqual(profile.mean.high);
    }
  });

  it('le facteur de crête est un nombre positif ou nul, le libellé est renseigné', () => {
    for (const profile of sourceProfiles) {
      expect(Number.isFinite(profile.crestDb), profile.id).toBe(true);
      expect(profile.crestDb, profile.id).toBeGreaterThanOrEqual(0);
      expect(profile.label.trim().length, profile.id).toBeGreaterThan(0);
    }
  });

  it('les notes des hypothèses sont renseignées', () => {
    for (const profile of sourceProfiles) {
      for (const assumption of profile.assumptions) {
        expect(assumption.path.trim().length, profile.id).toBeGreaterThan(0);
        expect(assumption.note.trim().length, profile.id).toBeGreaterThan(0);
      }
    }
  });

  describe('sourceProfileSchema refuse les données fausses', () => {
    function firstProfile(): JsonObject {
      const profile = sourceProfiles[0];
      if (profile === undefined) {
        throw new Error('aucun profil de source dans le paquet de contenu');
      }
      return clone(profile) as unknown as JsonObject;
    }

    it('le profil de départ, lui, est accepté', () => {
      expect(accepts(sourceProfileSchema, firstProfile())).toBe(true);
    });

    it.each([
      ['un genre hors liste', { kind: 'magnetic' }],
      ['une unité hors liste', { unit: 'dBm' }],
      ['un facteur de crête qui est un texte', { crestDb: '14' }],
      ['un niveau moyen réduit à un nombre', { mean: 60 }],
      ['un niveau moyen sans effort « fort »', { mean: { low: 54, medium: 60 } }],
      ['un identifiant qui n’est pas en kebab-case', { id: 'Voix Parlée' }],
      ['un libellé vide', { label: '' }],
      ['une clé inconnue', { color: 'bleu' }],
    ])('%s', (_description, change) => {
      expect(accepts(sourceProfileSchema, { ...firstProfile(), ...change })).toBe(false);
    });

    it.each(['id', 'label', 'kind', 'unit', 'mean', 'crestDb', 'assumptions'])(
      'le champ « %s » est obligatoire',
      (field) => {
        const profile = firstProfile();
        delete profile[field];
        expect(accepts(sourceProfileSchema, profile)).toBe(false);
      },
    );
  });
});

// ---------------------------------------------------------------------------------------------
// Réglages du moteur
// ---------------------------------------------------------------------------------------------

describe('réglages du moteur (engine-settings.json)', () => {
  // Valeurs du contrat (partie 2.2) : PRD, section 6, et réponses d'Hervé (D-028).
  //   alignement : -18 dBFS correspond à 0 dBu, donc 0 dBFS correspond à +18 dBu
  //   fenêtre cible numérique : -18 à -6 dBFS (PRD)
  //   fenêtre cible analogique : 0 à +9 dBu (réponse A)
  //   « trop faible » : crête sous -18 dBFS (réponse C)
  //   liaison asymétrique signalée au-delà de 6 m (réponse E)
  //   charge inférieure à 5 fois l'impédance de source (réponse F)
  //   loi en 1/r jusqu'à 0,05 m (réponse G)
  const EXPECTED: EngineSettings = {
    alignmentDbuAt0Dbfs: 18,
    targetPeakDbfs: { min: -18, max: -6 },
    targetPeakDbu: { min: 0, max: 9 },
    lowPeakBelowDbfs: -18,
    unbalancedMaxLengthM: 6,
    minLoadToSourceRatio: 5,
    minDistanceM: 0.05,
  };

  it('engineSettings porte les sept réglages du contrat, avec leurs valeurs', () => {
    const typed: EngineSettings = engineSettings;
    expect(typed).toStrictEqual(EXPECTED);
  });

  it('engineSettings est gelé', () => {
    expect(Object.isFrozen(engineSettings)).toBe(true);
    expect(Object.isFrozen(engineSettings.targetPeakDbfs)).toBe(true);
  });

  it('le fichier de données est validé par engineSettingsSchema', () => {
    expect(accepts(engineSettingsSchema, readJson('engine-settings.json'))).toBe(true);
  });

  // Contrat, partie 3 : « chacun avec sa provenance (prd, norme ou hypothese) ».
  it('chaque réglage du fichier porte sa provenance : prd, norme ou hypothese', () => {
    const provenances = valuesUnderKey(readJson('engine-settings.json'), 'provenance');
    expect(provenances).toHaveLength(Object.keys(EXPECTED).length);
    for (const provenance of provenances) {
      expect(['prd', 'norme', 'hypothese']).toContain(provenance);
    }
  });

  it('les réglages ne sont pas tous de la même provenance', () => {
    // La fenêtre cible numérique vient du PRD ; la distance minimale de 0,05 m est une
    // simplification du simulateur (réponse G).
    const provenances = valuesUnderKey(readJson('engine-settings.json'), 'provenance');
    expect(provenances).toContain('hypothese');
    expect(provenances.some((provenance) => provenance === 'prd' || provenance === 'norme')).toBe(
      true,
    );
  });

  it('engineSettingsSchema refuse une provenance hors liste', () => {
    const raw = readJson('engine-settings.json');
    const text = JSON.stringify(raw).replace(
      /"provenance":"(?:prd|norme|hypothese)"/,
      '"provenance":"rumeur"',
    );
    expect(text).toContain('"rumeur"');
    expect(accepts(engineSettingsSchema, JSON.parse(text) as unknown)).toBe(false);
  });

  it('engineSettingsSchema refuse un fichier vide ou une liste vide', () => {
    expect(accepts(engineSettingsSchema, {})).toBe(false);
    expect(accepts(engineSettingsSchema, [])).toBe(false);
  });
});

// ---------------------------------------------------------------------------------------------
// Catalogue assemblé
// ---------------------------------------------------------------------------------------------

describe('catalogue assemblé (export « catalog »)', () => {
  it('réunit les équipements, les câbles, les profils et les réglages du paquet', () => {
    expect(Object.keys(catalog).sort()).toEqual([
      'cables',
      'equipment',
      'settings',
      'sourceProfiles',
    ]);
    expect(catalog.equipment).toEqual(equipment);
    expect(catalog.cables).toEqual(cables);
    expect(catalog.sourceProfiles).toEqual(sourceProfiles);
    expect(catalog.settings).toEqual(engineSettings);
  });

  it('est prêt à passer au moteur : une installation vide donne un état vide', () => {
    const typed: Catalog = catalog;
    expect(evaluate(typed, emptyInstallation())).toStrictEqual({ ports: [], faults: [] });
  });

  it('survit à un aller-retour JSON (il voyage à chaque requête du Web Worker)', () => {
    expect(JSON.parse(JSON.stringify(catalog))).toEqual(catalog);
  });

  it('chaque équipement, posé seul, est calculé sans erreur et rend tous ses ports', () => {
    for (const item of catalog.equipment) {
      const installation = emptyInstallation({
        devices: [{ id: 'alone', def: item.id, params: {} }],
      });
      const state = evaluate(catalog, installation);
      expect(
        state.ports.map((port) => port.port),
        item.id,
      ).toEqual(item.ports.map((port) => port.id));
    }
  });

  it('chaque micro, placé à 1 m de chaque source acoustique, est calculé sans erreur', () => {
    const microphones = catalog.equipment.filter((item) =>
      item.generators.some((generator) => generator.kind === 'capsule'),
    );
    const acoustic = catalog.sourceProfiles.filter((profile) => profile.kind === 'acoustic');
    expect(microphones.length).toBeGreaterThan(0);
    expect(acoustic.length).toBeGreaterThan(0);
    for (const microphone of microphones) {
      for (const profile of acoustic) {
        for (const effort of EFFORTS) {
          const installation = emptyInstallation({
            devices: [{ id: 'mic', def: microphone.id, params: {} }],
            acousticSources: [{ id: 'source', profile: profile.id, effort }],
            placements: [{ source: 'source', microphone: 'mic', distanceM: 1 }],
          });
          expect(
            () => evaluate(catalog, installation),
            `${microphone.id}, ${profile.id}, ${effort}`,
          ).not.toThrow();
        }
      }
    }
  });
});

describe('cohérence interne des équipements du catalogue', () => {
  function portIds(item: EquipmentDef): string[] {
    return item.ports.map((port) => port.id);
  }

  function paramKind(item: EquipmentDef, id: string): string | undefined {
    return item.params.find((param) => param.id === id)?.kind;
  }

  it('les chemins internes relient des ports qui existent', () => {
    for (const item of equipment) {
      for (const path of item.paths) {
        expect(portIds(item), `${item.id} : départ « ${path.from} »`).toContain(path.from);
        expect(portIds(item), `${item.id} : arrivée « ${path.to} »`).toContain(path.to);
      }
    }
  });

  it('un transformateur ne figure que dans un chemin passif ; « transparent » aussi', () => {
    for (const item of equipment) {
      for (const path of item.paths) {
        if (path.stages.some((stage) => stage.kind === 'transformer')) {
          expect(path.coupling, `${item.id} : ${path.from} vers ${path.to}`).toBe('passive');
        }
        if (path.transparent !== undefined) {
          expect(path.coupling, `${item.id} : ${path.from} vers ${path.to}`).toBe('passive');
        }
      }
    }
  });

  it('les étages citent des paramètres qui existent et qui sont du bon genre', () => {
    for (const item of equipment) {
      for (const path of item.paths) {
        for (const stage of path.stages) {
          if (stage.kind === 'gain' && typeof stage.db === 'object') {
            expect(paramKind(item, stage.db.param), `${item.id} : gain`).toBe('number');
          }
          if (
            (stage.kind === 'pad' || stage.kind === 'mute' || stage.kind === 'polarity') &&
            stage.when !== undefined
          ) {
            expect(paramKind(item, stage.when.param), `${item.id} : ${stage.kind}`).toBe('boolean');
          }
        }
      }
    }
  });

  it('les générateurs citent un port qui existe ; une capsule a une sensibilité en mV/Pa', () => {
    for (const item of equipment) {
      for (const generator of item.generators) {
        const port = item.ports.find((candidate) => candidate.id === generator.port);
        expect(port, `${item.id} : port « ${generator.port} »`).toBeDefined();
        if (generator.kind === 'capsule') {
          expect(port?.sensitivity?.unit, item.id).toBe('mV/Pa');
          expect(port?.sensitivity?.value ?? 0, item.id).toBeGreaterThan(0);
        }
      }
    }
  });

  it('un générateur électrique cite un profil électrique du paquet et un paramètre de niveau de jeu', () => {
    for (const item of equipment) {
      for (const generator of item.generators) {
        if (generator.kind !== 'electric') {
          continue;
        }
        const profile = sourceProfiles.find((candidate) => candidate.id === generator.profile);
        expect(profile?.kind, `${item.id} : profil « ${generator.profile} »`).toBe('electric');
        const param = item.params.find((candidate) => candidate.id === generator.effortParam);
        expect(param?.kind, `${item.id} : paramètre « ${generator.effortParam} »`).toBe('enum');
        // Les choix du paramètre sont les trois efforts (D-021) ; la valeur par défaut en est un.
        expect((param?.options ?? []).map((option) => option.value).sort(), item.id).toEqual(
          [...EFFORTS].sort(),
        );
        expect(EFFORTS, item.id).toContain(param?.default);
      }
    }
  });

  it('une alimentation fantôme cite des ports qui existent et un paramètre booléen', () => {
    for (const item of equipment) {
      for (const supply of item.phantomSupplies) {
        expect(supply.ports.length, item.id).toBeGreaterThan(0);
        for (const port of supply.ports) {
          expect(portIds(item), `${item.id} : port « ${port} »`).toContain(port);
        }
        expect(paramKind(item, supply.when.param), item.id).toBe('boolean');
      }
    }
  });
});

// Contrat, partie 3 : « le catalogue du lot se limite à ce que les 50 cas et le banc d'essai
// utilisent (micros, DI passive et active, sources électriques, entrées et sorties génériques,
// splitter, câbles dont l'USB) ». Ces tests cherchent des formes, pas des valeurs.
describe('contenu du catalogue du lot (formes, pas valeurs)', () => {
  const hasTransformer = (item: EquipmentDef): boolean =>
    item.paths.some(
      (path) =>
        path.coupling === 'passive' && path.stages.some((stage) => stage.kind === 'transformer'),
    );

  it('au moins un micro (générateur « capsule ») de la famille « microphone »', () => {
    const microphones = equipment.filter((item) =>
      item.generators.some((generator) => generator.kind === 'capsule'),
    );
    expect(microphones.length).toBeGreaterThan(0);
    for (const microphone of microphones) {
      expect(microphone.family, microphone.id).toBe('microphone');
    }
  });

  it('au moins une source électrique (générateur « electric »)', () => {
    expect(
      equipment.some((item) => item.generators.some((generator) => generator.kind === 'electric')),
    ).toBe(true);
  });

  it('une boîte de direct passive : chemin passif non transparent, à transformateur', () => {
    expect(
      equipment.some((item) =>
        item.paths.some(
          (path) =>
            path.coupling === 'passive' &&
            path.transparent !== true &&
            path.stages.some((stage) => stage.kind === 'transformer'),
        ),
      ),
    ).toBe(true);
  });

  it('une boîte de direct active : sortie « phantom: required » au bout d’un chemin actif', () => {
    expect(
      equipment.some((item) =>
        item.paths.some(
          (path) =>
            path.coupling === 'active' &&
            item.ports.find((port) => port.id === path.to)?.phantom === 'required',
        ),
      ),
    ).toBe(true);
  });

  it('un splitter passif : une entrée servie par un fil et par un transformateur, transparents', () => {
    expect(
      equipment.some((item) => {
        const transparent = item.paths.filter(
          (path) => path.coupling === 'passive' && path.transparent === true,
        );
        return (
          hasTransformer(item) &&
          transparent.some((path) => path.stages.length === 0) &&
          transparent.some((path) => path.stages.some((stage) => stage.kind === 'transformer'))
        );
      }),
    ).toBe(true);
  });

  it('une entrée générique : chemin actif à gain réglable', () => {
    expect(
      equipment.some((item) =>
        item.paths.some(
          (path) =>
            path.coupling === 'active' &&
            path.stages.some((stage) => stage.kind === 'gain' && typeof stage.db === 'object'),
        ),
      ),
    ).toBe(true);
  });

  // D-024 : « le câble USB est ajouté à la liste des câbles ».
  it('un câble USB : ses deux extrémités sont des connecteurs USB', () => {
    const usbCables = cables.filter((cable) =>
      cable.ends.every((end) => USB_CONNECTORS.includes(end.connector)),
    );
    expect(usbCables.length).toBeGreaterThan(0);
    for (const cable of usbCables) {
      expect(cable.label.trim().length, cable.id).toBeGreaterThan(0);
    }
  });

  it('le câble XLR 3 points du lot L0 est toujours là', () => {
    const cable = cables.find((candidate) => candidate.id === 'xlr3-mf');
    expect(cable?.balanced).toBe(true);
    expect(cable?.ends.map((end) => end.connector)).toEqual(['xlr3', 'xlr3']);
  });
});

// ---------------------------------------------------------------------------------------------
// Schémas étendus (contrat, partie 2.2)
// ---------------------------------------------------------------------------------------------

describe('schémas étendus : ports et câbles', () => {
  it('portSchema accepte chaque besoin de 48 V, et aucun autre', () => {
    expect([...PHANTOM_NEEDS]).toEqual(['required', 'tolerated', 'danger']);
    for (const phantom of PHANTOM_NEEDS) {
      expect(accepts(portSchema, micPort({ phantom })), phantom).toBe(true);
    }
    expect(accepts(portSchema, micPort({ phantom: 'optional' }))).toBe(false);
    expect(accepts(portSchema, micPort({ phantom: true }))).toBe(false);
  });

  it('portSchema accepte toujours un port sans besoin de 48 V déclaré', () => {
    expect(accepts(portSchema, micPort())).toBe(true);
  });

  it.each(USB_CONNECTORS)('portSchema et cableSchema acceptent le connecteur %s', (connector) => {
    expect(
      accepts(portSchema, {
        id: 'usb',
        label: 'USB',
        connector,
        direction: 'bidir',
        signal: 'digital',
      }),
    ).toBe(true);
    expect(
      accepts(cableSchema, {
        id: 'test-usb',
        label: 'Câble USB de test',
        ends: [{ connector }, { connector }],
        balanced: false,
      }),
    ).toBe(true);
  });

  it('cableSchema accepte « invertsPolarity », vrai ou faux, et refuse un texte', () => {
    const cable = {
      id: 'test-crossed',
      label: 'Câble croisé de test',
      ends: [
        { connector: 'xlr3', gender: 'female' },
        { connector: 'xlr3', gender: 'male' },
      ],
      balanced: true,
    };
    expect(accepts(cableSchema, cable)).toBe(true);
    expect(accepts(cableSchema, { ...cable, invertsPolarity: true })).toBe(true);
    expect(accepts(cableSchema, { ...cable, invertsPolarity: false })).toBe(true);
    expect(accepts(cableSchema, { ...cable, invertsPolarity: 'oui' })).toBe(false);
  });
});

describe('schémas étendus : chemins, générateurs et alimentation fantôme', () => {
  it("equipmentSchema accepte les deux exemples écrits d'après le contrat", () => {
    expect(accepts(equipmentSchema, TEST_MIC)).toBe(true);
    expect(accepts(equipmentSchema, stageRig())).toBe(true);
  });

  it.each(['paths', 'generators', 'phantomSupplies'])(
    'le champ « %s » est obligatoire (un tableau vide est admis)',
    (field) => {
      const missing = stageRig();
      delete missing[field];
      expect(accepts(equipmentSchema, missing)).toBe(false);
      expect(accepts(equipmentSchema, stageRig({ [field]: [] }))).toBe(true);
    },
  );

  it.each([
    ['inversion de polarité permanente', [{ kind: 'polarity' }]],
    ['inversion de polarité commandée', [{ kind: 'polarity', when: { param: 'polarity' } }]],
    ['coupure commandée', [{ kind: 'mute', when: { param: 'mute' } }]],
    ['aucun étage', []],
  ])('un chemin actif accepte : %s', (_description, stages) => {
    expect(accepts(equipmentSchema, withPath({ ...BASE_PATH, stages }))).toBe(true);
  });

  it('un chemin passif accepte « transparent », vrai ou faux', () => {
    const passive = { ...BASE_PATH, coupling: 'passive' };
    expect(accepts(equipmentSchema, withPath(passive))).toBe(true);
    expect(accepts(equipmentSchema, withPath({ ...passive, transparent: true }))).toBe(true);
    expect(accepts(equipmentSchema, withPath({ ...passive, transparent: false }))).toBe(true);
  });

  it('les étages de conversion « adc » et « dac » sont acceptés', () => {
    const digital = (id: string, direction: string): JsonObject => ({
      id,
      label: id === 'in' ? 'Entrée numérique' : 'Sortie numérique',
      connector: 'bnc',
      direction,
      signal: 'digital',
    });
    const base = stageRig();
    const [analogIn, analogOut] = base.ports as [JsonObject, JsonObject];
    expect(
      accepts(equipmentSchema, {
        ...base,
        ports: [analogIn, digital('out', 'out')],
        paths: [{ ...BASE_PATH, stages: [{ kind: 'adc' }] }],
      }),
    ).toBe(true);
    expect(
      accepts(equipmentSchema, {
        ...base,
        ports: [digital('in', 'in'), analogOut],
        paths: [{ ...BASE_PATH, stages: [{ kind: 'dac' }] }],
        phantomSupplies: [],
      }),
    ).toBe(true);
  });

  it.each([
    ['un couplage hors liste', { ...BASE_PATH, coupling: 'optical' }],
    ['un chemin sans étages', { from: 'in', to: 'out', coupling: 'active' }],
    ['un chemin sans port de départ', { to: 'out', coupling: 'active', stages: [] }],
    ['un chemin sans port d’arrivée', { from: 'in', coupling: 'active', stages: [] }],
    ['une clé inconnue dans un chemin', { ...BASE_PATH, latencyMs: 2 }],
    ['« transparent » qui est un texte', { ...BASE_PATH, coupling: 'passive', transparent: 'oui' }],
    ['un étage de genre inconnu', { ...BASE_PATH, stages: [{ kind: 'reverb' }] }],
    ['un étage sans genre', { ...BASE_PATH, stages: [{ db: 6 }] }],
    ['un gain sans valeur', { ...BASE_PATH, stages: [{ kind: 'gain' }] }],
    ['un gain dont la valeur est un texte', { ...BASE_PATH, stages: [{ kind: 'gain', db: '6' }] }],
    [
      'un atténuateur sans paramètre de commande',
      { ...BASE_PATH, stages: [{ kind: 'pad', db: 20 }] },
    ],
    ['une coupure sans paramètre de commande', { ...BASE_PATH, stages: [{ kind: 'mute' }] }],
    [
      'un transformateur sans rapport',
      { ...BASE_PATH, coupling: 'passive', stages: [{ kind: 'transformer' }] },
    ],
    [
      'une référence de paramètre mal formée',
      { ...BASE_PATH, stages: [{ kind: 'mute', when: 'mute' }] },
    ],
    [
      'une clé inconnue dans un étage',
      { ...BASE_PATH, stages: [{ kind: 'polarity', color: 'bleu' }] },
    ],
  ])('equipmentSchema refuse %s', (_description, path) => {
    expect(accepts(equipmentSchema, withPath(path))).toBe(false);
  });

  it.each([
    ['un générateur de genre inconnu', [{ kind: 'laser', port: 'out' }]],
    ['un générateur sans port', [{ kind: 'capsule' }]],
    ['un générateur électrique sans profil', [{ kind: 'electric', port: 'out', effortParam: 'x' }]],
    [
      'un générateur électrique sans paramètre de niveau de jeu',
      [{ kind: 'electric', port: 'out', profile: 'x' }],
    ],
    ['une clé inconnue dans un générateur', [{ kind: 'capsule', port: 'out', color: 'bleu' }]],
  ])('equipmentSchema refuse %s', (_description, generators) => {
    expect(accepts(equipmentSchema, stageRig({ generators }))).toBe(false);
  });

  it.each([
    ['une alimentation fantôme sans paramètre de commande', [{ ports: ['in'] }]],
    ['une alimentation fantôme sans ports', [{ when: { param: 'phantom' } }]],
    ['des ports qui ne sont pas une liste', [{ ports: 'in', when: { param: 'phantom' } }]],
    [
      'une clé inconnue dans une alimentation fantôme',
      [{ ports: ['in'], when: { param: 'phantom' }, volts: 48 }],
    ],
  ])('equipmentSchema refuse %s', (_description, phantomSupplies) => {
    expect(accepts(equipmentSchema, stageRig({ phantomSupplies }))).toBe(false);
  });

  it('les équipements du paquet sont conformes au type du moteur, champs du lot L1 compris', () => {
    const typed: readonly EquipmentDef[] = equipment;
    for (const item of typed) {
      expect(Array.isArray(item.paths), item.id).toBe(true);
      expect(Array.isArray(item.generators), item.id).toBe(true);
      expect(Array.isArray(item.phantomSupplies), item.id).toBe(true);
      expect(accepts(equipmentSchema, item), item.id).toBe(true);
    }
  });
});

// ---------------------------------------------------------------------------------------------
// Règle D-012
// ---------------------------------------------------------------------------------------------

// Contrat, partie 3 : « dans un équipement ou un profil, toute valeur chiffrée technique (niveau,
// impédance, sensibilité, rapport, gain, SPL maximal) est soit couverte par une entrée de
// assumptions dont le path la désigne, soit rattachée à une valeur de référence du PRD. Un
// fichier qui contient une valeur sans l'un ni l'autre est refusé. »
describe('règle D-012 : aucune valeur chiffrée sans hypothèse ni valeur de référence', () => {
  // Valeurs de test, sans rapport avec un appareil réel.
  const NUMERIC_PORT_FIELDS: [string, unknown][] = [
    ['impedanceOhm', 200],
    ['nominalLevel', { value: -50, unit: 'dBu' }],
    ['maxLevel', { value: 10, unit: 'dBu' }],
  ];

  it('un équipement dont chaque valeur chiffrée est couverte par une hypothèse est accepté', () => {
    expect(accepts(equipmentSchema, TEST_MIC)).toBe(true);
  });

  it('un équipement sans aucune valeur chiffrée est accepté sans hypothèse', () => {
    expect(accepts(equipmentSchema, stageRig({ assumptions: [] }))).toBe(true);
  });

  it('une sensibilité sans hypothèse est refusée', () => {
    expect(accepts(equipmentSchema, { ...TEST_MIC, assumptions: [] })).toBe(false);
  });

  it.each(NUMERIC_PORT_FIELDS)(
    'un port qui gagne le champ « %s » sans hypothèse est refusé',
    (field, value) => {
      expect(accepts(equipmentSchema, { ...TEST_MIC, ports: [micPort({ [field]: value })] })).toBe(
        false,
      );
    },
  );

  it.each(NUMERIC_PORT_FIELDS)(
    'le même port est accepté quand une hypothèse désigne « ports.out.%s »',
    (field, value) => {
      expect(
        accepts(equipmentSchema, {
          ...TEST_MIC,
          ports: [micPort({ [field]: value })],
          assumptions: [
            { path: 'ports.out.sensitivity', note: 'Valeur de test.' },
            { path: `ports.out.${field}`, note: 'Valeur de test.' },
          ],
        }),
      ).toBe(true);
    },
  );

  it("une hypothèse sur un autre champ ne couvre pas la valeur : l'équipement reste refusé", () => {
    expect(
      accepts(equipmentSchema, {
        ...TEST_MIC,
        ports: [micPort({ impedanceOhm: 200 })],
        assumptions: [
          { path: 'ports.out.sensitivity', note: 'Valeur de test.' },
          { path: 'ports.out.balanced', note: 'Ne couvre pas l’impédance.' },
        ],
      }),
    ).toBe(false);
  });

  it('une valeur chiffrée sur un second port doit être couverte elle aussi', () => {
    const second = {
      id: 'aux',
      label: 'Sortie auxiliaire',
      connector: 'jack635-ts',
      direction: 'out',
      signal: 'line',
      balanced: false,
      impedanceOhm: 600,
    };
    const item = { ...TEST_MIC, ports: [micPort(), second] };
    expect(accepts(equipmentSchema, item)).toBe(false);
    expect(
      accepts(equipmentSchema, {
        ...item,
        assumptions: [
          { path: 'ports.out.sensitivity', note: 'Valeur de test.' },
          { path: 'ports.aux.impedanceOhm', note: 'Valeur de test.' },
        ],
      }),
    ).toBe(true);
  });

  it('chaque équipement du paquet qui déclare des hypothèses est refusé une fois ses hypothèses retirées', () => {
    const withAssumptions = equipment.filter((item) => item.assumptions.length > 0);
    expect(withAssumptions.length).toBeGreaterThan(0);
    for (const item of withAssumptions) {
      expect(accepts(equipmentSchema, { ...clone(item), assumptions: [] }), item.id).toBe(false);
    }
  });

  it("dans le paquet, retirer l'hypothèse qui désigne une valeur chiffrée d'un port fait refuser l'équipement", () => {
    const portValue = /^ports\.[a-z0-9-]+\.(?:impedanceOhm|nominalLevel|maxLevel|sensitivity)$/;
    let tried = 0;
    for (const item of equipment) {
      item.assumptions.forEach((assumption, index) => {
        if (!portValue.test(assumption.path)) {
          return;
        }
        tried += 1;
        const copy = clone(item);
        copy.assumptions.splice(index, 1);
        expect(accepts(equipmentSchema, copy), `${item.id} sans « ${assumption.path} »`).toBe(
          false,
        );
      });
    }
    expect(tried).toBeGreaterThan(0);
  });

  it('un profil de source sans hypothèse est refusé', () => {
    expect(sourceProfiles.length).toBeGreaterThan(0);
    for (const profile of sourceProfiles) {
      expect(accepts(sourceProfileSchema, clone(profile)), profile.id).toBe(true);
      if (profile.assumptions.length > 0) {
        expect(
          accepts(sourceProfileSchema, { ...clone(profile), assumptions: [] }),
          profile.id,
        ).toBe(false);
      }
    }
    // Les niveaux des sources n'ont pas de source officielle (L1-hypotheses.md, parties 1 et 2) :
    // les profils déclarent donc des hypothèses.
    expect(sourceProfiles.some((profile) => profile.assumptions.length > 0)).toBe(true);
  });

  it('une hypothèse de profil dont le chemin ne désigne aucun champ est refusée', () => {
    const profile = sourceProfiles[0];
    if (profile === undefined) {
      throw new Error('aucun profil de source dans le paquet de contenu');
    }
    const copy = clone(profile);
    copy.assumptions.push({ path: 'champ.inexistant', note: 'Chemin sans objet.' });
    expect(accepts(sourceProfileSchema, copy)).toBe(false);
  });
});

// ---------------------------------------------------------------------------------------------
// Rédaction (D-029)
// ---------------------------------------------------------------------------------------------

describe('rédaction « correspond à » entre analogique et numérique (D-029)', () => {
  const jsonFiles = readdirSync(dataDir).filter((file) => file.endsWith('.json'));

  it('le détecteur du test reconnaît les écritures interdites et laisse passer la bonne', () => {
    expect(forbiddenEqualitiesIn('-18 dBFS = 0 dBu (signal sinusoïdal de 1 kHz)')).not.toEqual([]);
    expect(forbiddenEqualitiesIn('0 dBu = -18 dBFS')).not.toEqual([]);
    expect(forbiddenEqualitiesIn('-18 dBFS=0 dBu')).not.toEqual([]);
    expect(
      forbiddenEqualitiesIn('-18 dBFS correspond à 0 dBu (signal sinusoïdal de 1 kHz)'),
    ).toEqual([]);
  });

  it('les trois nouveaux fichiers de données existent', () => {
    for (const file of ['source-profiles.json', 'engine-settings.json', 'reference-cases.json']) {
      expect(jsonFiles, file).toContain(file);
    }
  });

  it.each(jsonFiles)(
    '%s : aucun signe « = » entre un niveau numérique et un niveau analogique',
    (file) => {
      expect(forbiddenEqualitiesIn(readFileSync(join(dataDir, file), 'utf8'))).toEqual([]);
    },
  );

  it('aucune donnée exportée ne porte une écriture interdite', () => {
    const exported = JSON.stringify([
      referenceValues,
      exerciseLevels,
      modules,
      consoleRanges,
      faults,
      equipment,
      cables,
      sourceProfiles,
      engineSettings,
      referenceCases,
    ]);
    expect(forbiddenEqualitiesIn(exported)).toEqual([]);
  });

  it('le texte de la valeur de référence « alignment-level » est celui de D-029', () => {
    const entry = referenceValues.find((candidate) => candidate.id === 'alignment-level');
    expect(entry?.text).toBe('-18 dBFS correspond à 0 dBu (signal sinusoïdal de 1 kHz)');
  });
});
