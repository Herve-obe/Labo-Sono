// Vocabulaire et types du domaine (PRD, sections 4 et 6).
//
// Les types du domaine vivent dans le moteur ; les schémas du paquet de contenu s'y conforment.
// Chaque liste est un tableau « as const » : le type correspondant en est dérivé, pour que la
// liste et le type ne puissent pas diverger. L'ordre des listes est fixé par le contrat du lot L0 :
// le modifier, c'est modifier l'interface publique du paquet.
//
// Ce fichier ne contient que des descriptions : aucun calcul de signal (lot L1).

// Connecteurs.
// PRD, section 4, « Câbles et adaptateurs » : XLR 3 points, jack 6,35 TRS et TS, mini-jack 3,5,
// RCA, speakON NL2 et NL4, RJ45 et etherCON, BNC, multipaire (« multipin »). La DI et les
// adaptateurs XLR vers jack cités par la même phrase sont des appareils, pas des connecteurs.
export const CONNECTORS = [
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
] as const;
export type Connector = (typeof CONNECTORS)[number];

// Genre d'un connecteur : mâle ou femelle.
// PRD, section 4, « Règle de branchement » : l'application refuse ce qui est mécaniquement
// impossible. Le PRD ne nomme pas le genre ; la liste est fixée par le contrat du lot L0.
export const CONNECTOR_GENDERS = ['male', 'female'] as const;
export type ConnectorGender = (typeof CONNECTOR_GENDERS)[number];

// Sens d'un port : entrée, sortie, bidirectionnel.
// PRD, section 4, « Description d'un port ».
export const PORT_DIRECTIONS = ['in', 'out', 'bidir'] as const;
export type PortDirection = (typeof PORT_DIRECTIONS)[number];

// Nature du signal : micro, ligne, instrument, HP, numérique, réseau, alimentation fantôme, horloge.
// PRD, section 4, « Description d'un port ».
export const SIGNAL_KINDS = [
  'mic',
  'line',
  'instrument',
  'speaker',
  'digital',
  'network',
  'phantom',
  'clock',
] as const;
export type SignalKind = (typeof SIGNAL_KINDS)[number];

// Unités de niveau.
// PRD, conventions de l'en-tête (niveaux en dBu, dBV et dBFS) et section 6, « Modèle » (dBu dans
// l'analogique, dBFS dans le numérique).
export const LEVEL_UNITS = ['dBu', 'dBV', 'dBFS'] as const;
export type LevelUnit = (typeof LEVEL_UNITS)[number];

// Unités de sensibilité.
// PRD, section 4, tableau des familles : sensibilité des micros en mV/Pa (ligne « Micros »),
// des enceintes en dB SPL à 1 W et 1 m (ligne « Diffusion »).
export const SENSITIVITY_UNITS = ['mV/Pa', 'dB SPL (1 W, 1 m)'] as const;
export type SensitivityUnit = (typeof SENSITIVITY_UNITS)[number];

// Familles d'équipements.
// PRD, section 4, tableau des familles, dans l'ordre de ses lignes : Micros, HF, Sources,
// Transport, Consoles, Traitements externes, Diffusion, Écoute, Enregistrement.
export const EQUIPMENT_FAMILIES = [
  'microphone',
  'wireless',
  'source',
  'transport',
  'console',
  'processing',
  'loudspeaker',
  'monitoring',
  'recording',
] as const;
export type EquipmentFamily = (typeof EQUIPMENT_FAMILIES)[number];

// Provenance d'une valeur technique.
// PRD, section 6, « Valeurs de référence » : une valeur vient d'une norme, d'un texte
// réglementaire, d'une définition ou des conventions du PRD ; sinon c'est une hypothèse du
// simulateur, signalée comme telle.
export const PROVENANCES = ['norme', 'reglementation', 'definition', 'prd', 'hypothese'] as const;
export type Provenance = (typeof PROVENANCES)[number];

// Niveau électrique ou numérique, avec son unité.
export interface Level {
  value: number;
  unit: LevelUnit;
}

// Sensibilité d'un micro ou d'une enceinte, avec son unité.
export interface Sensitivity {
  value: number;
  unit: SensitivityUnit;
}

// Description d'un port (PRD, section 4, « Description d'un port »).
// Les champs facultatifs dépendent du type de port : « sensibilité ou puissance selon le cas ».
export interface PortDef {
  // Identifiant unique dans l'équipement.
  id: string;
  // Libellé français.
  label: string;
  connector: Connector;
  gender?: ConnectorGender;
  direction: PortDirection;
  signal: SignalKind;
  // Symétrie.
  balanced?: boolean;
  nominalLevel?: Level;
  maxLevel?: Level;
  impedanceOhm?: number;
  sensitivity?: Sensitivity;
  powerW?: number;
}

// Paramètre réglable d'un équipement (PRD, section 4 : « des ports typés, des paramètres et un
// comportement »).
export interface ParamDef {
  id: string;
  // Libellé français.
  label: string;
  kind: 'boolean' | 'number' | 'enum';
  default: boolean | number | string;
  // Bornes, pas et unité : pour le genre « number ».
  min?: number;
  max?: number;
  step?: number;
  unit?: string;
  // Choix possibles : pour le genre « enum ».
  options?: { value: string; label: string }[];
}

// Valeur sans source officielle : hypothèse du simulateur (PRD, section 6, « Valeurs de
// référence »).
export interface Assumption {
  // Chemin du champ concerné dans l'équipement, par exemple « ports.out.sensitivity ».
  path: string;
  // Explication reprise dans le Mémo.
  note: string;
}

// Description d'un équipement par ses données (PRD, section 4).
export interface EquipmentDef {
  // Identifiant en kebab-case.
  id: string;
  family: EquipmentFamily;
  // Libellé français, sans nom de marque.
  label: string;
  description?: string;
  ports: PortDef[];
  params: ParamDef[];
  // Clé du comportement que le moteur applique à cet équipement (lots suivants).
  behavior: string;
  assumptions: Assumption[];
}

// Extrémité d'un câble.
export interface CableEnd {
  connector: Connector;
  gender?: ConnectorGender;
}

// Description d'un câble (PRD, section 4, « Câbles et adaptateurs »).
// La longueur n'est pas décrite ici : c'est une donnée de l'installation, pas du modèle de câble.
export interface CableDef {
  id: string;
  // Libellé français.
  label: string;
  ends: [CableEnd, CableEnd];
  // Câble symétrique.
  balanced: boolean;
}
