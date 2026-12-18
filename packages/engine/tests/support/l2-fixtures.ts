// Catalogue, plans et outils de test du lot L2 (Plateau).
//
// Comme au lot L1, les tests d'acceptation du moteur ne dépendent pas du catalogue réel : ils
// construisent ici de petits appareils dont chaque valeur est choisie pour le calcul à la main.
// Ces valeurs sont des DONNÉES DE TEST : elles ne décrivent aucun appareil réel.
//
// Tout est écrit d'après le contrat du lot L2 (docs/lots/L2-contrat.md, partie 2), avant le code.
// Tant que le moteur ne publie pas ces exports, les fonctions importées valent « undefined » : chaque
// test échoue alors de lui-même, à son premier appel.
import { expect } from 'vitest';
import { applyAction, evaluate } from '@labo-sono/engine';
import type {
  Action,
  ActionRejection,
  ActionResult,
  CableDef,
  Catalog,
  EngineSettings,
  EquipmentDef,
  InstallationState,
  PlanDef,
  Point,
  PortDef,
  ProjectDocument,
  SignalKind,
} from '@labo-sono/engine';
import {
  ENGLISH_WORDS,
  SETTINGS,
  acousticProfile,
  activeStage,
  adConverter,
  electricProfile,
  electricSource,
  microphone,
  passiveDi,
  preamp,
  splitter,
} from './l1-fixtures';

// Motifs de refus d'une action, recopiés du contrat (partie 2.1), dans l'ordre ; « invalid-document »
// est ajouté à la fin par la partie 8, point 3.
export const EXPECTED_REJECTIONS = [
  'unknown-reference',
  'connector-mismatch',
  'gender-mismatch',
  'port-occupied',
  'no-cable-fits',
  'cable-too-short',
  'link-too-short',
  'out-of-plan',
  'invalid-value',
  'not-a-microphone',
  'invalid-document',
] as const;

// Tiret cadratin et demi-cadratin : interdits dans les textes (CLAUDE.md, « Texte »).
export const LONG_DASHES = /[\u2013\u2014]/;

// ---------------------------------------------------------------------------------------------
// Plans
// ---------------------------------------------------------------------------------------------

// Plan de test : 20 m sur 12 m. Les positions des tests tombent sur la grille de 0,25 m.
export const HALL: PlanDef = {
  id: 'hall',
  label: 'Salle de test',
  widthM: 20,
  depthM: 12,
  zones: [
    { id: 'stage', label: 'Scène', kind: 'stage', xM: 0, yM: 0, widthM: 20, depthM: 4 },
    { id: 'audience', label: 'Salle', kind: 'audience', xM: 0, yM: 4, widthM: 20, depthM: 6 },
    { id: 'control', label: 'Régie', kind: 'control', xM: 8, yM: 10, widthM: 4, depthM: 2 },
  ],
};

// Second plan, plus petit : 8 m sur 6 m.
export const CLUB: PlanDef = {
  id: 'club',
  label: 'Petit plan de test',
  widthM: 8,
  depthM: 6,
  zones: [{ id: 'stage', label: 'Scène', kind: 'stage', xM: 0, yM: 0, widthM: 8, depthM: 2 }],
};

// ---------------------------------------------------------------------------------------------
// Câbles (avec leurs longueurs, contrat, partie 2.2)
// ---------------------------------------------------------------------------------------------

const XLR_ENDS: CableDef['ends'] = [
  { connector: 'xlr3', gender: 'female' },
  { connector: 'xlr3', gender: 'male' },
];

export const L2_XLR: CableDef = {
  id: 'xlr',
  label: 'Câble XLR de test',
  ends: XLR_ENDS,
  balanced: true,
  lengthsM: [1, 2.5, 5, 10, 20],
};
export const L2_XLR_CROSSED: CableDef = {
  id: 'xlr-crossed',
  label: 'Câble XLR croisé de test',
  ends: XLR_ENDS,
  balanced: true,
  invertsPolarity: true,
  lengthsM: [1, 5],
};
export const L2_JACK: CableDef = {
  id: 'jack-ts',
  label: 'Câble jack asymétrique de test',
  ends: [{ connector: 'jack635-ts' }, { connector: 'jack635-ts' }],
  balanced: false,
  lengthsM: [1.5, 3, 6, 9],
};
export const L2_NL2: CableDef = {
  id: 'nl2',
  label: "Câble d'enceinte 2 points de test",
  ends: [{ connector: 'speakon-nl2' }, { connector: 'speakon-nl2' }],
  balanced: false,
  lengthsM: [1.5, 3, 5, 10, 20],
};
export const L2_NL4: CableDef = {
  id: 'nl4',
  label: "Câble d'enceinte 4 points de test",
  ends: [{ connector: 'speakon-nl4' }, { connector: 'speakon-nl4' }],
  balanced: false,
  lengthsM: [5, 10, 20],
};
export const L2_BNC: CableDef = {
  id: 'bnc',
  label: 'Câble coaxial de test',
  ends: [{ connector: 'bnc' }, { connector: 'bnc' }],
  balanced: false,
  lengthsM: [1, 3],
};
// Câble XLR aux longueurs choisies pour la marge d'arrondi de 1e-9 m (contrat, partie 2.4).
//   racine de 2 = 1,41421356237...
//   1,414213     : plus court de 5,6e-7 m, hors de la marge ;
//   1,4142135623 : plus court de 7,3e-11 m, dans la marge.
export const L2_XLR_ODD: CableDef = {
  id: 'xlr-odd',
  label: 'Câble XLR de test aux longueurs inhabituelles',
  ends: XLR_ENDS,
  balanced: true,
  lengthsM: [1.414213, 1.4142135623, 1.5],
};

export const L2_CABLES: CableDef[] = [
  L2_XLR,
  L2_XLR_CROSSED,
  L2_JACK,
  L2_NL2,
  L2_NL4,
  L2_BNC,
  L2_XLR_ODD,
];

// ---------------------------------------------------------------------------------------------
// Équipements
// ---------------------------------------------------------------------------------------------

// Guitare de test : sortie jack asymétrique, instrument, 10 kΩ.
function jackSource(id: string): EquipmentDef {
  const base = electricSource({
    id,
    profile: 'quiet',
    signal: 'instrument',
    impedanceOhm: 10000,
    balanced: false,
  });
  return {
    ...base,
    ports: base.ports.map((port): PortDef => {
      const { gender: _gender, ...rest } = port;
      return { ...rest, connector: 'jack635-ts' };
    }),
  };
}

// Amplificateur de test : entrée ligne de 10 kΩ ; atténuateur de -40 à 0 dB, puis gain fixe de
// 26 dB ; sortie d'enceinte de 0,1 Ω, niveau maximal +30 dBu.
export function testAmp(id: string): EquipmentDef {
  return {
    id,
    family: 'loudspeaker',
    label: `Amplificateur de test ${id}`,
    ports: [
      {
        id: 'in',
        label: 'Entrée ligne',
        connector: 'xlr3',
        gender: 'female',
        direction: 'in',
        signal: 'line',
        balanced: true,
        impedanceOhm: 10000,
      },
      {
        id: 'out',
        label: 'Sortie enceinte',
        connector: 'speakon-nl4',
        direction: 'out',
        signal: 'speaker',
        impedanceOhm: 0.1,
        maxLevel: { value: 30, unit: 'dBu' },
      },
    ],
    params: [
      {
        id: 'attenuation',
        label: 'Atténuateur',
        kind: 'number',
        default: 0,
        min: -40,
        max: 0,
        step: 1,
        unit: 'dB',
      },
    ],
    behavior: 'test-amp',
    paths: [
      {
        from: 'in',
        to: 'out',
        coupling: 'active',
        stages: [
          { kind: 'gain', db: { param: 'attenuation' } },
          { kind: 'gain', db: 26 },
        ],
      },
    ],
    generators: [],
    phantomSupplies: [],
    assumptions: [],
  };
}

// Enceinte de test : une charge de 8 Ω sur une embase speakON 4 points, sans chemin interne.
export function testSpeaker(id: string): EquipmentDef {
  return {
    id,
    family: 'loudspeaker',
    label: `Enceinte de test ${id}`,
    ports: [
      {
        id: 'in',
        label: 'Entrée',
        connector: 'speakon-nl4',
        direction: 'in',
        signal: 'speaker',
        impedanceOhm: 8,
      },
    ],
    params: [],
    behavior: 'test-speaker',
    paths: [],
    generators: [],
    phantomSupplies: [],
    assumptions: [],
  };
}

// Entrée ligne de 10 kΩ sur embase coaxiale : sert à relier un port analogique à un port numérique
// par un câble sans genre (sondes, contrat, partie 2.8).
export function bncLineInput(id: string): EquipmentDef {
  return {
    id,
    family: 'processing',
    label: `Entrée coaxiale de test ${id}`,
    ports: [
      {
        id: 'in',
        label: 'Entrée',
        connector: 'bnc',
        direction: 'in',
        signal: 'line',
        balanced: false,
        impedanceOhm: 10000,
      },
    ],
    params: [],
    behavior: 'test-bnc-input',
    paths: [],
    generators: [],
    phantomSupplies: [],
    assumptions: [],
  };
}

// Boîtier de scène de test, en deux parties (contrat, parties 2.2 et 2.10) : le boîtier « box » et
// l'éclaté « fan », reliés par une liaison de « linkLengthM » mètres. Deux départs micro et un
// retour ligne ; chemins passifs transparents, sans étage.
export function stageBox(id: string, linkLengthM: number): EquipmentDef {
  const port = (portId: string, direction: 'in' | 'out', signal: SignalKind): PortDef => ({
    id: portId,
    label: portId,
    connector: 'xlr3',
    gender: direction === 'in' ? 'female' : 'male',
    direction,
    signal,
    balanced: true,
  });
  const wire = (from: string, to: string): EquipmentDef['paths'][number] => ({
    from,
    to,
    coupling: 'passive',
    transparent: true,
    stages: [],
  });
  return {
    id,
    family: 'transport',
    label: `Boîtier de scène de test ${id}`,
    ports: [
      port('box-send-1', 'in', 'mic'),
      port('box-send-2', 'in', 'mic'),
      port('box-return-a', 'out', 'line'),
      port('fan-send-1', 'out', 'mic'),
      port('fan-send-2', 'out', 'mic'),
      port('fan-return-a', 'in', 'line'),
    ],
    params: [],
    behavior: 'test-stagebox',
    paths: [
      wire('box-send-1', 'fan-send-1'),
      wire('box-send-2', 'fan-send-2'),
      wire('fan-return-a', 'box-return-a'),
    ],
    generators: [],
    phantomSupplies: [],
    assumptions: [],
    parts: [
      { id: 'box', label: 'Boîtier', ports: ['box-send-1', 'box-send-2', 'box-return-a'] },
      { id: 'fan', label: 'Éclaté', ports: ['fan-send-1', 'fan-send-2', 'fan-return-a'] },
    ],
    linkLengthM,
  };
}

// Réglages du moteur au lot L2 : ceux du lot L1 et les trois réglages ajoutés (contrat, parties 2.2
// et 7.4).
export const L2_SETTINGS: EngineSettings = {
  ...SETTINGS,
  impedanceFaultRatio: 1,
  maxAimDistanceM: 10,
  gridM: 0.25,
};

// Catalogue de test du lot L2.
//   mic    : micro dynamique, 2 mV/Pa, 200 Ω            cond  : micro statique, 10 mV/Pa, 48 V requis
//   pre    : préampli (entrée micro 2 kΩ, sortie ligne 100 Ω, gain de -20 à 80 dB, 48 V)
//   gtr    : guitare (jack, instrument, 10 kΩ)           di    : boîte de direct passive 10:1
//   line   : source ligne de 100 Ω (XLR mâle)            stage : étage ligne à gain unité, 10 kΩ
//   amp    : amplificateur de test                       spk   : enceinte de 8 Ω
//   box    : boîtier de scène en deux parties, liaison de 10 m
//   split  : splitter passif                             adc   : convertisseur A/N
//   coax   : entrée ligne coaxiale
// Profils : « tone » (+4 dBu à l'effort moyen, crête égale au niveau moyen), « quiet » (-10 dBu),
// « voice » (94 dB SPL à 1 m).
export function l2Catalog(overrides: Partial<EngineSettings> = {}): Catalog {
  return {
    equipment: [
      microphone({ id: 'mic' }),
      microphone({ id: 'cond', sensitivityMvPa: 10, phantom: 'required' }),
      preamp({ id: 'pre' }),
      jackSource('gtr'),
      passiveDi('di', 10),
      electricSource({ id: 'line', profile: 'tone', impedanceOhm: 100 }),
      activeStage({ id: 'stage' }),
      testAmp('amp'),
      testSpeaker('spk'),
      stageBox('box', 10),
      splitter('split'),
      adConverter('adc'),
      bncLineInput('coax'),
    ],
    cables: L2_CABLES,
    sourceProfiles: [
      electricProfile('tone', 4),
      electricProfile('quiet', -10),
      acousticProfile('voice', 94),
    ],
    settings: { ...L2_SETTINGS, ...overrides },
    plans: [HALL, CLUB],
  };
}

// ---------------------------------------------------------------------------------------------
// Documents et actions
// ---------------------------------------------------------------------------------------------

export function at(xM: number, yM: number): Point {
  return { xM, yM };
}

// Document neuf, écrit d'après le contrat (partie 2.2) sans passer par le moteur : aucun objet posé,
// compteur à zéro (aucun identifiant créé).
export function emptyDocument(plan = 'hall'): ProjectDocument {
  return {
    format: 'labo-sono-installation',
    version: 1,
    plan,
    seq: 0,
    installation: { devices: [], cables: [], acousticSources: [], placements: [] },
    layout: { devices: {}, sources: {} },
    probes: [],
  };
}

// Copie profonde par JSON : un document est une donnée simple (contrat, partie 1, point 1).
export function clone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

// Action acceptée : rend le nouveau document.
export function accepted(result: ActionResult, what = 'action'): ProjectDocument {
  expect(result, `${what} : un résultat est attendu`).toBeDefined();
  if (!result.ok) {
    throw new Error(`${what} : refus inattendu (${result.code}) : ${result.message}`);
  }
  expect(result.ok).toBe(true);
  return result.document;
}

// Identifiant interne d'un objet du document (« d4 », « c12 », « s3 », « p9 ») : jamais dans un
// message (contrat, partie 8, point 8).
export const INTERNAL_ID = /(^|[^\p{L}\p{N}])[dcsp][0-9]+(?![\p{L}\p{N}])/u;

// Phrase de refus : en français, non vide, sur une ligne, sans tiret long, sans identifiant interne.
export function expectFrenchSentence(message: unknown, what: string): void {
  expect(typeof message, `${what} : une phrase est attendue`).toBe('string');
  const text = String(message);
  expect(text.trim().length, `${what} : phrase vide`).toBeGreaterThan(0);
  expect(text, what).not.toMatch(ENGLISH_WORDS);
  expect(text, what).not.toMatch(LONG_DASHES);
  expect(text, what).not.toMatch(/\n/);
  expect(text, `${what} : identifiant interne dans le message`).not.toMatch(INTERNAL_ID);
}

// Action refusée : contrôle le motif et la phrase, rend la phrase.
export function expectRejected(
  result: ActionResult,
  code: ActionRejection,
  what = 'action',
): string {
  expect(result, `${what} : un résultat est attendu`).toBeDefined();
  if (result.ok) {
    throw new Error(`${what} : un refus « ${code} » est attendu, l'action a été acceptée`);
  }
  expect(result.code, `${what} : ${result.message}`).toBe(code);
  expect(Object.keys(result).sort(), what).toEqual(['code', 'message', 'ok']);
  expectFrenchSentence(result.message, what);
  return result.message;
}

// Applique une suite d'actions, toutes attendues acceptées.
export function run(
  catalog: Catalog,
  document: ProjectDocument,
  actions: Action[],
): ProjectDocument {
  return actions.reduce(
    (current, action, index) =>
      accepted(applyAction(catalog, current, action), `action ${index + 1} (${action.type})`),
    document,
  );
}

// Refus d'une action sur un document : contrôle aussi que le document reçu n'a pas changé.
export function refuse(
  catalog: Catalog,
  document: ProjectDocument,
  action: Action,
  code: ActionRejection,
): string {
  const before = JSON.stringify(document);
  const message = expectRejected(applyAction(catalog, document, action), code, action.type);
  expect(JSON.stringify(document), `${action.type} : le document reçu a changé`).toBe(before);
  return message;
}

// Position d'une partie d'appareil (« main » pour un appareil sans parties).
export function partPosition(document: ProjectDocument, device: string, part = 'main'): Point {
  const position = document.layout.devices[device]?.[part];
  if (position === undefined) {
    throw new Error(`position absente : appareil « ${device} », partie « ${part} »`);
  }
  return position;
}

export function sourcePosition(document: ProjectDocument, source: string): Point {
  const position = document.layout.sources[source];
  if (position === undefined) {
    throw new Error(`position absente : source « ${source} »`);
  }
  return position;
}

// Compare une position, au milliardième de mètre.
export function expectPoint(actual: Point, xM: number, yM: number, what: string): void {
  expect(Object.keys(actual).sort(), what).toEqual(['xM', 'yM']);
  expect(Math.abs(actual.xM - xM), `${what} : xM vaut ${actual.xM}, ${xM} attendu`).toBeLessThan(
    1e-9,
  );
  expect(Math.abs(actual.yM - yM), `${what} : yM vaut ${actual.yM}, ${yM} attendu`).toBeLessThan(
    1e-9,
  );
}

// État calculé d'un document.
export function stateOf(catalog: Catalog, document: ProjectDocument): InstallationState {
  return evaluate(catalog, document.installation);
}

// ---------------------------------------------------------------------------------------------
// Plateau de base des tests
// ---------------------------------------------------------------------------------------------

// Plateau de base : une voix et son micro, un préampli, une guitare et sa boîte de direct.
//
//   d1 : mic   en (2 ; 2)      d2 : pre  en (5 ; 6)   distance d1-d2 : racine(3² + 4²) = 5 m
//   s3 : voix  en (2 ; 1)      d4 : gtr  en (10 ; 2)
//   d5 : di    en (10 ; 3)     distance d4-d5 : 1 m ; distance d5-d2 : racine(5² + 3²) = 5,831 m
//   c6 : XLR de 5 m,     d1.out vers d2.in (juste assez long)
//   c7 : jack de 1,5 m,  d4.out vers d5.in
//   visée : d1 vise s3 à 0,1 m
export const BASE_ACTIONS: Action[] = [
  { type: 'add-device', def: 'mic', at: at(2, 2) },
  { type: 'add-device', def: 'pre', at: at(5, 6) },
  { type: 'add-source', profile: 'voice', effort: 'medium', at: at(2, 1) },
  { type: 'add-device', def: 'gtr', at: at(10, 2) },
  { type: 'add-device', def: 'di', at: at(10, 3) },
  {
    type: 'add-cable',
    def: 'xlr',
    lengthM: 5,
    ends: [
      { device: 'd1', port: 'out' },
      { device: 'd2', port: 'in' },
    ],
  },
  {
    type: 'add-cable',
    def: 'jack-ts',
    lengthM: 1.5,
    ends: [
      { device: 'd4', port: 'out' },
      { device: 'd5', port: 'in' },
    ],
  },
  { type: 'aim-microphone', microphone: 'd1', source: 's3', distanceM: 0.1 },
];

export function baseDocument(catalog: Catalog): ProjectDocument {
  return run(catalog, emptyDocument(), BASE_ACTIONS);
}
