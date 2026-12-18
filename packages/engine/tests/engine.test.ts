// Tests d'acceptation du lot L0 pour le paquet @labo-sono/engine.
// Écrits avant le code, à partir du contrat du lot L0 (paragraphe 1) et du PRD (sections 4, 6 et 10).
// Ils ne visent que les exports publics du paquet, plus trois règles d'architecture lues dans les
// fichiers du paquet (pas de DOM, pas de dépendance, aucun import hors du moteur).
import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import {
  CONNECTOR_GENDERS,
  CONNECTORS,
  ENGINE_VERSION,
  EQUIPMENT_FAMILIES,
  LEVEL_UNITS,
  PORT_DIRECTIONS,
  PROVENANCES,
  SENSITIVITY_UNITS,
  SIGNAL_KINDS,
  handleRequest,
} from '@labo-sono/engine';
import type {
  Assumption,
  CableDef,
  CableEnd,
  Connector,
  ConnectorGender,
  EngineRequest,
  EngineResponse,
  EquipmentDef,
  EquipmentFamily,
  Level,
  LevelUnit,
  ParamDef,
  PortDef,
  PortDirection,
  Provenance,
  Sensitivity,
  SensitivityUnit,
  SignalKind,
} from '@labo-sono/engine';

const packageDir = fileURLToPath(new URL('..', import.meta.url));

function readJson(relativePath: string): unknown {
  return JSON.parse(readFileSync(join(packageDir, relativePath), 'utf8'));
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function asRecord(value: unknown, what: string): Record<string, unknown> {
  if (!isRecord(value)) {
    throw new Error(`${what} : un objet JSON est attendu`);
  }
  return value;
}

// Fichiers TypeScript du moteur, sous-dossiers compris. Les tests unitaires rangés à côté du code
// (*.test.ts) importent Vitest : ils ne font pas partie du moteur livré et sont écartés.
function listSourceFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) {
      return listSourceFiles(full);
    }
    return entry.name.endsWith('.ts') && !entry.name.endsWith('.test.ts') ? [full] : [];
  });
}

const packageJson = asRecord(readJson('package.json'), 'package.json');

// Mots anglais qui trahissent un message d'erreur non traduit. Simple garde-fou : le contrat demande
// un message en français, ce qu'un test ne peut pas prouver entièrement.
const ENGLISH_ERROR_WORDS =
  /\b(invalid|unknown|request|requests|expected|missing|unsupported|must|should|cannot|not)\b/i;

describe('version du moteur', () => {
  it('ENGINE_VERSION est égal à la version du package.json du paquet', () => {
    expect(typeof ENGINE_VERSION).toBe('string');
    expect(ENGINE_VERSION).toBe(packageJson.version);
  });

  it('ENGINE_VERSION a la forme majeur.mineur.correctif', () => {
    expect(ENGINE_VERSION).toMatch(/^\d+\.\d+\.\d+$/);
  });
});

describe('listes de constantes du domaine (PRD, section 4)', () => {
  // Test retouché au lot L1 : le contrat du lot L1 (partie 2.1, D-024) ajoute trois connecteurs USB
  // « à la fin », sans changer l'ordre existant. La liste du lot L0 (11 connecteurs) reste en tête.
  it('CONNECTORS reprend les 11 connecteurs des câbles du PRD, puis les 3 connecteurs USB (D-024)', () => {
    // PRD, section 4 : XLR 3 points, jack 6,35 TRS et TS, mini-jack 3,5, RCA, speakON NL2 et NL4,
    // RJ45 et etherCON, BNC, multipaire. D-024 : câble USB ajouté à la liste des câbles.
    expect(CONNECTORS).toEqual([
      'xlr3',
      'jack635-trs',
      'jack635-ts',
      'minijack35',
      'rca',
      'speakon-nl2',
      'speakon-nl4',
      'rj45',
      'ethercon',
      'bnc',
      'multipin',
      'usb-a',
      'usb-b',
      'usb-c',
    ]);
  });

  it('CONNECTOR_GENDERS distingue mâle et femelle', () => {
    expect(CONNECTOR_GENDERS).toEqual(['male', 'female']);
  });

  it('PORT_DIRECTIONS reprend les trois sens du PRD : entrée, sortie, bidirectionnel', () => {
    expect(PORT_DIRECTIONS).toEqual(['in', 'out', 'bidir']);
  });

  it('SIGNAL_KINDS reprend les 8 natures de signal du PRD', () => {
    // PRD, section 4 : micro, ligne, instrument, HP, numérique, réseau, alimentation fantôme, horloge.
    expect(SIGNAL_KINDS).toEqual([
      'mic',
      'line',
      'instrument',
      'speaker',
      'digital',
      'network',
      'phantom',
      'clock',
    ]);
  });

  it('LEVEL_UNITS reprend les trois unités de niveau du PRD', () => {
    expect(LEVEL_UNITS).toEqual(['dBu', 'dBV', 'dBFS']);
  });

  it('SENSITIVITY_UNITS reprend les deux unités de sensibilité du PRD', () => {
    // PRD, section 4 : sensibilité des micros en mV/Pa, des enceintes en dB SPL 1 W / 1 m.
    expect(SENSITIVITY_UNITS).toEqual(['mV/Pa', 'dB SPL (1 W, 1 m)']);
  });

  it('EQUIPMENT_FAMILIES reprend les 9 familles du PRD', () => {
    // PRD, section 4 : Micros, HF, Sources, Transport, Consoles, Traitements externes, Diffusion,
    // Écoute, Enregistrement.
    expect(EQUIPMENT_FAMILIES).toEqual([
      'microphone',
      'wireless',
      'source',
      'transport',
      'console',
      'processing',
      'loudspeaker',
      'monitoring',
      'recording',
    ]);
  });

  it('PROVENANCES distingue les valeurs sourcées des hypothèses du simulateur', () => {
    expect(PROVENANCES).toEqual(['norme', 'reglementation', 'definition', 'prd', 'hypothese']);
  });

  it('aucune liste ne contient de doublon', () => {
    const lists: readonly (readonly string[])[] = [
      CONNECTORS,
      CONNECTOR_GENDERS,
      PORT_DIRECTIONS,
      SIGNAL_KINDS,
      LEVEL_UNITS,
      SENSITIVITY_UNITS,
      EQUIPMENT_FAMILIES,
      PROVENANCES,
    ];
    for (const list of lists) {
      expect(Array.isArray(list)).toBe(true);
      expect(new Set(list).size).toBe(list.length);
    }
  });
});

describe('types du domaine', () => {
  // Ces objets sont contrôlés à la compilation contre les types exportés par le moteur.
  // À l'exécution, le test vérifie seulement qu'ils n'utilisent que des valeurs des listes.
  it("les types décrivent le micro et le câble d'exemple du contrat", () => {
    const connector: Connector = 'xlr3';
    const gender: ConnectorGender = 'male';
    const direction: PortDirection = 'out';
    const signal: SignalKind = 'mic';
    const levelUnit: LevelUnit = 'dBu';
    const sensitivityUnit: SensitivityUnit = 'mV/Pa';
    const family: EquipmentFamily = 'microphone';
    const provenance: Provenance = 'hypothese';

    const nominalLevel: Level = { value: 4, unit: levelUnit };
    const sensitivity: Sensitivity = { value: 2, unit: sensitivityUnit };
    const assumption: Assumption = {
      path: 'ports.out.sensitivity',
      note: "Valeur d'exemple du PRD, section 6.",
    };
    const port: PortDef = {
      id: 'out',
      label: 'Sortie',
      connector,
      gender,
      direction,
      signal,
      balanced: true,
      sensitivity,
    };
    const linePort: PortDef = {
      id: 'line-in',
      label: 'Entrée ligne',
      connector: 'jack635-trs',
      direction: 'in',
      signal: 'line',
      nominalLevel,
      maxLevel: { value: 24, unit: 'dBu' },
      impedanceOhm: 10000,
      powerW: 0,
    };
    const params: ParamDef[] = [
      { id: 'phantom', label: '48 V', kind: 'boolean', default: false },
      {
        id: 'gain',
        label: 'Gain',
        kind: 'number',
        default: 0,
        min: 0,
        max: 60,
        step: 1,
        unit: 'dB',
      },
      {
        id: 'clock',
        label: 'Horloge',
        kind: 'enum',
        default: 'internal',
        options: [{ value: 'internal', label: 'Interne' }],
      },
    ];
    const equipment: EquipmentDef = {
      id: 'mic-dynamic-vocal',
      family,
      label: 'Micro dynamique chant',
      ports: [port, linePort],
      params,
      behavior: 'microphone',
      // Champs ajoutés par le contrat du lot L1 (partie 2.2), obligatoires, tableaux vides admis.
      paths: [],
      generators: [],
      phantomSupplies: [],
      assumptions: [assumption],
    };
    const femaleEnd: CableEnd = { connector: 'xlr3', gender: 'female' };
    const maleEnd: CableEnd = { connector: 'xlr3', gender: 'male' };
    // Lot L2 (contrat du lot L2, parties 2.2 et 7.2) : un câble porte la liste de ses longueurs.
    const cable: CableDef = {
      id: 'xlr3-mf',
      label: 'Câble XLR 3 points',
      ends: [femaleEnd, maleEnd],
      balanced: true,
      lengthsM: [1, 2.5, 5, 10, 15, 20, 30],
    };

    expect(EQUIPMENT_FAMILIES).toContain(equipment.family);
    expect(PROVENANCES).toContain(provenance);
    for (const p of equipment.ports) {
      expect(CONNECTORS).toContain(p.connector);
      expect(PORT_DIRECTIONS).toContain(p.direction);
      expect(SIGNAL_KINDS).toContain(p.signal);
    }
    expect(CONNECTOR_GENDERS).toContain(port.gender);
    expect(LEVEL_UNITS).toContain(nominalLevel.unit);
    expect(SENSITIVITY_UNITS).toContain(sensitivity.unit);
    for (const end of cable.ends) {
      expect(CONNECTORS).toContain(end.connector);
      expect(CONNECTOR_GENDERS).toContain(end.gender);
    }
  });
});

describe('handleRequest : requête ping', () => {
  it('répond pong avec la version du moteur', () => {
    const request: EngineRequest = { id: 7, type: 'ping' };
    const response: EngineResponse = handleRequest(request);
    expect(response).toStrictEqual({ id: 7, type: 'pong', engineVersion: ENGINE_VERSION });
  });

  it("reprend l'identifiant de la requête, y compris 0 et les valeurs négatives", () => {
    for (const id of [0, 1, 42, -3, 2.5, 1_000_000]) {
      expect(handleRequest({ id, type: 'ping' })).toStrictEqual({
        id,
        type: 'pong',
        engineVersion: ENGINE_VERSION,
      });
    }
  });

  it('est déterministe : deux appels identiques donnent des résultats égaux', () => {
    const first = handleRequest({ id: 12, type: 'ping' });
    const second = handleRequest({ id: 12, type: 'ping' });
    expect(second).toEqual(first);

    const firstError = handleRequest({ id: 12, type: 'inexistant' });
    const secondError = handleRequest({ id: 12, type: 'inexistant' });
    expect(secondError).toEqual(firstError);
  });

  it("ne garde pas d'état d'un appel à l'autre", () => {
    const before = handleRequest({ id: 1, type: 'ping' });
    handleRequest(null);
    handleRequest({ id: 99, type: 'inexistant' });
    handleRequest({ id: 2, type: 'ping' });
    expect(handleRequest({ id: 1, type: 'ping' })).toEqual(before);
  });
});

describe('handleRequest : requêtes invalides', () => {
  // [description, requête, identifiant attendu dans la réponse]
  const invalidRequests: [string, unknown, number][] = [
    ['null', null, -1],
    ['undefined', undefined, -1],
    ['un nombre', 42, -1],
    ['une chaîne', 'ping', -1],
    ['un booléen', true, -1],
    ['un tableau vide', [], -1],
    ['un tableau', [7, 'ping'], -1],
    ['une fonction', () => 'ping', -1],
    ['un objet vide', {}, -1],
    ['un ping sans identifiant', { type: 'ping' }, -1],
    ['un identifiant en chaîne', { id: '7', type: 'ping' }, -1],
    ['un identifiant null', { id: null, type: 'ping' }, -1],
    ['un identifiant booléen', { id: true, type: 'ping' }, -1],
    ['un identifiant objet', { id: { value: 7 }, type: 'ping' }, -1],
    ['un type inconnu', { id: 3, type: 'inexistant' }, 3],
    ["un type inconnu avec l'identifiant 0", { id: 0, type: 'inexistant' }, 0],
    ['un type absent', { id: 5 }, 5],
    ['un type non textuel', { id: 6, type: 42 }, 6],
    ['un type null', { id: 8, type: null }, 8],
    ['un type en majuscules', { id: 9, type: 'PING' }, 9],
    ['un type inconnu sans identifiant', { type: 'inexistant' }, -1],
  ];

  it.each(invalidRequests)(
    "%s : renvoie une erreur sans lever d'exception",
    (_description, request, expectedId) => {
      expect(() => handleRequest(request)).not.toThrow();

      const response = handleRequest(request);
      expect(response.type).toBe('error');
      expect(response.id).toBe(expectedId);
      expect(Object.keys(response).sort()).toEqual(['id', 'message', 'type']);
    },
  );

  it.each(invalidRequests)("%s : le message d'erreur est un texte non vide", (_d, request) => {
    const response = handleRequest(request);
    if (response.type !== 'error') {
      throw new Error(`réponse inattendue : ${JSON.stringify(response)}`);
    }
    expect(typeof response.message).toBe('string');
    expect(response.message.trim().length).toBeGreaterThan(0);
  });

  it.each(invalidRequests)("%s : le message d'erreur n'est pas en anglais", (_d, request) => {
    const response = handleRequest(request);
    if (response.type !== 'error') {
      throw new Error(`réponse inattendue : ${JSON.stringify(response)}`);
    }
    expect(response.message).not.toMatch(ENGLISH_ERROR_WORDS);
  });
});

describe('handleRequest : réponse sérialisable', () => {
  const requests: [string, unknown][] = [
    ['un ping', { id: 7, type: 'ping' }],
    ['un type inconnu', { id: 3, type: 'inexistant' }],
    ['null', null],
    ['undefined', undefined],
    ['une chaîne', 'ping'],
    ['un objet vide', {}],
    ['un identifiant en chaîne', { id: '7', type: 'ping' }],
    // Identifiants numériques que JSON ne sait pas écrire. Le contrat ne dit pas quelle réponse
    // leur donner ; il garantit seulement qu'elle existe, sans exception, et qu'elle est sérialisable.
    ['un identifiant NaN', { id: Number.NaN, type: 'ping' }],
    ['un identifiant infini', { id: Number.POSITIVE_INFINITY, type: 'ping' }],
  ];

  it.each(requests)('%s : la réponse survit à un aller-retour JSON', (_description, request) => {
    expect(() => handleRequest(request)).not.toThrow();

    const response = handleRequest(request);
    expect(response).toBeDefined();
    expect(JSON.parse(JSON.stringify(response))).toEqual(response);
  });
});

describe('architecture : TypeScript pur, sans DOM et sans dépendance (PRD, section 10)', () => {
  const tsconfig = asRecord(readJson('tsconfig.json'), 'tsconfig.json');
  const compilerOptions = asRecord(tsconfig.compilerOptions, 'tsconfig.json, compilerOptions');

  it('tsconfig.json déclare ses bibliothèques, sans DOM ni WebWorker', () => {
    // Sans liste « lib », TypeScript ajoute la bibliothèque DOM par défaut : la liste doit exister.
    const lib = compilerOptions.lib;
    expect(Array.isArray(lib)).toBe(true);
    const names = (lib as unknown[]).map((name) => String(name).toLowerCase());
    expect(names.length).toBeGreaterThan(0);
    expect(names.filter((name) => name.startsWith('dom'))).toEqual([]);
    expect(names.filter((name) => name.startsWith('webworker'))).toEqual([]);
  });

  it("tsconfig.json ne charge aucun type d'environnement (types vide)", () => {
    expect(compilerOptions.types).toEqual([]);
  });

  it("package.json ne déclare aucune dépendance d'exécution", () => {
    for (const field of ['dependencies', 'peerDependencies', 'optionalDependencies']) {
      const declared = packageJson[field];
      const names = declared === undefined ? [] : Object.keys(asRecord(declared, field));
      expect(names, field).toEqual([]);
    }
  });

  it("le point d'entrée du paquet est src/index.ts", () => {
    expect(packageJson.name).toBe('@labo-sono/engine');
    expect(asRecord(packageJson.exports, 'exports')['.']).toBe('./src/index.ts');
  });

  it("aucun fichier du moteur n'importe un module extérieur au moteur", () => {
    const srcDir = join(packageDir, 'src');
    const files = listSourceFiles(srcDir);
    expect(files.length).toBeGreaterThan(0);

    // Forme « from '...' », « import '...' » ou « import('...') ».
    const importPattern = /\b(?:from|import)\s*\(?\s*['"]([^'"\n]+)['"]/g;
    const violations: string[] = [];
    for (const file of files) {
      const source = readFileSync(file, 'utf8');
      for (const match of source.matchAll(importPattern)) {
        const specifier = match[1] ?? '';
        const isRelative = specifier.startsWith('./') || specifier.startsWith('../');
        const target = resolve(dirname(file), specifier);
        const staysInside = target === srcDir || target.startsWith(srcDir + sep);
        if (!isRelative || !staysInside) {
          violations.push(`${file} importe « ${specifier} »`);
        }
      }
    }
    expect(violations).toEqual([]);
  });
});
