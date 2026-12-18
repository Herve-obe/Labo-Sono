// Tests d'acceptation du lot L0 pour le paquet @labo-sono/content.
// Écrits avant le code, à partir du contrat du lot L0 (paragraphe 2) et du PRD.
// Toutes les valeurs attendues ci-dessous sont recopiées à la main depuis docs/PRD.md
// (sections 3, 5, 6 et 7, et conventions de l'en-tête), jamais depuis le code ou les données du paquet.
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import {
  CONNECTOR_GENDERS,
  CONNECTORS,
  EQUIPMENT_FAMILIES,
  LEVEL_UNITS,
  PORT_DIRECTIONS,
  PROVENANCES,
  SENSITIVITY_UNITS,
  SIGNAL_KINDS,
} from '@labo-sono/engine';
import type { CableDef, EquipmentDef } from '@labo-sono/engine';
import {
  CONTENT_VERSION,
  ContentError,
  cableSchema,
  cables,
  consoleRangeSchema,
  consoleRanges,
  engineSettings,
  equipment,
  equipmentSchema,
  exerciseLevelSchema,
  exerciseLevels,
  faultSchema,
  faults,
  guidedExerciseSchema,
  guidedExercises,
  moduleSchema,
  modules,
  parseContent,
  portSchema,
  referenceCases,
  referenceQuantity,
  referenceValueSchema,
  referenceValues,
  sourceProfiles,
  stageTemplateSchema,
  stageTemplates,
} from '@labo-sono/content';

const packageDir = fileURLToPath(new URL('..', import.meta.url));
const dataDir = join(packageDir, 'data');

// ---------------------------------------------------------------------------------------------
// Outils
// ---------------------------------------------------------------------------------------------

type JsonObject = Record<string, unknown>;

// Forme minimale d'un schéma Zod utilisée par ces tests.
interface SchemaLike {
  safeParse(data: unknown): { success: boolean };
}

function accepts(schema: SchemaLike, data: unknown): boolean {
  return schema.safeParse(data).success;
}

// Le PRD écrit « µ » avec le signe micro (U+00B5). La lettre grecque mu (U+03BC) a le même dessin :
// la comparaison des unités ne doit pas dépendre de ce choix invisible.
function sameText(a: string, b: string): boolean {
  return a.normalize('NFKC') === b.normalize('NFKC');
}

function findById<T extends { id: string }>(list: readonly T[], id: string): T {
  const item = list.find((entry) => entry.id === id);
  if (item === undefined) {
    throw new Error(`entrée « ${id} » introuvable`);
  }
  return item;
}

function without(data: JsonObject, key: string): JsonObject {
  return Object.fromEntries(Object.entries(data).filter(([name]) => name !== key));
}

function duplicates(values: readonly (string | number)[]): (string | number)[] {
  return values.filter((value, index) => values.indexOf(value) !== index);
}

// Lance parseContent sur des données fausses et rend l'erreur ContentError attendue.
function contentErrorOf(schema: Parameters<typeof parseContent>[0], data: unknown): ContentError {
  try {
    parseContent(schema, data, 'fichier.json');
  } catch (error) {
    expect(error).toBeInstanceOf(ContentError);
    if (error instanceof ContentError) {
      return error;
    }
  }
  throw new Error("parseContent n'a pas levé ContentError");
}

function listFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = join(dir, entry.name);
    return entry.isDirectory() ? listFiles(full) : [full];
  });
}

function collectStrings(value: unknown, into: Set<string>): void {
  if (typeof value === 'string') {
    into.add(value);
  } else if (Array.isArray(value)) {
    for (const item of value) {
      collectStrings(item, into);
    }
  } else if (typeof value === 'object' && value !== null) {
    for (const [key, item] of Object.entries(value)) {
      into.add(key);
      collectStrings(item, into);
    }
  }
}

const KEBAB_CASE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

// Noms de marques cités par le PRD (colonne « Inspirée de » de la section 5 et décision
// « Inspiration »). Aucun ne doit apparaître dans les données.
const BRAND_PATTERNS = [
  /\bmackie\b/i,
  /\byamaha\b/i,
  /\bmidas\b/i,
  /\ballen\s*(?:&|&amp;|and|et)\s*heath\b/i,
  /\bdigico\b/i,
  /\brivage\b/i,
  /\bsoundcheck\s*pro\b/i,
];

function brandsFoundIn(text: string): string[] {
  return BRAND_PATTERNS.filter((pattern) => pattern.test(text)).map(String);
}

// Messages d'erreur par défaut de Zod, en anglais : ils ne doivent plus apparaître.
const ENGLISH_ZOD_MESSAGES =
  /Invalid input|Invalid option|Unrecognized key|expected \w+, received/i;

// ---------------------------------------------------------------------------------------------
// Valeurs attendues, recopiées du PRD
// ---------------------------------------------------------------------------------------------

interface ExpectedReference {
  id: string;
  // Colonne « Valeur » du tableau de la section 6, mot pour mot. Absent pour la ligne tirée des
  // conventions de l'en-tête, qui n'est pas une cellule de tableau.
  text?: string;
  quantities: Record<string, { value: number; unit: string }>;
  sourceName: string;
  sourceUrl?: string;
  provenance: string;
}

const EBU_R128_URL = 'https://tech.ebu.ch/docs/r/r128v4_0.pdf';
const DECREE_URL = 'https://www.legifrance.gouv.fr/eli/decret/2017/8/7/2017-1244/jo/texte';

// PRD, section 6, tableau « Valeurs de référence » (8 lignes chiffrées ou sourcées), puis
// conventions de l'en-tête pour les niveaux ligne. La ligne « Attendus de l'épreuve » n'a pas de
// valeur dans le PRD : elle n'est pas attendue.
const EXPECTED_REFERENCES: ExpectedReference[] = [
  {
    id: 'alignment-level',
    // Test retouché au lot L1 (D-029, décision d'Hervé) : un niveau analogique n'est pas égal à un
    // niveau numérique. Le PRD, gelé, écrit « -18 dBFS = 0 dBu » ; le contenu écrit « correspond
    // à ». C'est la seule ligne dont le texte n'est plus celui du PRD mot pour mot.
    text: '-18 dBFS correspond à 0 dBu (signal sinusoïdal de 1 kHz)',
    quantities: {
      digital: { value: -18, unit: 'dBFS' },
      analog: { value: 0, unit: 'dBu' },
      frequency: { value: 1000, unit: 'Hz' }, // 1 kHz = 1000 Hz
    },
    sourceName: 'EBU R 68',
    provenance: 'norme',
  },
  {
    id: 'programme-loudness',
    text: '-23 LUFS, tolérance ±0,5 LU hors direct',
    quantities: {
      target: { value: -23, unit: 'LUFS' },
      tolerance: { value: 0.5, unit: 'LU' },
    },
    sourceName: 'EBU R 128',
    sourceUrl: EBU_R128_URL,
    provenance: 'norme',
  },
  {
    id: 'max-true-peak',
    text: '-1 dBTP',
    quantities: { max: { value: -1, unit: 'dBTP' } },
    sourceName: 'EBU R 128',
    sourceUrl: EBU_R128_URL,
    provenance: 'norme',
  },
  {
    id: 'loudness-measurement',
    text: 'Algorithme normalisé',
    quantities: {},
    sourceName: 'ITU-R BS.1770',
    provenance: 'norme',
  },
  {
    id: 'phantom-power',
    text: '48 V ± 4 V',
    quantities: {
      nominal: { value: 48, unit: 'V' },
      tolerance: { value: 4, unit: 'V' },
    },
    sourceName: 'IEC 61938',
    provenance: 'norme',
  },
  {
    id: 'public-exposure',
    text: "102 dB(A) et 118 dB(C) sur 15 min ; 94 dB(A) et 104 dB(C) pour les activités destinées aux enfants jusqu'à 6 ans",
    quantities: {
      laeq: { value: 102, unit: 'dB(A)' },
      lceq: { value: 118, unit: 'dB(C)' },
      duration: { value: 15, unit: 'min' },
      childLaeq: { value: 94, unit: 'dB(A)' },
      childLceq: { value: 104, unit: 'dB(C)' },
      childMaxAge: { value: 6, unit: 'ans' },
    },
    sourceName: 'Décret n° 2017-1244 du 7 août 2017',
    sourceUrl: DECREE_URL,
    provenance: 'reglementation',
  },
  {
    id: 'reference-pressure',
    text: '94 dB SPL = 1 Pa (0 dB SPL = 20 µPa)',
    quantities: {
      splAtOnePascal: { value: 94, unit: 'dB SPL' },
      zeroDbSpl: { value: 20, unit: 'µPa' },
    },
    sourceName: 'Définition',
    provenance: 'definition',
  },
  {
    id: 'electrical-levels',
    text: '0 dBu = 0,775 V eff. ; 0 dBV = 1 V eff.',
    quantities: {
      zeroDbu: { value: 0.775, unit: 'V eff.' },
      zeroDbv: { value: 1, unit: 'V eff.' },
    },
    sourceName: 'Définition',
    provenance: 'definition',
  },
  {
    // PRD, conventions : « ligne pro à +4 dBu (1,228 V eff.), ligne grand public à -10 dBV (0,316 V eff.) ».
    id: 'line-levels',
    quantities: {
      professional: { value: 4, unit: 'dBu' },
      consumer: { value: -10, unit: 'dBV' },
    },
    sourceName: 'PRD, conventions',
    provenance: 'prd',
  },
];

// PRD, section 7, tableau des 5 niveaux : Niveau, Intitulé, Point de départ, Travail demandé.
const EXPECTED_LEVELS = [
  {
    level: 1,
    title: 'Réglage guidé',
    start: 'Installation câblée et routée',
    task: 'Gains, 48 V, HPF, niveaux des retours',
  },
  {
    level: 2,
    title: 'Une panne',
    start: 'Installation complète avec 1 défaut',
    task: 'Trouver et corriger sans casser le reste',
  },
  {
    level: 3,
    title: 'Plusieurs pannes',
    start: '2 à 3 défauts de nature différente',
    task: 'Diagnostiquer à partir des symptômes signalés',
  },
  {
    level: 4,
    title: "Terminer l'installation",
    start: 'Environ 60 % du câblage et du routage retirés',
    task: 'Compléter selon la fiche technique',
  },
  {
    level: 5,
    title: 'Concevoir',
    start: 'Plateau vide, matériel disponible listé',
    task: 'Choisir, placer, câbler, router, régler selon le cahier des charges',
  },
];

// PRD, section 3 : Module, Version, Scénarios types, Compétences spécifiques. Identifiants du contrat.
const EXPECTED_MODULES = [
  {
    id: 'conference',
    label: 'Conférence et discours',
    release: 'V1',
    scenarios:
      'Pupitre, table ronde 4 à 8 micros col de cygne, HF main et serre-tête, diffusion distribuée',
    skills: 'Gain avant larsen, automixer, délais de ligne, enregistrement et sortie pour la vidéo',
  },
  {
    id: 'concert-small',
    label: 'Concert petite et moyenne jauge',
    release: 'V1',
    scenarios: 'Bar trio, groupe rock 5 musiciens, chorale, acoustique',
    skills: 'Fiche technique, patch, retours en pré-fader, aux, inserts, effets, gestion du sub',
  },
  {
    id: 'radio',
    label: 'Plateau radio',
    release: 'V2',
    scenarios: 'Matinale 3 micros + invité téléphone, duplex par codec IP, podcast vidéo',
    skills:
      "N-1 (mix-minus), PFL, coupure HP studio à l'ouverture micro, lampe ON AIR, talkback, normes de diffusion",
  },
  {
    id: 'concert-large',
    label: 'Concert grande jauge',
    release: 'V2',
    scenarios: 'Festival : façade, retours séparés, splitter, ear monitors',
    skills: 'Split actif et passif, deux consoles, gestion de la HF, multipistes',
  },
  {
    id: 'tv',
    label: 'Plateau TV et captation',
    release: 'V3',
    scenarios: 'Talk-show, captation de concert, émission en public',
    skills:
      'Mix antenne, clean feed, N-1 pour les duplex, ordres, intercom, synchro, sortie pour la régie vidéo',
  },
  {
    id: 'theatre',
    label: 'Théâtre et spectacle',
    release: 'V3',
    scenarios: 'Pièce avec micros HF, diffusion sonore, scènes mémorisées',
    skills: 'Scènes et rappels, DCA par scène, lecteur de cues',
  },
  {
    id: 'event',
    label: 'Événementiel',
    release: 'V3',
    scenarios: "Mariage, gala, soirée d'entreprise, DJ + discours",
    skills: 'Plusieurs zones, sources grand public, adaptations de niveaux',
  },
];

// PRD, section 5 : Gamme, Capacités (valeurs par défaut), Ergonomie. La colonne « Inspirée de »
// contient des noms de marques : elle n'est pas reprise. Versions : A1 et N1 en V1, A2 et N2 en V2.
const EXPECTED_CONSOLE_RANGES = [
  {
    id: 'A1',
    name: 'Petite analogique',
    kind: 'analog',
    release: 'V1',
    capabilities:
      '8 à 16 entrées, EQ 3 bandes à médium semi-paramétrique, 2 à 4 aux, 1 effet interne, 48 V global',
    ergonomics: 'Une commande par fonction, tout visible',
  },
  {
    id: 'A2',
    name: 'Grosse analogique',
    kind: 'analog',
    release: 'V2',
    capabilities:
      '24 à 48 entrées, EQ 4 bandes paramétrique, 8 à 16 aux, 8 groupes, matrices, VCA, inserts, mute groups, 48 V par voie',
    ergonomics: 'Une commande par fonction, sections master séparées',
  },
  {
    id: 'N1',
    name: 'Numérique compacte',
    kind: 'digital',
    release: 'V1',
    capabilities:
      "32 à 48 voies, patch logiciel, dynamique par voie, 12 à 16 mix, DCA, scènes, racks d'effets, stagebox numérique",
    ergonomics: 'Tranche sélectionnée, couches de faders, écran tactile',
  },
  {
    id: 'N2',
    name: 'Grosse numérique',
    kind: 'digital',
    release: 'V2',
    capabilities:
      '96 voies et plus, aliases et snapshots avancés, macros, matrices complètes, bus N-1 (mix-minus) dédiés pour duplex, téléphone, codecs et plateau TV, plusieurs stagebox',
    ergonomics: 'Plusieurs écrans, banques personnalisables',
  },
];

// PRD, section 7, « Catalogue de pannes de la V1 » : [Panne, Symptôme signalé, Niveau mini],
// dans l'ordre du PRD, tableau par tableau.
type ExpectedFault = [label: string, symptom: string, minLevel: number];

// Tableau « Câblage, alimentation et HF » : 11 pannes.
const EXPECTED_CABLING_FAULTS: ExpectedFault[] = [
  ['Câble XLR avec un point coupé', 'Voie faible et bruyante', 2],
  [
    'Inversion de deux voies au boitier de scène',
    '« La caisse claire sort sur la voie du charley »',
    2,
  ],
  [
    'Polarité inversée sur un câble ou une enceinte',
    'Grave qui disparaît entre les deux enceintes',
    3,
  ],
  ['Liaison asymétrique sur une grande longueur', 'Ronflette et bruit sur une source', 3],
  [
    'Boucle de masse (ordinateur, vidéoprojecteur)',
    "Ronflette à 50 Hz dès qu'on branche l'ordinateur",
    3,
  ],
  [
    "speakON NL4 câblé sur 2+/2- alors que l'ampli sort sur 1+/1-",
    'Enceinte muette, ampli qui indique du signal',
    3,
  ],
  ['48 V oublié sur un statique ou une DI active', 'Aucun signal sur la voie', 1],
  ['48 V sur une source asymétrique ou un ruban ancien', 'Bruit, risque pour le micro', 3],
  ['Pile vide (DI, émetteur HF)', 'Coupures puis plus de signal', 2],
  ['Émetteur et récepteur HF sur des fréquences différentes', 'Micro HF muet', 2],
  ['Sortie ligne du récepteur HF sur une entrée micro', 'Voix saturée même gain au minimum', 2],
];

// Tableau « Console » : 11 pannes.
const EXPECTED_CONSOLE_FAULTS: ExpectedFault[] = [
  ['Gain trop haut ou trop bas', 'Saturation ou souffle', 1],
  ['Pas de HPF sur les micros de voix', 'Bourdonnement et accrochage dans le grave', 1],
  ['Pad enclenché par erreur', 'Voie faible malgré le gain au maximum', 2],
  ['Mute, mute group ou VCA/DCA à zéro', 'Voie muette en façade', 2],
  ['Voie non assignée au bus principal', 'Signal au vumètre, rien en façade', 2],
  ['Envoi de retour en post-fader', '« Mon retour change quand tu bouges la façade »', 2],
  ['Talkback assigné à la façade', 'Le public entend les consignes de la régie', 2],
  ["Patch logiciel d'entrée erroné (N1)", 'Mauvaise source sur une voie', 2],
  ['Mauvaise couche ou banque de faders (N1)', '« Le fader ne fait rien »', 2],
  ['Solo en place (SIP) laissé actif', "La façade ne diffuse plus qu'une voie", 3],
  ['Insert enclenché sans appareil en retour', 'Voie muette après le préampli', 3],
];

// Tableau « Numérique, diffusion et larsen » : 9 pannes.
const EXPECTED_DIGITAL_FAULTS: ExpectedFault[] = [
  ['Liaison numérique scène-régie débranchée', 'Toutes les voies de scène muettes', 2],
  [
    'Stagebox en horloge interne ou fréquence différente',
    'Clics réguliers, alerte de synchronisation',
    3,
  ],
  ["Atténuateur d'entrée de l'ampli fermé", 'Une enceinte muette', 2],
  ['Ampli chargé sous son impédance minimale', 'Coupures, ampli en protection', 3],
  ['Sub sur la sortie du processeur prévue pour les tops', 'Grave dans les tops, sub muet', 3],
  ['Limiteur du processeur réglé trop bas', 'Niveau insuffisant malgré la console', 3],
  ['Délai des enceintes de rappel non réglé', 'Son en double au fond de la salle', 3],
  ['Retour trop fort face à un micro cardioïde', 'Larsen au retour du chanteur', 2],
  ["N-1 de l'invité contenant sa propre voix (V2)", "L'invité s'entend en écho", 3],
];

const EXPECTED_FAULTS = [
  ...EXPECTED_CABLING_FAULTS.map((fault) => ({ category: 'cabling-power-wireless', fault })),
  ...EXPECTED_CONSOLE_FAULTS.map((fault) => ({ category: 'console', fault })),
  ...EXPECTED_DIGITAL_FAULTS.map((fault) => ({ category: 'digital-pa-feedback', fault })),
];

// Colonne « Niveau mini » des 31 pannes, dans l'ordre du PRD (11, puis 11, puis 9).
const EXPECTED_MIN_LEVELS = [
  // Câblage, alimentation et HF
  2, 2, 3, 3, 3, 3, 1, 3, 2, 2, 2,
  // Console
  1, 1, 2, 2, 2, 2, 2, 2, 2, 3, 3,
  // Numérique, diffusion et larsen
  2, 3, 2, 3, 3, 3, 3, 2, 3,
];

// ---------------------------------------------------------------------------------------------
// Exemples valides, écrits d'après les formes du contrat (indépendants des données du paquet)
// ---------------------------------------------------------------------------------------------

const VALID_REFERENCE: JsonObject = {
  id: 'test-value',
  label: 'Valeur de test',
  text: '48 V ± 4 V',
  quantities: [{ key: 'nominal', value: 48, unit: 'V' }],
  source: { name: 'IEC 61938' },
  provenance: 'norme',
};

const VALID_LEVEL: JsonObject = {
  level: 3,
  title: 'Plusieurs pannes',
  start: '2 à 3 défauts de nature différente',
  task: 'Diagnostiquer à partir des symptômes signalés',
};

const VALID_MODULE: JsonObject = {
  id: 'test-module',
  label: 'Module de test',
  release: 'V3',
  scenarios: 'Scénario de test',
  skills: 'Compétence de test',
};

const VALID_CONSOLE_RANGE: JsonObject = {
  id: 'A2',
  label: 'Grosse analogique',
  kind: 'analog',
  release: 'V2',
  capabilities: '24 à 48 entrées',
  ergonomics: 'Une commande par fonction',
};

const VALID_FAULT: JsonObject = {
  id: 'test-fault',
  category: 'console',
  label: 'Panne de test',
  symptom: 'Symptôme de test',
  minLevel: 2,
  release: 'V1',
};

const VALID_PORT: JsonObject = {
  id: 'out',
  label: 'Sortie',
  connector: 'xlr3',
  gender: 'male',
  direction: 'out',
  signal: 'mic',
  balanced: true,
  sensitivity: { value: 2, unit: 'mV/Pa' },
};

// Port qui utilise tous les champs facultatifs du contrat.
const VALID_FULL_PORT: JsonObject = {
  id: 'line-in',
  label: 'Entrée ligne',
  connector: 'jack635-trs',
  gender: 'female',
  direction: 'in',
  signal: 'line',
  balanced: true,
  nominalLevel: { value: 4, unit: 'dBu' },
  maxLevel: { value: 24, unit: 'dBu' },
  impedanceOhm: 10000,
  sensitivity: { value: 96, unit: 'dB SPL (1 W, 1 m)' },
  powerW: 100,
};

const VALID_EQUIPMENT: JsonObject = {
  id: 'test-mic',
  family: 'microphone',
  label: 'Micro de test',
  ports: [VALID_PORT],
  params: [],
  behavior: 'microphone',
  // Champs ajoutés par le contrat du lot L1 (partie 2.2) : obligatoires, tableaux vides admis.
  paths: [],
  generators: [],
  phantomSupplies: [],
  assumptions: [{ path: 'ports.out.sensitivity', note: "Valeur d'exemple du PRD." }],
};

// Hypothèses qui couvrent les valeurs chiffrées de VALID_FULL_PORT. Depuis le lot L1, la règle
// D-012 fait refuser un équipement dont une valeur chiffrée n'est couverte par aucune hypothèse
// (contrat du lot L1, partie 3) : les tests qui posent ce port dans un équipement les déclarent.
const FULL_PORT_ASSUMPTIONS: JsonObject[] = [
  { path: 'ports.line-in.nominalLevel', note: 'Valeur de test.' },
  { path: 'ports.line-in.maxLevel', note: 'Valeur de test.' },
  { path: 'ports.line-in.impedanceOhm', note: 'Valeur de test.' },
  { path: 'ports.line-in.sensitivity', note: 'Valeur de test.' },
  { path: 'ports.line-in.powerW', note: 'Valeur de test.' },
];

// Lot L2 (contrat du lot L2, parties 2.2 et 3, point 1) : « lengthsM » est obligatoire sur un câble
// (liste non vide, croissante, sans doublon). L'exemple reçoit donc ses longueurs ; les refus bâtis
// sur lui (extrémités, clé inconnue, type, liste) visent ainsi leur seule règle.
const VALID_CABLE: JsonObject = {
  id: 'test-cable',
  label: 'Câble de test',
  ends: [
    { connector: 'xlr3', gender: 'female' },
    { connector: 'xlr3', gender: 'male' },
  ],
  balanced: true,
  lengthsM: [1, 5, 10],
};

const VALID_STAGE_TEMPLATE: JsonObject = {
  id: 'test-stage',
  module: 'conference',
  label: 'Pupitre seul',
};

const VALID_GUIDED_EXERCISE: JsonObject = {
  id: 'test-guided',
  module: 'concert-small',
  level: 1,
  title: 'Régler un gain',
  context: 'Un chanteur, un micro dynamique.',
  goal: 'Obtenir un niveau crête correct.',
  hint: 'Regarder le vumètre de la voie.',
  fix: 'Monter le gain.',
};

interface SchemaCase {
  name: string;
  schema: SchemaLike;
  valid: JsonObject;
  // Champ obligatoire à retirer ou à remplacer par une valeur de mauvais type.
  requiredField: string;
  wrongType: JsonObject;
  // Remplacement qui sort d'une liste fermée du contrat.
  outOfList: JsonObject;
}

const SCHEMA_CASES: SchemaCase[] = [
  {
    name: 'referenceValueSchema',
    schema: referenceValueSchema,
    valid: VALID_REFERENCE,
    requiredField: 'label',
    wrongType: { quantities: 'aucune' },
    outOfList: { provenance: 'rumeur' },
  },
  {
    name: 'exerciseLevelSchema',
    schema: exerciseLevelSchema,
    valid: VALID_LEVEL,
    requiredField: 'title',
    wrongType: { level: '3' },
    outOfList: { level: 6 },
  },
  {
    name: 'moduleSchema',
    schema: moduleSchema,
    valid: VALID_MODULE,
    requiredField: 'scenarios',
    wrongType: { label: 42 },
    outOfList: { release: 'V9' },
  },
  {
    name: 'consoleRangeSchema',
    schema: consoleRangeSchema,
    valid: VALID_CONSOLE_RANGE,
    requiredField: 'capabilities',
    wrongType: { ergonomics: false },
    outOfList: { kind: 'hybrid' },
  },
  {
    name: 'faultSchema',
    schema: faultSchema,
    valid: VALID_FAULT,
    requiredField: 'symptom',
    wrongType: { minLevel: '2' },
    outOfList: { category: 'autre' },
  },
  {
    name: 'portSchema',
    schema: portSchema,
    valid: VALID_PORT,
    requiredField: 'direction',
    wrongType: { balanced: 'oui' },
    outOfList: { connector: 'hdmi' },
  },
  {
    name: 'equipmentSchema',
    schema: equipmentSchema,
    valid: VALID_EQUIPMENT,
    requiredField: 'behavior',
    wrongType: { ports: 'aucun' },
    outOfList: { family: 'lighting' },
  },
  {
    name: 'cableSchema',
    schema: cableSchema,
    valid: VALID_CABLE,
    requiredField: 'ends',
    wrongType: { balanced: 1 },
    outOfList: {
      ends: [
        { connector: 'hdmi', gender: 'female' },
        { connector: 'xlr3', gender: 'male' },
      ],
    },
  },
  {
    name: 'stageTemplateSchema',
    schema: stageTemplateSchema,
    valid: VALID_STAGE_TEMPLATE,
    requiredField: 'label',
    wrongType: { label: ['Pupitre'] },
    outOfList: { module: 'module-inexistant' },
  },
  {
    name: 'guidedExerciseSchema',
    schema: guidedExerciseSchema,
    valid: VALID_GUIDED_EXERCISE,
    requiredField: 'goal',
    wrongType: { hint: 12 },
    outOfList: { level: 6 },
  },
];

// ---------------------------------------------------------------------------------------------
// Tests
// ---------------------------------------------------------------------------------------------

describe('version du contenu', () => {
  it('CONTENT_VERSION est égal à la version du package.json du paquet', () => {
    const packageJson: unknown = JSON.parse(readFileSync(join(packageDir, 'package.json'), 'utf8'));
    expect(typeof CONTENT_VERSION).toBe('string');
    expect(packageJson).toMatchObject({ name: '@labo-sono/content', version: CONTENT_VERSION });
  });
});

describe('valeurs de référence (PRD, section 6 et conventions)', () => {
  it('contient exactement les 9 entrées attendues, sans doublon', () => {
    const ids = referenceValues.map((entry) => entry.id);
    expect([...ids].sort()).toEqual(EXPECTED_REFERENCES.map((entry) => entry.id).sort());
  });

  it.each(EXPECTED_REFERENCES)('$id : grandeurs, unités, source et provenance', (expected) => {
    const entry = findById(referenceValues, expected.id);

    const expectedKeys = Object.keys(expected.quantities);
    expect(entry.quantities.map((quantity) => quantity.key).sort()).toEqual(
      [...expectedKeys].sort(),
    );
    for (const key of expectedKeys) {
      const quantity = entry.quantities.find((candidate) => candidate.key === key);
      const wanted = expected.quantities[key];
      expect(quantity?.value, `${expected.id}.${key} : valeur`).toBe(wanted?.value);
      expect(
        sameText(quantity?.unit ?? '', wanted?.unit ?? ''),
        `${expected.id}.${key} : unité « ${quantity?.unit} », attendue « ${wanted?.unit} »`,
      ).toBe(true);
    }

    expect(entry.source.name).toBe(expected.sourceName);
    if (expected.sourceUrl !== undefined) {
      expect(entry.source.url).toBe(expected.sourceUrl);
    }
    expect(entry.provenance).toBe(expected.provenance);
    expect(entry.label.trim().length).toBeGreaterThan(0);
    expect(entry.text.trim().length).toBeGreaterThan(0);
  });

  it.each(EXPECTED_REFERENCES.filter((entry) => entry.text !== undefined))(
    '$id : le texte est celui de la colonne « Valeur » du PRD, mot pour mot (sauf D-029)',
    (expected) => {
      const entry = findById(referenceValues, expected.id);
      expect(sameText(entry.text, expected.text ?? ''), `texte « ${entry.text} »`).toBe(true);
    },
  );

  it('line-levels : le texte cite les deux niveaux ligne des conventions du PRD', () => {
    const entry = findById(referenceValues, 'line-levels');
    expect(entry.text).toContain('+4 dBu');
    expect(entry.text).toContain('-10 dBV');
  });

  it("aucune valeur de référence n'est une hypothèse du simulateur", () => {
    expect(referenceValues.filter((entry) => entry.provenance === 'hypothese')).toEqual([]);
  });

  it("la ligne « Attendus de l'épreuve », sans valeur dans le PRD, n'est pas dans les données", () => {
    const text = JSON.stringify(referenceValues).toLowerCase();
    expect(text).not.toContain('attendus');
    expect(text).not.toContain('référentiel');
    expect(text).not.toContain('referentiel');
  });

  it('referenceQuantity rend la valeur et son unité', () => {
    for (const expected of EXPECTED_REFERENCES) {
      for (const [key, wanted] of Object.entries(expected.quantities)) {
        const quantity = referenceQuantity(expected.id, key);
        expect(quantity.value, `${expected.id}.${key}`).toBe(wanted.value);
        expect(sameText(quantity.unit, wanted.unit), `${expected.id}.${key} : unité`).toBe(true);
      }
    }
  });

  it('referenceQuantity lève une erreur pour un identifiant ou une clé absents', () => {
    expect(() => referenceQuantity('valeur-inexistante', 'nominal')).toThrow(Error);
    expect(() => referenceQuantity('phantom-power', 'cle-inexistante')).toThrow(Error);
    expect(() => referenceQuantity('loudness-measurement', 'target')).toThrow(Error);
    expect(() => referenceQuantity('', '')).toThrow(Error);
  });
});

describe('cohérence des exemples chiffrés du PRD (calculs à la main, tolérance 0,1 dB)', () => {
  // Calcul à la main, PRD section 6 : « 94 dB SPL = 1 Pa, et un micro de 2 mV/Pa donne environ
  // -51,8 dBu à 94 dB SPL ».
  //
  //   1. Pression acoustique : 94 dB SPL = 1 Pa (valeur de référence du PRD).
  //   2. Tension de sortie du micro : U = sensibilité × pression
  //        U = 2 mV/Pa × 1 Pa = 2 mV = 0,002 V eff.
  //   3. Référence du dBu : 0 dBu = 0,775 V eff.
  //   4. Rapport de tensions : U / U0 = 0,002 V / 0,775 V = 0,0025806 (sans unité)
  //   5. Niveau : L = 20 × log10(U / U0)
  //        log10(0,0025806) = log10(2,5806) - 3 = 0,41172 - 3 = -2,58828
  //        L = 20 × (-2,58828) = -51,77 dBu
  //   6. Écart avec la valeur annoncée par le PRD : |-51,77 - (-51,8)| = 0,03 dB, sous 0,1 dB.
  it('un micro de 2 mV/Pa à 94 dB SPL (1 Pa) donne environ -51,8 dBu', () => {
    const zeroDbu = referenceQuantity('electrical-levels', 'zeroDbu'); // 0,775 V eff.
    const splAtOnePascal = referenceQuantity('reference-pressure', 'splAtOnePascal'); // 94 dB SPL
    // Test retouché au lot L1 : la sensibilité est celle de l'exemple du PRD (2 mV/Pa), écrite
    // ici. Elle n'est plus lue dans le catalogue, dont les valeurs suivent désormais D-030.
    const sensitivityMvPerPa = 2; // PRD, section 6 : « un micro de 2 mV/Pa »

    expect(splAtOnePascal.value).toBe(94);

    const pressurePa = 1; // 94 dB SPL = 1 Pa
    const voltageV = (sensitivityMvPerPa / 1000) * pressurePa; // mV vers V
    const levelDbu = 20 * Math.log10(voltageV / zeroDbu.value);

    expect(Math.abs(levelDbu - -51.8)).toBeLessThanOrEqual(0.1); // valeur annoncée par le PRD
    expect(Math.abs(levelDbu - -51.77)).toBeLessThanOrEqual(0.01); // valeur calculée à la main
  });

  // Calcul à la main : 94 dB SPL correspond-il à 1 Pa avec 0 dB SPL = 20 µPa ?
  //   p0 = 20 µPa = 0,00002 Pa
  //   L = 20 × log10(1 Pa / 0,00002 Pa) = 20 × log10(50 000) = 20 × 4,69897 = 93,98 dB SPL
  //   Écart avec 94 dB SPL : 0,02 dB, sous 0,1 dB.
  it('1 Pa correspond à 94 dB SPL avec 0 dB SPL = 20 µPa', () => {
    const zeroDbSpl = referenceQuantity('reference-pressure', 'zeroDbSpl'); // 20 µPa
    const splAtOnePascal = referenceQuantity('reference-pressure', 'splAtOnePascal'); // 94 dB SPL
    const referencePressurePa = zeroDbSpl.value * 1e-6; // µPa vers Pa
    const levelDbSpl = 20 * Math.log10(1 / referencePressurePa);

    expect(Math.abs(levelDbSpl - splAtOnePascal.value)).toBeLessThanOrEqual(0.1);
  });

  // Calcul à la main, conventions du PRD : « ligne pro à +4 dBu (1,228 V eff.), ligne grand public
  // à -10 dBV (0,316 V eff.) ».
  //   +4 dBu : U = 0,775 V × 10^(4 / 20) = 0,775 V × 1,58489 = 1,2283 V eff.
  //   -10 dBV : U = 1 V × 10^(-10 / 20) = 1 V × 0,316228 = 0,3162 V eff.
  it('les niveaux ligne correspondent aux tensions annoncées par le PRD, au millivolt près', () => {
    const zeroDbu = referenceQuantity('electrical-levels', 'zeroDbu'); // 0,775 V eff.
    const zeroDbv = referenceQuantity('electrical-levels', 'zeroDbv'); // 1 V eff.
    const professional = referenceQuantity('line-levels', 'professional'); // +4 dBu
    const consumer = referenceQuantity('line-levels', 'consumer'); // -10 dBV

    const professionalV = zeroDbu.value * 10 ** (professional.value / 20);
    const consumerV = zeroDbv.value * 10 ** (consumer.value / 20);

    expect(Math.abs(professionalV - 1.228)).toBeLessThanOrEqual(0.001);
    expect(Math.abs(consumerV - 0.316)).toBeLessThanOrEqual(0.001);
  });
});

describe("niveaux d'exercice (PRD, section 7)", () => {
  it("reprend les 5 niveaux du PRD, mot pour mot et dans l'ordre", () => {
    expect(exerciseLevels).toEqual(EXPECTED_LEVELS);
  });
});

describe('modules (PRD, section 3)', () => {
  it("reprend les 7 modules du PRD, mot pour mot et dans l'ordre", () => {
    expect(modules).toEqual(EXPECTED_MODULES);
  });

  it('la V1 livre exactement les deux premiers modules', () => {
    expect(modules.filter((module) => module.release === 'V1').map((module) => module.id)).toEqual([
      'conference',
      'concert-small',
    ]);
  });
});

describe('gammes de console (PRD, section 5)', () => {
  it("reprend les 4 gammes du PRD dans l'ordre : A1, A2, N1, N2", () => {
    expect(consoleRanges.map((range) => range.id)).toEqual(['A1', 'A2', 'N1', 'N2']);
  });

  it.each(EXPECTED_CONSOLE_RANGES)(
    '$id : nature, version, capacités et ergonomie du PRD',
    (expected) => {
      const range = findById(consoleRanges, expected.id);
      expect(range.label).toContain(expected.name);
      expect(range.kind).toBe(expected.kind);
      expect(range.release).toBe(expected.release);
      expect(range.capabilities).toBe(expected.capabilities);
      expect(range.ergonomics).toBe(expected.ergonomics);
    },
  );

  it('ne reprend pas la colonne « Inspirée de » : six champs par gamme, aucun nom de marque', () => {
    for (const range of consoleRanges) {
      expect(Object.keys(range).sort()).toEqual([
        'capabilities',
        'ergonomics',
        'id',
        'kind',
        'label',
        'release',
      ]);
    }
    expect(brandsFoundIn(JSON.stringify(consoleRanges))).toEqual([]);
  });
});

describe('catalogue de pannes de la V1 (PRD, section 7)', () => {
  it('contient 31 pannes : 11, 11 et 9 par catégorie', () => {
    expect(faults).toHaveLength(31);
    const count = (category: string) =>
      faults.filter((fault) => fault.category === category).length;
    expect(count('cabling-power-wireless')).toBe(11);
    expect(count('console')).toBe(11);
    expect(count('digital-pa-feedback')).toBe(9);
  });

  it("range les catégories dans l'ordre du PRD", () => {
    expect(faults.map((fault) => fault.category)).toEqual(
      EXPECTED_FAULTS.map((expected) => expected.category),
    );
  });

  it("reprend les 31 libellés du PRD, mot pour mot et dans l'ordre", () => {
    expect(faults.map((fault) => fault.label)).toEqual(
      EXPECTED_FAULTS.map((expected) => expected.fault[0]),
    );
  });

  it('reprend les 31 symptômes du PRD, mot pour mot, guillemets français compris', () => {
    expect(faults.map((fault) => fault.symptom)).toEqual(
      EXPECTED_FAULTS.map((expected) => expected.fault[1]),
    );
  });

  it('reprend le niveau minimal de chacune des 31 pannes', () => {
    // Le tableau écrit en dur et les trois tableaux détaillés doivent dire la même chose.
    expect(EXPECTED_FAULTS.map((expected) => expected.fault[2])).toEqual(EXPECTED_MIN_LEVELS);
    expect(faults.map((fault) => fault.minLevel)).toEqual(EXPECTED_MIN_LEVELS);
  });

  it('marque N1 les deux pannes propres à la console numérique compacte, et elles seules', () => {
    const marked = faults.filter((fault) => fault.consoleRange !== undefined);
    expect(marked.map((fault) => fault.label)).toEqual([
      "Patch logiciel d'entrée erroné (N1)",
      'Mauvaise couche ou banque de faders (N1)',
    ]);
    expect(marked.map((fault) => fault.consoleRange)).toEqual(['N1', 'N1']);
    for (const fault of marked) {
      expect(fault.category).toBe('console');
    }
  });

  it('marque V2 la panne du N-1, et elle seule ; toutes les autres sont en V1', () => {
    const later = faults.filter((fault) => fault.release !== 'V1');
    expect(later.map((fault) => fault.label)).toEqual([
      "N-1 de l'invité contenant sa propre voix (V2)",
    ]);
    expect(later.map((fault) => fault.release)).toEqual(['V2']);
    expect(faults.filter((fault) => fault.release === 'V1')).toHaveLength(30);
  });

  it('donne à chaque panne un identifiant unique en kebab-case', () => {
    for (const fault of faults) {
      expect(fault.id).toMatch(KEBAB_CASE);
    }
    expect(duplicates(faults.map((fault) => fault.id))).toEqual([]);
  });
});

// Bloc retouché au lot L1. Au lot L0, le catalogue se réduisait à un micro et à un câble
// d'exemple, et ces tests en fixaient le nombre et les valeurs (« le seul équipement », 2 mV/Pa,
// « aucune autre valeur numérique »). Le contrat du lot L1 (partie 3) étend le catalogue, et la
// décision D-030 aligne les valeurs des micros génériques sur des modèles courants : le nombre
// d'entrées et la sensibilité ne sont donc plus fixés ici. Ce qui reste vrai est gardé : le micro
// et le câble du lot L0 existent toujours, avec la même forme, et la sensibilité du micro reste
// signalée comme hypothèse. La règle « rien n'est inventé sans être signalé » est désormais
// vérifiée pour tout le catalogue par les tests D-012 de l1-content.test.ts.
describe("équipement et câble d'exemple du lot L0", () => {
  it('le micro dynamique chant du contrat du lot L0 est toujours au catalogue', () => {
    const microphone = findById(equipment, 'mic-dynamic-vocal');
    expect(microphone.family).toBe('microphone');
    expect(microphone.label).toBe('Micro dynamique chant');
    expect(microphone.behavior.trim().length).toBeGreaterThan(0);
  });

  it('sa sortie est un XLR 3 points mâle, signal micro, symétrique, de sensibilité en mV/Pa', () => {
    const port = findById(findById(equipment, 'mic-dynamic-vocal').ports, 'out');
    expect(port.label.trim().length).toBeGreaterThan(0);
    expect(port.connector).toBe('xlr3');
    expect(port.gender).toBe('male');
    expect(port.direction).toBe('out');
    expect(port.signal).toBe('mic');
    expect(port.balanced).toBe(true);
    expect(port.sensitivity?.unit).toBe('mV/Pa');
    expect(port.sensitivity?.value ?? 0).toBeGreaterThan(0);
  });

  it('la sensibilité du micro est signalée comme hypothèse du simulateur', () => {
    const microphone = findById(equipment, 'mic-dynamic-vocal');
    const assumption = microphone.assumptions.find(
      (candidate) => candidate.path === 'ports.out.sensitivity',
    );
    expect(assumption).toBeDefined();
    expect(assumption?.note.trim().length).toBeGreaterThan(0);
  });

  it('le câble XLR 3 points femelle vers mâle, symétrique, est toujours au catalogue', () => {
    const cable = findById(cables, 'xlr3-mf');
    expect(cable.label).toBe('Câble XLR 3 points');
    expect(cable.balanced).toBe(true);
    expect(cable.ends).toHaveLength(2);
    expect(cable.ends.map((end) => end.connector)).toEqual(['xlr3', 'xlr3']);
    expect(cable.ends.map((end) => end.gender).sort()).toEqual(['female', 'male']);
  });

  it('les données sont conformes aux types du moteur', () => {
    // Affectations contrôlées à la compilation : les données validées par les schémas Zod
    // doivent avoir les types du domaine définis par le moteur.
    const typedEquipment: readonly EquipmentDef[] = equipment;
    const typedCables: readonly CableDef[] = cables;
    expect(typedEquipment.length).toBeGreaterThanOrEqual(1);
    expect(typedCables.length).toBeGreaterThanOrEqual(1);
  });

  it('les gabarits de scène et les exercices guidés sont vides au lot L0', () => {
    expect(Array.isArray(stageTemplates)).toBe(true);
    expect(stageTemplates).toHaveLength(0);
    expect(Array.isArray(guidedExercises)).toBe(true);
    expect(guidedExercises).toHaveLength(0);
  });
});

describe('unicité des identifiants', () => {
  it("aucun identifiant n'est en double dans une collection", () => {
    const collections: [string, readonly (string | number)[]][] = [
      ['referenceValues', referenceValues.map((entry) => entry.id)],
      ['exerciseLevels', exerciseLevels.map((entry) => entry.level)],
      ['modules', modules.map((entry) => entry.id)],
      ['consoleRanges', consoleRanges.map((entry) => entry.id)],
      ['faults', faults.map((entry) => entry.id)],
      ['equipment', equipment.map((entry) => entry.id)],
      ['cables', cables.map((entry) => entry.id)],
      ['stageTemplates', stageTemplates.map((entry) => entry.id)],
      ['guidedExercises', guidedExercises.map((entry) => entry.id)],
    ];
    for (const [name, ids] of collections) {
      expect(duplicates(ids), name).toEqual([]);
    }
  });

  it('les identifiants des équipements, des câbles et des valeurs de référence sont en kebab-case', () => {
    const ids = [
      ...equipment.map((entry) => entry.id),
      ...cables.map((entry) => entry.id),
      ...referenceValues.map((entry) => entry.id),
      ...modules.map((entry) => entry.id),
    ];
    for (const id of ids) {
      expect(id).toMatch(KEBAB_CASE);
    }
  });

  it('les identifiants de port sont uniques dans chaque équipement', () => {
    for (const item of equipment) {
      expect(duplicates(item.ports.map((port) => port.id)), item.id).toEqual([]);
    }
  });
});

describe('schémas : chaque schéma accepte ses données', () => {
  const collections: [string, SchemaLike, readonly unknown[]][] = [
    ['referenceValueSchema', referenceValueSchema, referenceValues],
    ['exerciseLevelSchema', exerciseLevelSchema, exerciseLevels],
    ['moduleSchema', moduleSchema, modules],
    ['consoleRangeSchema', consoleRangeSchema, consoleRanges],
    ['faultSchema', faultSchema, faults],
    ['equipmentSchema', equipmentSchema, equipment],
    ['portSchema', portSchema, equipment.flatMap((item) => item.ports)],
    ['cableSchema', cableSchema, cables],
    ['stageTemplateSchema', stageTemplateSchema, stageTemplates],
    ['guidedExerciseSchema', guidedExerciseSchema, guidedExercises],
  ];

  it.each(collections)('%s accepte toutes les entrées de sa collection', (_name, schema, data) => {
    for (const entry of data) {
      expect(accepts(schema, entry), JSON.stringify(entry)).toBe(true);
    }
  });

  it.each(SCHEMA_CASES)("$name accepte un exemple écrit d'après le contrat", (testCase) => {
    expect(accepts(testCase.schema, testCase.valid)).toBe(true);
  });

  it('portSchema accepte un port qui utilise tous les champs facultatifs', () => {
    expect(accepts(portSchema, VALID_FULL_PORT)).toBe(true);
  });

  it('portSchema accepte un port réduit aux champs obligatoires', () => {
    expect(
      accepts(portSchema, {
        id: 'in',
        label: 'Entrée',
        connector: 'jack635-ts',
        direction: 'in',
        signal: 'instrument',
      }),
    ).toBe(true);
  });

  it('referenceValueSchema accepte une source avec adresse et un tableau de grandeurs vide', () => {
    expect(
      accepts(referenceValueSchema, {
        ...VALID_REFERENCE,
        quantities: [],
        source: { name: 'EBU R 128', url: EBU_R128_URL },
      }),
    ).toBe(true);
  });

  it('faultSchema accepte une panne marquée N1 et une panne prévue en V2', () => {
    expect(accepts(faultSchema, { ...VALID_FAULT, consoleRange: 'N1' })).toBe(true);
    expect(accepts(faultSchema, { ...VALID_FAULT, release: 'V2' })).toBe(true);
  });

  it('equipmentSchema accepte une description et des paramètres des trois natures', () => {
    expect(
      accepts(equipmentSchema, {
        ...VALID_EQUIPMENT,
        description: 'Micro de test pour le schéma.',
        params: [
          { id: 'switch', label: 'Interrupteur', kind: 'boolean', default: true },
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
            id: 'pattern',
            label: 'Directivité',
            kind: 'enum',
            default: 'cardioid',
            options: [
              { value: 'cardioid', label: 'Cardioïde' },
              { value: 'omni', label: 'Omnidirectionnel' },
            ],
          },
        ],
      }),
    ).toBe(true);
  });

  // Lot L2 (contrat du lot L2, parties 2.2 et 3, point 1) : l'exemple porte « lengthsM », devenu
  // obligatoire.
  it('cableSchema accepte un câble asymétrique dont les extrémités sont sans genre', () => {
    expect(
      accepts(cableSchema, {
        id: 'test-jack',
        label: 'Câble jack',
        ends: [{ connector: 'jack635-ts' }, { connector: 'jack635-ts' }],
        balanced: false,
        lengthsM: [3],
      }),
    ).toBe(true);
  });
});

describe('schémas : listes de constantes du moteur', () => {
  it('portSchema accepte chaque connecteur, chaque genre, chaque sens et chaque nature de signal', () => {
    for (const connector of CONNECTORS) {
      expect(accepts(portSchema, { ...VALID_PORT, connector }), connector).toBe(true);
    }
    for (const gender of CONNECTOR_GENDERS) {
      expect(accepts(portSchema, { ...VALID_PORT, gender }), gender).toBe(true);
    }
    for (const direction of PORT_DIRECTIONS) {
      expect(accepts(portSchema, { ...VALID_PORT, direction }), direction).toBe(true);
    }
    for (const signal of SIGNAL_KINDS) {
      expect(accepts(portSchema, { ...VALID_PORT, signal }), signal).toBe(true);
    }
  });

  it('portSchema accepte chaque unité de niveau et de sensibilité, et aucune autre', () => {
    for (const unit of LEVEL_UNITS) {
      expect(accepts(portSchema, { ...VALID_PORT, nominalLevel: { value: 0, unit } }), unit).toBe(
        true,
      );
    }
    for (const unit of SENSITIVITY_UNITS) {
      expect(accepts(portSchema, { ...VALID_PORT, sensitivity: { value: 1, unit } }), unit).toBe(
        true,
      );
    }
    expect(accepts(portSchema, { ...VALID_PORT, nominalLevel: { value: 0, unit: 'dBm' } })).toBe(
      false,
    );
    expect(accepts(portSchema, { ...VALID_PORT, sensitivity: { value: 1, unit: 'V/Pa' } })).toBe(
      false,
    );
  });

  it('equipmentSchema accepte chacune des 9 familles', () => {
    for (const family of EQUIPMENT_FAMILIES) {
      expect(accepts(equipmentSchema, { ...VALID_EQUIPMENT, family }), family).toBe(true);
    }
  });

  it('referenceValueSchema accepte chaque provenance sourcée', () => {
    for (const provenance of PROVENANCES.filter((value) => value !== 'hypothese')) {
      expect(accepts(referenceValueSchema, { ...VALID_REFERENCE, provenance }), provenance).toBe(
        true,
      );
    }
  });

  it('cableSchema accepte chaque connecteur à ses extrémités', () => {
    for (const connector of CONNECTORS) {
      expect(
        accepts(cableSchema, { ...VALID_CABLE, ends: [{ connector }, { connector }] }),
        connector,
      ).toBe(true);
    }
  });
});

describe('schémas : refus des données fausses', () => {
  it.each(SCHEMA_CASES)('$name refuse une clé inconnue', (testCase) => {
    expect(accepts(testCase.schema, { ...testCase.valid, cleInconnue: 'valeur' })).toBe(false);
  });

  it.each(SCHEMA_CASES)('$name refuse un type faux', (testCase) => {
    expect(accepts(testCase.schema, { ...testCase.valid, ...testCase.wrongType })).toBe(false);
  });

  it.each(SCHEMA_CASES)('$name refuse une valeur hors liste', (testCase) => {
    expect(accepts(testCase.schema, { ...testCase.valid, ...testCase.outOfList })).toBe(false);
  });

  it.each(SCHEMA_CASES)('$name refuse un champ obligatoire absent', (testCase) => {
    expect(accepts(testCase.schema, without(testCase.valid, testCase.requiredField))).toBe(false);
  });

  it.each(SCHEMA_CASES)("$name refuse ce qui n'est pas un objet", (testCase) => {
    for (const data of [null, undefined, 42, 'texte', true, [], [testCase.valid]]) {
      expect(accepts(testCase.schema, data), JSON.stringify(data)).toBe(false);
    }
  });

  it('les objets imbriqués sont stricts eux aussi', () => {
    expect(
      accepts(referenceValueSchema, {
        ...VALID_REFERENCE,
        source: { name: 'IEC 61938', cleInconnue: 'valeur' },
      }),
    ).toBe(false);
    expect(
      accepts(referenceValueSchema, {
        ...VALID_REFERENCE,
        quantities: [{ key: 'nominal', value: 48, unit: 'V', cleInconnue: 'valeur' }],
      }),
    ).toBe(false);
    expect(
      accepts(equipmentSchema, {
        ...VALID_EQUIPMENT,
        ports: [{ ...VALID_PORT, cleInconnue: 'valeur' }],
      }),
    ).toBe(false);
    expect(
      accepts(portSchema, {
        ...VALID_PORT,
        sensitivity: { value: 2, unit: 'mV/Pa', cleInconnue: 'valeur' },
      }),
    ).toBe(false);
    // Lot L2 (contrat du lot L2, parties 2.2 et 3, point 1) : témoin ajouté. L'exemple, qui porte
    // maintenant « lengthsM », est accepté : le refus ne vient que de la clé inconnue.
    expect(accepts(cableSchema, VALID_CABLE)).toBe(true);
    expect(
      accepts(cableSchema, {
        ...VALID_CABLE,
        ends: [
          { connector: 'xlr3', gender: 'female', cleInconnue: 'valeur' },
          { connector: 'xlr3', gender: 'male' },
        ],
      }),
    ).toBe(false);
  });

  it("exerciseLevelSchema n'accepte que les niveaux 1 à 5", () => {
    for (const level of [1, 2, 3, 4, 5]) {
      expect(accepts(exerciseLevelSchema, { ...VALID_LEVEL, level }), String(level)).toBe(true);
    }
    for (const level of [0, 6, -1, 2.5]) {
      expect(accepts(exerciseLevelSchema, { ...VALID_LEVEL, level }), String(level)).toBe(false);
    }
  });

  it("faultSchema n'accepte que les niveaux minimaux 1 à 5, la gamme N1 et les versions V1 et V2", () => {
    for (const minLevel of [0, 6, 2.5]) {
      expect(accepts(faultSchema, { ...VALID_FAULT, minLevel }), String(minLevel)).toBe(false);
    }
    expect(accepts(faultSchema, { ...VALID_FAULT, consoleRange: 'Z9' })).toBe(false);
    expect(accepts(faultSchema, { ...VALID_FAULT, release: 'V9' })).toBe(false);
  });

  it("moduleSchema et consoleRangeSchema n'acceptent que les versions et les gammes du PRD", () => {
    for (const release of ['V1', 'V2', 'V3']) {
      expect(accepts(moduleSchema, { ...VALID_MODULE, release }), release).toBe(true);
    }
    expect(accepts(moduleSchema, { ...VALID_MODULE, release: 'V4' })).toBe(false);
    for (const id of ['A1', 'A2', 'N1', 'N2']) {
      expect(accepts(consoleRangeSchema, { ...VALID_CONSOLE_RANGE, id }), id).toBe(true);
    }
    expect(accepts(consoleRangeSchema, { ...VALID_CONSOLE_RANGE, id: 'A3' })).toBe(false);
    expect(accepts(consoleRangeSchema, { ...VALID_CONSOLE_RANGE, release: 'V9' })).toBe(false);
  });

  // Lot L2 (contrat du lot L2, parties 2.2 et 3, point 1) : témoin ajouté. Avec deux extrémités,
  // l'exemple (qui porte « lengthsM ») est accepté : le refus ne vient que du nombre d'extrémités.
  it('cableSchema exige exactement deux extrémités', () => {
    const end = { connector: 'xlr3', gender: 'male' };
    expect(accepts(cableSchema, { ...VALID_CABLE, ends: [end, end] })).toBe(true);
    expect(accepts(cableSchema, { ...VALID_CABLE, ends: [end] })).toBe(false);
    expect(accepts(cableSchema, { ...VALID_CABLE, ends: [end, end, end] })).toBe(false);
  });

  it('stageTemplateSchema et guidedExerciseSchema exigent un module existant', () => {
    for (const module of EXPECTED_MODULES) {
      expect(
        accepts(stageTemplateSchema, { ...VALID_STAGE_TEMPLATE, module: module.id }),
        module.id,
      ).toBe(true);
      expect(
        accepts(guidedExerciseSchema, { ...VALID_GUIDED_EXERCISE, module: module.id }),
        module.id,
      ).toBe(true);
    }
    expect(accepts(stageTemplateSchema, { ...VALID_STAGE_TEMPLATE, module: 'Conférence' })).toBe(
      false,
    );
    expect(
      accepts(guidedExerciseSchema, { ...VALID_GUIDED_EXERCISE, module: 'module-inexistant' }),
    ).toBe(false);
  });

  it("guidedExerciseSchema n'accepte que les niveaux 1 à 5", () => {
    for (const level of [1, 2, 3, 4, 5]) {
      expect(
        accepts(guidedExerciseSchema, { ...VALID_GUIDED_EXERCISE, level }),
        String(level),
      ).toBe(true);
    }
    for (const level of [0, 6, 1.5]) {
      expect(
        accepts(guidedExerciseSchema, { ...VALID_GUIDED_EXERCISE, level }),
        String(level),
      ).toBe(false);
    }
  });
});

describe("schémas : règles propres à l'équipement", () => {
  it('refuse deux ports de même identifiant', () => {
    expect(
      accepts(equipmentSchema, {
        ...VALID_EQUIPMENT,
        ports: [VALID_PORT, { ...VALID_FULL_PORT, id: 'out' }],
      }),
    ).toBe(false);
  });

  it("accepte deux ports d'identifiants différents", () => {
    expect(
      accepts(equipmentSchema, {
        ...VALID_EQUIPMENT,
        ports: [VALID_PORT, VALID_FULL_PORT],
        assumptions: [
          { path: 'ports.out.sensitivity', note: 'Sensibilité supposée.' },
          ...FULL_PORT_ASSUMPTIONS,
        ],
      }),
    ).toBe(true);
  });

  it("refuse une hypothèse dont le chemin désigne un port qui n'existe pas", () => {
    expect(
      accepts(equipmentSchema, {
        ...VALID_EQUIPMENT,
        assumptions: [
          { path: 'ports.out.sensitivity', note: 'Sensibilité supposée.' },
          { path: 'ports.absent.sensitivity', note: 'Port inexistant.' },
        ],
      }),
    ).toBe(false);
  });

  it("refuse une hypothèse dont le chemin désigne un champ que le port n'a pas", () => {
    // Le port d'exemple n'a pas d'impédance.
    expect(
      accepts(equipmentSchema, {
        ...VALID_EQUIPMENT,
        assumptions: [
          { path: 'ports.out.sensitivity', note: 'Sensibilité supposée.' },
          { path: 'ports.out.impedanceOhm', note: 'Champ absent.' },
        ],
      }),
    ).toBe(false);
  });

  it("refuse une hypothèse dont le chemin ne désigne rien dans l'équipement", () => {
    expect(
      accepts(equipmentSchema, {
        ...VALID_EQUIPMENT,
        assumptions: [
          { path: 'ports.out.sensitivity', note: 'Sensibilité supposée.' },
          { path: 'champ.inexistant', note: 'Chemin sans objet.' },
        ],
      }),
    ).toBe(false);
  });

  it('accepte une hypothèse sur un champ présent du second port', () => {
    expect(
      accepts(equipmentSchema, {
        ...VALID_EQUIPMENT,
        ports: [VALID_PORT, VALID_FULL_PORT],
        assumptions: [
          { path: 'ports.out.sensitivity', note: 'Sensibilité supposée.' },
          ...FULL_PORT_ASSUMPTIONS,
        ],
      }),
    ).toBe(true);
  });
});

describe('parseContent et ContentError', () => {
  it('rend les données quand elles sont conformes au schéma', () => {
    expect(parseContent(referenceValueSchema, VALID_REFERENCE, 'fichier.json')).toEqual(
      VALID_REFERENCE,
    );
    expect(parseContent(faultSchema, VALID_FAULT, 'fichier.json')).toEqual(VALID_FAULT);
  });

  it('ContentError est une erreur qui porte la liste des problèmes', () => {
    const error = contentErrorOf(referenceValueSchema, {
      ...VALID_REFERENCE,
      provenance: 'rumeur',
    });
    expect(error).toBeInstanceOf(Error);
    expect(Array.isArray(error.issues)).toBe(true);
    expect(error.issues.length).toBeGreaterThan(0);
    expect(error.message.trim().length).toBeGreaterThan(0);
  });

  it('chaque ligne commence par la source et contient le chemin du champ fautif', () => {
    const error = contentErrorOf(referenceValueSchema, {
      ...VALID_REFERENCE,
      provenance: 'rumeur',
    });
    expect(error.issues).toHaveLength(1);
    // Forme attendue : "<source> : <chemin> : <message>".
    expect(error.issues[0]).toMatch(/^fichier\.json : provenance : \S/);
  });

  it("le chemin d'un champ imbriqué nomme chaque niveau", () => {
    const error = contentErrorOf(referenceValueSchema, {
      ...VALID_REFERENCE,
      source: { name: 42 },
    });
    expect(error.issues).toHaveLength(1);
    expect(error.issues[0]).toMatch(/^fichier\.json : source\W+name\W* : \S/);
  });

  it("le chemin d'un élément de tableau contient son rang", () => {
    const error = contentErrorOf(referenceValueSchema, {
      ...VALID_REFERENCE,
      quantities: [
        { key: 'nominal', value: 48, unit: 'V' },
        { key: 'tolerance', value: 'quatre', unit: 'V' },
      ],
    });
    expect(error.issues).toHaveLength(1);
    expect(error.issues[0]).toMatch(/^fichier\.json : quantities\W+1\W+value\W* : \S/);
  });

  it('donne une ligne par problème', () => {
    const error = contentErrorOf(faultSchema, {
      ...VALID_FAULT,
      category: 'autre',
      minLevel: 9,
      label: 42,
    });
    expect(error.issues).toHaveLength(3);
    for (const line of error.issues) {
      expect(line.startsWith('fichier.json : ')).toBe(true);
    }
    for (const field of ['category', 'minLevel', 'label']) {
      expect(
        error.issues.filter((line) => line.startsWith(`fichier.json : ${field} : `)),
        field,
      ).toHaveLength(1);
    }
  });

  it('signale une clé inconnue en la nommant', () => {
    const error = contentErrorOf(moduleSchema, { ...VALID_MODULE, cleInconnue: 'valeur' });
    expect(error.issues).toHaveLength(1);
    expect(error.issues[0]?.startsWith('fichier.json : ')).toBe(true);
    expect(error.issues[0]).toContain('cleInconnue');
  });

  it("reprend le nom de la source donné par l'appelant", () => {
    try {
      parseContent(moduleSchema, { ...VALID_MODULE, release: 'V9' }, 'data/modules.json');
    } catch (error) {
      expect(error).toBeInstanceOf(ContentError);
      const issues = error instanceof ContentError ? error.issues : [];
      expect(issues).toHaveLength(1);
      expect(issues[0]).toMatch(/^data\/modules\.json : release : \S/);
      return;
    }
    throw new Error("parseContent n'a pas levé ContentError");
  });

  it('lève ContentError pour des données qui ne sont pas un objet', () => {
    for (const data of [null, undefined, 'texte', 42, []]) {
      const error = contentErrorOf(moduleSchema, data);
      expect(error.issues.length).toBeGreaterThan(0);
      for (const line of error.issues) {
        expect(line.startsWith('fichier.json : ')).toBe(true);
      }
    }
  });

  it('les messages de validation ne sont pas ceux de Zod en anglais', () => {
    const errors = [
      contentErrorOf(referenceValueSchema, { ...VALID_REFERENCE, provenance: 'rumeur' }),
      contentErrorOf(referenceValueSchema, { ...VALID_REFERENCE, label: 42 }),
      contentErrorOf(moduleSchema, { ...VALID_MODULE, cleInconnue: 'valeur' }),
      contentErrorOf(moduleSchema, without(VALID_MODULE, 'label')),
      contentErrorOf(exerciseLevelSchema, { ...VALID_LEVEL, level: 9 }),
    ];
    for (const error of errors) {
      for (const line of error.issues) {
        expect(line).not.toMatch(ENGLISH_ZOD_MESSAGES);
      }
    }
  });
});

describe('fichiers de données (packages/content/data)', () => {
  const files = listFiles(dataDir);
  const jsonFiles = files.filter((file) => file.endsWith('.json'));

  it('les données sont des fichiers JSON lisibles', () => {
    expect(jsonFiles.length).toBeGreaterThan(0);
    for (const file of jsonFiles) {
      expect(() => JSON.parse(readFileSync(file, 'utf8')) as unknown, file).not.toThrow();
    }
  });

  it('les données exportées par le paquet viennent de ces fichiers', () => {
    const strings = new Set<string>();
    for (const file of jsonFiles) {
      collectStrings(JSON.parse(readFileSync(file, 'utf8')) as unknown, strings);
    }
    // Un repère par collection non vide.
    const landmarks = [
      'alignment-level',
      'Réglage guidé',
      'concert-small',
      'Une commande par fonction, tout visible',
      'Câble XLR avec un point coupé',
      'mic-dynamic-vocal',
      'xlr3-mf',
    ];
    for (const landmark of landmarks) {
      expect(strings.has(landmark), landmark).toBe(true);
    }
  });

  it('aucun fichier de données ne contient un nom de marque cité par le PRD', () => {
    expect(files.length).toBeGreaterThan(0);
    for (const file of files) {
      expect(brandsFoundIn(readFileSync(file, 'utf8')), file).toEqual([]);
    }
  });

  it('aucune donnée exportée ne contient un nom de marque cité par le PRD', () => {
    const exported = JSON.stringify([
      referenceValues,
      exerciseLevels,
      modules,
      consoleRanges,
      faults,
      equipment,
      cables,
      stageTemplates,
      guidedExercises,
      // Exports ajoutés au lot L1.
      sourceProfiles,
      engineSettings,
      referenceCases,
    ]);
    expect(brandsFoundIn(exported)).toEqual([]);
  });
});
