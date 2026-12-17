// Catalogues et installations de test du lot L1 (moteur de signal).
//
// Les tests d'acceptation du moteur ne dépendent pas du catalogue réel du paquet de contenu : ils
// construisent ici de petits appareils dont chaque valeur est choisie pour le calcul à la main.
// Ces valeurs sont des DONNÉES DE TEST : elles ne décrivent aucun appareil réel.
//
// Tout est écrit d'après les formes du contrat (docs/lots/L1-contrat.md, parties 2.2 et 2.3).
import { expect } from 'vitest';
import type {
  AcousticSource,
  CableDef,
  CableInstance,
  Catalog,
  DeviceInstance,
  EngineSettings,
  EquipmentDef,
  Installation,
  InstallationState,
  ParamDef,
  PhantomNeed,
  Placement,
  PortDef,
  PortRef,
  PortState,
  SignalAtPort,
  SignalKind,
  SourceProfile,
} from '@labo-sono/engine';

// Tolérance des tests unitaires du moteur : 0,001 dB (contrat, partie 8, point 39). Les valeurs
// attendues sont posées à la main avec quatre décimales : leur arrondi pèse 0,00005 dB au plus.
// Le critère du PRD (section 11 : « 50 cas retrouvés à 0,1 dB près ») reste celui des 50 cas de
// référence, vérifiés dans packages/content/tests/reference-cases.test.ts.
export const TOLERANCE_DB = 0.001;

// Écart admis quand la valeur attendue est celle qu'annonce le PRD, écrite avec une seule décimale
// (« environ -51,8 dBu »).
export const PRD_ROUNDING_DB = 0.1;

// Réglages du moteur : valeurs du contrat (partie 2.2), elles-mêmes tirées du PRD et des réponses
// d'Hervé (D-028).
export const SETTINGS: EngineSettings = {
  alignmentDbuAt0Dbfs: 18, // -18 dBFS correspond à 0 dBu (PRD, EBU R 68)
  targetPeakDbfs: { min: -18, max: -6 }, // PRD
  targetPeakDbu: { min: 0, max: 9 }, // réponse A
  lowPeakBelowDbfs: -18, // réponse C
  unbalancedMaxLengthM: 6, // réponse E
  minLoadToSourceRatio: 5, // réponse F
  minDistanceM: 0.05, // réponse G
  // Réglages ajoutés au lot L2 (contrat du lot L2, parties 2.2 et 7.4 ; D-041, D-042).
  impedanceFaultRatio: 1, // sous ce rapport charge/source : défaut « impedance »
  maxAimDistanceM: 10, // distance maximale d'une visée
  gridM: 0.25, // pas de la grille du plan
};

// Mots anglais qui trahissent un message non traduit (même garde-fou qu'au lot L0).
export const ENGLISH_WORDS =
  /\b(invalid|unknown|request|requests|expected|missing|unsupported|must|should|cannot|not|found|error|port is|already|occupied|mismatch)\b/i;

// Écriture interdite par D-029 : un signe « = » entre un niveau numérique et un niveau analogique.
export const EQUALS_BETWEEN_DOMAINS =
  /dBFS\s*=|=\s*[+-]?\d+(?:[.,]\d+)?\s*dBFS|dBFS[^.;]*=[^.;]*dBu/;

// ---------------------------------------------------------------------------------------------
// Profils de source
// ---------------------------------------------------------------------------------------------

// Profil électrique : niveau moyen à vide « mediumMean » à l'effort moyen, 10 dB de moins à
// l'effort faible, 10 dB de plus à l'effort fort.
export function electricProfile(
  id: string,
  mediumMean: number,
  crestDb = 0,
  unit: 'dBu' | 'dBV' = 'dBu',
): SourceProfile {
  return {
    id,
    label: `Source électrique de test ${id}`,
    kind: 'electric',
    unit,
    mean: { low: mediumMean - 10, medium: mediumMean, high: mediumMean + 10 },
    crestDb,
    assumptions: [],
  };
}

// Profil acoustique : niveau moyen à 1 m en dB SPL, mêmes écarts de 10 dB entre les efforts.
export function acousticProfile(id: string, mediumMean: number, crestDb = 0): SourceProfile {
  return {
    id,
    label: `Source acoustique de test ${id}`,
    kind: 'acoustic',
    unit: 'dB SPL',
    mean: { low: mediumMean - 10, medium: mediumMean, high: mediumMean + 10 },
    crestDb,
    assumptions: [],
  };
}

// ---------------------------------------------------------------------------------------------
// Équipements
// ---------------------------------------------------------------------------------------------

const EFFORT_PARAM: ParamDef = {
  id: 'effort',
  label: 'Niveau de jeu',
  kind: 'enum',
  default: 'medium',
  options: [
    { value: 'low', label: 'Faible' },
    { value: 'medium', label: 'Moyen' },
    { value: 'high', label: 'Fort' },
  ],
};

function booleanParam(id: string, label: string): ParamDef {
  return { id, label, kind: 'boolean', default: false };
}

interface SourceOptions {
  id: string;
  profile: string;
  signal?: SignalKind;
  impedanceOhm?: number;
  balanced?: boolean;
}

// Source électrique : un générateur sur le port « out » (XLR mâle). Par défaut : ligne, 1 kΩ,
// symétrique.
export function electricSource(options: SourceOptions): EquipmentDef {
  return {
    id: options.id,
    family: 'source',
    label: `Source de test ${options.id}`,
    ports: [
      {
        id: 'out',
        label: 'Sortie',
        connector: 'xlr3',
        gender: 'male',
        direction: 'out',
        signal: options.signal ?? 'line',
        balanced: options.balanced ?? true,
        impedanceOhm: options.impedanceOhm ?? 1000,
      },
    ],
    params: [EFFORT_PARAM],
    behavior: 'test-source',
    paths: [],
    generators: [
      { kind: 'electric', port: 'out', profile: options.profile, effortParam: 'effort' },
    ],
    phantomSupplies: [],
    assumptions: [],
  };
}

interface MicrophoneOptions {
  id: string;
  sensitivityMvPa?: number;
  impedanceOhm?: number;
  phantom?: PhantomNeed;
  maxSplDb?: number;
}

// Micro : une capsule sur le port « out » (XLR mâle, symétrique). Par défaut : 2 mV/Pa (exemple du
// PRD, section 6) et 200 Ω.
export function microphone(options: MicrophoneOptions): EquipmentDef {
  const out: PortDef = {
    id: 'out',
    label: 'Sortie micro',
    connector: 'xlr3',
    gender: 'male',
    direction: 'out',
    signal: 'mic',
    balanced: true,
    impedanceOhm: options.impedanceOhm ?? 200,
    sensitivity: { value: options.sensitivityMvPa ?? 2, unit: 'mV/Pa' },
  };
  if (options.phantom !== undefined) {
    out.phantom = options.phantom;
  }
  return {
    id: options.id,
    family: 'microphone',
    label: `Micro de test ${options.id}`,
    ports: [out],
    params: [],
    behavior: 'test-microphone',
    paths: [],
    generators: [
      options.maxSplDb === undefined
        ? { kind: 'capsule', port: 'out' }
        : { kind: 'capsule', port: 'out', maxSplDb: options.maxSplDb },
    ],
    phantomSupplies: [],
    assumptions: [],
  };
}

interface PreampOptions {
  id: string;
  inSignal?: SignalKind;
  inImpedanceOhm?: number;
  inMaxLevelDbu?: number;
  outMaxLevelDbu?: number;
}

// Préampli : entrée « in » (XLR femelle, micro, 2 kΩ par défaut), sortie « out » (XLR mâle, ligne,
// 100 Ω). Chemin actif : atténuateur de 20 dB, gain, inversion de polarité, coupure. Le 48 V est
// fourni sur « in » quand le paramètre « phantom » est vrai.
export function preamp(options: PreampOptions): EquipmentDef {
  const input: PortDef = {
    id: 'in',
    label: 'Entrée',
    connector: 'xlr3',
    gender: 'female',
    direction: 'in',
    signal: options.inSignal ?? 'mic',
    balanced: true,
    impedanceOhm: options.inImpedanceOhm ?? 2000,
  };
  if (options.inMaxLevelDbu !== undefined) {
    input.maxLevel = { value: options.inMaxLevelDbu, unit: 'dBu' };
  }
  const output: PortDef = {
    id: 'out',
    label: 'Sortie',
    connector: 'xlr3',
    gender: 'male',
    direction: 'out',
    signal: 'line',
    balanced: true,
    impedanceOhm: 100,
  };
  if (options.outMaxLevelDbu !== undefined) {
    output.maxLevel = { value: options.outMaxLevelDbu, unit: 'dBu' };
  }
  return {
    id: options.id,
    family: 'console',
    label: `Préampli de test ${options.id}`,
    ports: [input, output],
    params: [
      { id: 'gain', label: 'Gain', kind: 'number', default: 0, min: -20, max: 80, unit: 'dB' },
      booleanParam('pad', 'Atténuateur'),
      booleanParam('polarity', 'Inversion de polarité'),
      booleanParam('mute', 'Coupure'),
      booleanParam('phantom', '48 V'),
    ],
    behavior: 'test-preamp',
    paths: [
      {
        from: 'in',
        to: 'out',
        coupling: 'active',
        stages: [
          { kind: 'pad', db: 20, when: { param: 'pad' } },
          { kind: 'gain', db: { param: 'gain' } },
          { kind: 'polarity', when: { param: 'polarity' } },
          { kind: 'mute', when: { param: 'mute' } },
        ],
      },
    ],
    generators: [],
    phantomSupplies: [{ ports: ['in'], when: { param: 'phantom' } }],
    assumptions: [],
  };
}

interface StageOptions {
  id: string;
  signal?: SignalKind;
  impedanceOhm?: number;
  balanced?: boolean;
  inMaxLevelDbu?: number;
  outMaxLevelDbu?: number;
  outPhantom?: PhantomNeed;
  // Étages du chemin actif ; aucun par défaut (gain unité).
  stages?: EquipmentDef['paths'][number]['stages'];
}

// Étage actif à gain unité : entrée « in » (XLR femelle, 10 kΩ par défaut), sortie « out » (XLR
// mâle, 100 Ω), de même nature. Sert d'entrée ligne générique : son entrée est sans ambiguïté une
// « entrée active », puisqu'un chemin actif en part.
export function activeStage(options: StageOptions): EquipmentDef {
  const signal = options.signal ?? 'line';
  const input: PortDef = {
    id: 'in',
    label: 'Entrée',
    connector: 'xlr3',
    gender: 'female',
    direction: 'in',
    signal,
    balanced: options.balanced ?? true,
    impedanceOhm: options.impedanceOhm ?? 10000,
  };
  if (options.inMaxLevelDbu !== undefined) {
    input.maxLevel = { value: options.inMaxLevelDbu, unit: 'dBu' };
  }
  const output: PortDef = {
    id: 'out',
    label: 'Sortie',
    connector: 'xlr3',
    gender: 'male',
    direction: 'out',
    signal,
    balanced: true,
    impedanceOhm: 100,
  };
  if (options.outMaxLevelDbu !== undefined) {
    output.maxLevel = { value: options.outMaxLevelDbu, unit: 'dBu' };
  }
  if (options.outPhantom !== undefined) {
    output.phantom = options.outPhantom;
  }
  return {
    id: options.id,
    family: 'processing',
    label: `Étage de test ${options.id}`,
    ports: [input, output],
    params: [],
    behavior: 'test-stage',
    paths: [{ from: 'in', to: 'out', coupling: 'active', stages: options.stages ?? [] }],
    generators: [],
    phantomSupplies: [],
    assumptions: [],
  };
}

// Convertisseur analogique vers numérique : entrée ligne « in » (10 kΩ), sortie numérique « out ».
export function adConverter(id: string): EquipmentDef {
  return {
    id,
    family: 'transport',
    label: `Convertisseur A/N de test ${id}`,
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
        label: 'Sortie numérique',
        connector: 'bnc',
        direction: 'out',
        signal: 'digital',
      },
    ],
    params: [],
    behavior: 'test-adc',
    paths: [{ from: 'in', to: 'out', coupling: 'active', stages: [{ kind: 'adc' }] }],
    generators: [],
    phantomSupplies: [],
    assumptions: [],
  };
}

// Convertisseur numérique vers analogique : entrée numérique « in », sortie ligne « out » (100 Ω).
export function daConverter(id: string): EquipmentDef {
  return {
    id,
    family: 'transport',
    label: `Convertisseur N/A de test ${id}`,
    ports: [
      { id: 'in', label: 'Entrée numérique', connector: 'bnc', direction: 'in', signal: 'digital' },
      {
        id: 'out',
        label: 'Sortie ligne',
        connector: 'xlr3',
        gender: 'male',
        direction: 'out',
        signal: 'line',
        balanced: true,
        impedanceOhm: 100,
      },
    ],
    params: [],
    behavior: 'test-dac',
    paths: [{ from: 'in', to: 'out', coupling: 'active', stages: [{ kind: 'dac' }] }],
    generators: [],
    phantomSupplies: [],
    assumptions: [],
  };
}

// Boîte de direct passive : transformateur de rapport n:1 entre « in » (jack, instrument,
// asymétrique) et « out » (XLR mâle, micro, symétrique). Chemin passif non transparent : la nature
// du signal change.
export function passiveDi(id: string, ratio: number): EquipmentDef {
  return {
    id,
    family: 'transport',
    label: `Boîte de direct passive de test ${id}`,
    ports: [
      {
        id: 'in',
        label: 'Entrée instrument',
        connector: 'jack635-ts',
        direction: 'in',
        signal: 'instrument',
        balanced: false,
      },
      {
        id: 'out',
        label: 'Sortie micro',
        connector: 'xlr3',
        gender: 'male',
        direction: 'out',
        signal: 'mic',
        balanced: true,
      },
    ],
    params: [],
    behavior: 'test-passive-di',
    paths: [
      { from: 'in', to: 'out', coupling: 'passive', stages: [{ kind: 'transformer', ratio }] },
    ],
    generators: [],
    phantomSupplies: [],
    assumptions: [],
  };
}

// Splitter passif : « in » vers « direct » par un fil, « in » vers « iso » par un transformateur
// de rapport « isoRatio »:1 (1:1 par défaut). Les deux chemins sont transparents (la nature du
// signal ne change pas).
export function splitter(id: string, isoRatio = 1): EquipmentDef {
  const port = (portId: string, direction: 'in' | 'out'): PortDef => ({
    id: portId,
    label: portId,
    connector: 'xlr3',
    gender: direction === 'in' ? 'female' : 'male',
    direction,
    signal: 'mic',
    balanced: true,
  });
  return {
    id,
    family: 'transport',
    label: `Splitter passif de test ${id}`,
    ports: [port('in', 'in'), port('direct', 'out'), port('iso', 'out')],
    params: [],
    behavior: 'test-splitter',
    paths: [
      { from: 'in', to: 'direct', coupling: 'passive', transparent: true, stages: [] },
      {
        from: 'in',
        to: 'iso',
        coupling: 'passive',
        transparent: true,
        stages: [{ kind: 'transformer', ratio: isoRatio }],
      },
    ],
    generators: [],
    phantomSupplies: [],
    assumptions: [],
  };
}

interface PassiveBoxOptions {
  id: string;
  inSignal?: SignalKind;
  outSignal?: SignalKind;
  // Absent : le chemin n'est pas transparent (le signal prend la nature du port de sortie).
  transparent?: boolean;
  stages?: EquipmentDef['paths'][number]['stages'];
}

// Boîtier passif à une entrée « in » (XLR femelle) et une sortie « out » (XLR mâle), symétriques,
// reliées par un seul chemin passif. Sert aux adaptateurs de test : inverseur de polarité,
// atténuateur en ligne, boîtier non transparent sans transformateur.
export function passiveBox(options: PassiveBoxOptions): EquipmentDef {
  const path: EquipmentDef['paths'][number] = {
    from: 'in',
    to: 'out',
    coupling: 'passive',
    stages: options.stages ?? [],
  };
  if (options.transparent !== undefined) {
    path.transparent = options.transparent;
  }
  return {
    id: options.id,
    family: 'transport',
    label: `Boîtier passif de test ${options.id}`,
    ports: [
      {
        id: 'in',
        label: 'Entrée',
        connector: 'xlr3',
        gender: 'female',
        direction: 'in',
        signal: options.inSignal ?? 'mic',
        balanced: true,
      },
      {
        id: 'out',
        label: 'Sortie',
        connector: 'xlr3',
        gender: 'male',
        direction: 'out',
        signal: options.outSignal ?? options.inSignal ?? 'mic',
        balanced: true,
      },
    ],
    params: [],
    behavior: 'test-passive-box',
    paths: [path],
    generators: [],
    phantomSupplies: [],
    assumptions: [],
  };
}

// Câble en Y ou boîtier de couplage passif : chaque entrée est reliée à chaque sortie par un fil
// (chemin passif transparent, sans étage). Tous ses ports sont donc sur le même réseau.
export function passiveHub(id: string, inputs: string[], outputs: string[]): EquipmentDef {
  const port = (portId: string, direction: 'in' | 'out'): PortDef => ({
    id: portId,
    label: portId,
    connector: 'xlr3',
    gender: direction === 'in' ? 'female' : 'male',
    direction,
    signal: 'line',
    balanced: true,
  });
  return {
    id,
    family: 'transport',
    label: `Couplage passif de test ${id}`,
    ports: [...inputs.map((input) => port(input, 'in')), ...outputs.map((o) => port(o, 'out'))],
    params: [],
    behavior: 'test-hub',
    paths: inputs.flatMap((from) =>
      outputs.map((to) => ({
        from,
        to,
        coupling: 'passive' as const,
        transparent: true,
        stages: [],
      })),
    ),
    generators: [],
    phantomSupplies: [],
    assumptions: [],
  };
}

// Appareil sans niveau audio : un port réseau et une entrée d'horloge.
export function networkBox(id: string): EquipmentDef {
  return {
    id,
    family: 'transport',
    label: `Boîtier réseau de test ${id}`,
    ports: [
      { id: 'net', label: 'Réseau', connector: 'rj45', direction: 'bidir', signal: 'network' },
      { id: 'clock', label: 'Horloge', connector: 'bnc', direction: 'in', signal: 'clock' },
    ],
    params: [],
    behavior: 'test-network',
    paths: [],
    generators: [],
    phantomSupplies: [],
    assumptions: [],
  };
}

interface LoadOptions {
  id: string;
  signal?: SignalKind;
  impedanceOhm: number;
  // Absent : le port n'a pas de champ « balanced » (tenu pour asymétrique, partie 7, point 7).
  balanced?: boolean;
}

// Charge seule : une entrée « in » sans aucun chemin interne (appareil de mesure, enceinte
// passive). Partie 7, point 2 : c'est une charge comme une autre.
export function loadOnly(options: LoadOptions): EquipmentDef {
  const input: PortDef = {
    id: 'in',
    label: 'Entrée',
    connector: 'xlr3',
    gender: 'female',
    direction: 'in',
    signal: options.signal ?? 'line',
    impedanceOhm: options.impedanceOhm,
  };
  if (options.balanced !== undefined) {
    input.balanced = options.balanced;
  }
  return {
    id: options.id,
    family: 'processing',
    label: `Charge de test ${options.id}`,
    ports: [input],
    params: [],
    behavior: 'test-load',
    paths: [],
    generators: [],
    phantomSupplies: [],
    assumptions: [],
  };
}

// Amplificateur de puissance : entrée ligne « in » (10 kΩ, symétrique), gain fixe de 26 dB,
// sortie « out » de nature « speaker » (0,1 Ω), sans champ « balanced ». Valeurs de test.
export function powerAmp(id: string): EquipmentDef {
  return {
    id,
    family: 'processing',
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
      },
    ],
    params: [],
    behavior: 'test-power-amp',
    paths: [{ from: 'in', to: 'out', coupling: 'active', stages: [{ kind: 'gain', db: 26 }] }],
    generators: [],
    phantomSupplies: [],
    assumptions: [],
  };
}

// Copie d'un équipement, sous un autre identifiant, dont le port « portId » perd son champ
// « balanced » (partie 7, point 7 : un port sans ce champ est tenu pour asymétrique).
export function withoutBalanced(def: EquipmentDef, portId: string, id: string): EquipmentDef {
  return {
    ...def,
    id,
    ports: def.ports.map((port): PortDef => {
      if (port.id !== portId) {
        return port;
      }
      const copy: PortDef = { ...port };
      delete copy.balanced;
      return copy;
    }),
  };
}

// Port qui déclare les natures de signal qu'il admet (contrat, partie 2.2 et partie 8, point 28).
// Le champ « accepts » est écrit ici d'après le contrat, avant que le type PortDef du moteur ne le
// porte : ce type-ci reste affectable à PortDef, avant comme après.
export type PortWithAccepts = PortDef & { accepts?: SignalKind[] };

// Copie d'un équipement, sous un autre identifiant, dont le port « portId » déclare la liste
// « accepts » des natures de signal qu'il admet.
export function withAccepts(
  def: EquipmentDef,
  portId: string,
  accepts: SignalKind[],
  id: string,
): EquipmentDef {
  return {
    ...def,
    id,
    ports: def.ports.map((port): PortDef => {
      if (port.id !== portId) {
        return port;
      }
      const copy: PortWithAccepts = { ...port, accepts: [...accepts] };
      return copy;
    }),
  };
}

// ---------------------------------------------------------------------------------------------
// Câbles
// ---------------------------------------------------------------------------------------------

// Longueurs proposées (lot L2, contrat, partie 2.2). Le moteur de signal ne les lit pas : seules
// les actions du plateau s'en servent. Les tests du lot L1 posent leurs câbles à la longueur voulue.
const TEST_LENGTHS_M = [1, 3, 6, 10, 20];

function xlrCable(id: string, extra: Partial<CableDef> = {}): CableDef {
  return {
    id,
    label: `Câble XLR de test ${id}`,
    // Extrémité 0 : femelle, pour une sortie (embase mâle). Extrémité 1 : mâle, pour une entrée.
    ends: [
      { connector: 'xlr3', gender: 'female' },
      { connector: 'xlr3', gender: 'male' },
    ],
    balanced: true,
    lengthsM: TEST_LENGTHS_M,
    ...extra,
  };
}

export const XLR = xlrCable('xlr');
// Câble croisé : points 2 et 3 inversés.
export const XLR_CROSSED = xlrCable('xlr-crossed', { invertsPolarity: true });
// Câble XLR dont un conducteur manque : asymétrique.
export const XLR_UNBALANCED = xlrCable('xlr-unbalanced', { balanced: false });
export const JACK_TS: CableDef = {
  id: 'jack-ts',
  label: 'Câble jack asymétrique de test',
  ends: [{ connector: 'jack635-ts' }, { connector: 'jack635-ts' }],
  balanced: false,
  lengthsM: TEST_LENGTHS_M,
};
// Câble symétrique XLR femelle vers jack TRS : une de ses extrémités n'est pas un XLR.
export const XLR_TO_TRS: CableDef = {
  id: 'xlr-to-trs',
  label: 'Câble XLR vers jack symétrique de test',
  ends: [{ connector: 'xlr3', gender: 'female' }, { connector: 'jack635-trs' }],
  balanced: true,
  lengthsM: TEST_LENGTHS_M,
};
export const BNC: CableDef = {
  id: 'bnc',
  label: 'Câble coaxial de test',
  ends: [{ connector: 'bnc' }, { connector: 'bnc' }],
  balanced: false,
  lengthsM: TEST_LENGTHS_M,
};
export const RJ45: CableDef = {
  id: 'rj45',
  label: 'Câble réseau de test',
  ends: [{ connector: 'rj45' }, { connector: 'rj45' }],
  balanced: false,
  lengthsM: TEST_LENGTHS_M,
};

// Câble d'enceinte : deux conducteurs, asymétrique par nature.
export const SPEAKER_CABLE: CableDef = {
  id: 'speaker-cable',
  label: "Câble d'enceinte de test",
  ends: [{ connector: 'speakon-nl4' }, { connector: 'speakon-nl4' }],
  balanced: false,
  lengthsM: TEST_LENGTHS_M,
};

export const TEST_CABLES: CableDef[] = [
  XLR,
  XLR_CROSSED,
  XLR_UNBALANCED,
  JACK_TS,
  XLR_TO_TRS,
  BNC,
  RJ45,
  SPEAKER_CABLE,
];

// ---------------------------------------------------------------------------------------------
// Catalogue et installation
// ---------------------------------------------------------------------------------------------

export function catalogOf(
  equipment: EquipmentDef[],
  sourceProfiles: SourceProfile[] = [],
  cables: CableDef[] = TEST_CABLES,
): Catalog {
  // « plans » : ajouté au catalogue par le lot L2 ; le moteur de signal ne le lit pas.
  return { equipment, cables, sourceProfiles, settings: SETTINGS, plans: [] };
}

// Copie d'un catalogue dont certains réglages du moteur diffèrent de SETTINGS : sert à prouver que
// le moteur lit chaque réglage au lieu de l'écrire en dur (contrat, partie 8, point 40).
export function withSettings(catalog: Catalog, overrides: Partial<EngineSettings>): Catalog {
  return { ...catalog, settings: { ...catalog.settings, ...overrides } };
}

export function device(
  id: string,
  def: string,
  params: DeviceInstance['params'] = {},
): DeviceInstance {
  return { id, def, params };
}

// Référence de port écrite « appareil.port ». Les identifiants ne contiennent pas de point.
export function ref(text: string): PortRef {
  const [deviceId, portId, ...rest] = text.split('.');
  if (deviceId === undefined || portId === undefined || rest.length > 0) {
    throw new Error(`référence de port mal écrite : « ${text} »`);
  }
  return { device: deviceId, port: portId };
}

// Câble posé : l'extrémité 0 de sa description va dans « first », l'extrémité 1 dans « second ».
export function link(
  id: string,
  def: CableDef,
  first: string,
  second: string,
  lengthM = 3,
): CableInstance {
  return { id, def: def.id, lengthM, ends: [ref(first), ref(second)] };
}

export function acousticSource(
  id: string,
  profile: string,
  effort: AcousticSource['effort'] = 'medium',
): AcousticSource {
  return { id, profile, effort };
}

export function placement(source: string, microphoneId: string, distanceM = 1): Placement {
  return { source, microphone: microphoneId, distanceM };
}

export function installationOf(parts: Partial<Installation>): Installation {
  return {
    devices: parts.devices ?? [],
    cables: parts.cables ?? [],
    acousticSources: parts.acousticSources ?? [],
    placements: parts.placements ?? [],
  };
}

// ---------------------------------------------------------------------------------------------
// Lecture de l'état calculé
// ---------------------------------------------------------------------------------------------

// État d'un port, désigné par « appareil.port ».
export function portOf(state: InstallationState, text: string): PortState {
  const { device: deviceId, port: portId } = ref(text);
  const found = state.ports.filter((port) => port.device === deviceId && port.port === portId);
  expect(found, `état du port « ${text} »`).toHaveLength(1);
  const port = found[0];
  if (port === undefined) {
    throw new Error(`port « ${text} » absent de l'état calculé`);
  }
  return port;
}

// Signal d'un port venu d'une origine donnée.
export function signalOf(port: PortState, origin: string): SignalAtPort {
  const found = port.signals.filter((signal) => signal.origin === origin);
  expect(found, `signal d'origine « ${origin} » sur ${port.device}.${port.port}`).toHaveLength(1);
  const signal = found[0];
  if (signal === undefined) {
    throw new Error(`signal d'origine « ${origin} » absent de ${port.device}.${port.port}`);
  }
  return signal;
}

// Compare un niveau calculé à sa valeur posée à la main, à 0,001 dB près (contrat, point 39).
export function expectLevel(
  actual: number | null,
  expected: number,
  what: string,
  tolerance = TOLERANCE_DB,
): void {
  expect(actual, `${what} : un niveau est attendu`).not.toBeNull();
  expect(typeof actual, `${what} : un nombre est attendu`).toBe('number');
  expect(Number.isFinite(actual), `${what} : un nombre fini est attendu`).toBe(true);
  expect(
    Math.abs((actual ?? Number.NaN) - expected),
    `${what} : ${String(actual)} calculé, ${expected} attendu`,
  ).toBeLessThanOrEqual(tolerance);
}

// Gèle un objet et tout ce qu'il contient, comme le paquet de contenu gèle ses données.
export function deepFreeze<T>(value: T): T {
  if (typeof value === 'object' && value !== null && !Object.isFrozen(value)) {
    Object.freeze(value);
    for (const item of Object.values(value) as unknown[]) {
      deepFreeze(item);
    }
  }
  return value;
}

// ---------------------------------------------------------------------------------------------
// Installation chargée de défauts
// ---------------------------------------------------------------------------------------------

// Câble jack asymétrique et croisé : données de test, pour cumuler deux défauts sur une liaison.
export const JACK_TS_CROSSED: CableDef = {
  id: 'jack-ts-crossed',
  label: 'Câble jack asymétrique croisé de test',
  ends: [{ connector: 'jack635-ts' }, { connector: 'jack635-ts' }],
  balanced: false,
  invertsPolarity: true,
  lengthsM: TEST_LENGTHS_M,
};

// Installation qui réunit les sept défauts du contrat (partie 2.6) et une chaîne saine. Elle sert
// aux tests d'ordre, de cohérence et de déterminisme.
//
//   gtr (instrument, 10 kΩ, asymétrique) -- jack croisé de 10 m --> stage-1.in (ligne, 2 kΩ)
//       stage-1.in : level-mismatch, impedance, unbalanced-long, polarity-inverted
//   cond-1 (statique, 48 V requis) --> pre-3.in, sans 48 V : phantom-missing
//
// Lot L2 (D-041, contrat du lot L2, partie 2.7) : le défaut « impedance » demande une charge
// inférieure à l'impédance de la source, et « phantom-missing » un micro relié à une entrée.
// L'entrée de stage-1 passe donc de 10 kΩ à 2 kΩ (rapport de 0,2) et cond-1 est branché sur un
// préampli sans 48 V. Les sept défauts sont réunis avec les règles du lot L1 comme avec celles du
// lot L2.
//   rib-1 (ruban, 48 V dangereux) --> pre-1.in, 48 V enclenché : phantom-danger
//   src-a et src-b (sorties ligne de 100 Ω) --> y --> stage-2.in : outputs-in-parallel
//   dyn-1 (dynamique) --> pre-2 (gain de 40 dB) --> ad-1 : chaîne saine
export function messyRig(): { catalog: Catalog; installation: Installation } {
  const catalog = catalogOf(
    [
      electricSource({
        id: 'guitar',
        profile: 'tone',
        signal: 'instrument',
        impedanceOhm: 10000,
        balanced: false,
      }),
      electricSource({ id: 'line-out', profile: 'tone', impedanceOhm: 100 }),
      activeStage({ id: 'line-stage' }),
      activeStage({ id: 'line-stage-2k', impedanceOhm: 2000 }),
      preamp({ id: 'preamp' }),
      microphone({ id: 'condenser', sensitivityMvPa: 10, phantom: 'required' }),
      microphone({ id: 'ribbon', sensitivityMvPa: 1, phantom: 'danger' }),
      microphone({ id: 'dynamic' }),
      passiveHub('y-join', ['a', 'b'], ['out']),
      adConverter('adc'),
    ],
    [electricProfile('tone', 4), acousticProfile('voice', 94)],
    [...TEST_CABLES, JACK_TS_CROSSED],
  );
  const installation = installationOf({
    devices: [
      device('gtr', 'guitar'),
      device('stage-1', 'line-stage-2k'),
      device('cond-1', 'condenser'),
      device('pre-3', 'preamp'),
      device('rib-1', 'ribbon'),
      device('pre-1', 'preamp', { phantom: true }),
      device('src-a', 'line-out'),
      device('src-b', 'line-out'),
      device('y', 'y-join'),
      device('stage-2', 'line-stage'),
      device('dyn-1', 'dynamic'),
      device('pre-2', 'preamp', { gain: 40 }),
      device('ad-1', 'adc'),
    ],
    cables: [
      link('c1', JACK_TS_CROSSED, 'gtr.out', 'stage-1.in', 10),
      link('c2', XLR, 'rib-1.out', 'pre-1.in'),
      link('c3', XLR, 'src-a.out', 'y.a'),
      link('c4', XLR, 'src-b.out', 'y.b'),
      link('c5', XLR, 'y.out', 'stage-2.in'),
      link('c6', XLR, 'dyn-1.out', 'pre-2.in'),
      link('c7', XLR, 'pre-2.out', 'ad-1.in'),
      link('c8', XLR, 'cond-1.out', 'pre-3.in'),
    ],
    acousticSources: [
      acousticSource('voice-1', 'voice'),
      acousticSource('voice-2', 'voice'),
      acousticSource('voice-3', 'voice'),
    ],
    placements: [
      placement('voice-1', 'cond-1', 0.3),
      placement('voice-2', 'rib-1', 0.3),
      placement('voice-3', 'dyn-1', 0.1),
    ],
  });
  return { catalog, installation };
}

// Ordre attendu des ports de l'état calculé : appareils dans l'ordre de l'installation, puis ports
// dans l'ordre de la description (contrat, partie 2.4).
export function expectedPortOrder(catalog: Catalog, installation: Installation): string[] {
  return installation.devices.flatMap((instance) => {
    const def = catalog.equipment.find((candidate) => candidate.id === instance.def);
    if (def === undefined) {
      throw new Error(`modèle « ${instance.def} » absent du catalogue de test`);
    }
    return def.ports.map((port) => `${instance.id}.${port.id}`);
  });
}
