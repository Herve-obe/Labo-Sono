// Vocabulaire et types du domaine (PRD, sections 4 et 6).
//
// Les types du domaine vivent dans le moteur ; les schémas du paquet de contenu s'y conforment.
// Chaque liste est un tableau « as const » : le type correspondant en est dérivé, pour que la
// liste et le type ne puissent pas diverger. L'ordre des listes est fixé par le contrat du lot L0 :
// le modifier, c'est modifier l'interface publique du paquet.
//
// Ce fichier ne contient que des descriptions et des constantes de définition : aucun calcul. Le
// calcul du signal vit dans les autres modules du paquet (lot L1).

// Connecteurs.
// PRD, section 4, « Câbles et adaptateurs » : XLR 3 points, jack 6,35 TRS et TS, mini-jack 3,5,
// RCA, speakON NL2 et NL4, RJ45 et etherCON, BNC, multipaire (« multipin »). La DI et les
// adaptateurs XLR vers jack cités par la même phrase sont des appareils, pas des connecteurs.
// Lot L1 (D-024) : les trois connecteurs USB sont ajoutés à la fin, l'ordre existant ne change pas.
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
  'usb-a',
  'usb-b',
  'usb-c',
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

// États d'un port (PRD, section 6) : absent, correct, faible, saturation, coupé.
export const PORT_STATUSES = ['absent', 'ok', 'low', 'clipping', 'cut'] as const;
export type PortStatus = (typeof PORT_STATUSES)[number];

// Défauts électriques (PRD, sections 4 et 6). L'ordre de cette liste est celui des défauts dans
// l'état calculé.
export const FAULT_CODES = [
  'level-mismatch', // niveau inadapté
  'impedance', // impédance
  'phantom-missing', // 48 V absent
  'phantom-danger', // 48 V dangereux
  'unbalanced-long', // asymétrie sur une grande longueur
  'polarity-inverted', // polarité inversée
  'outputs-in-parallel', // deux sorties en parallèle
] as const;
export type FaultCode = (typeof FAULT_CODES)[number];

// Avertissements : la réserve de niveau est réduite, sans écrêtage (réponse B, D-028).
export const WARNING_CODES = ['reduced-headroom'] as const;
export type WarningCode = (typeof WARNING_CODES)[number];

// Niveau de jeu d'une source : faible, moyen, fort (D-021).
export const EFFORTS = ['low', 'medium', 'high'] as const;
export type Effort = (typeof EFFORTS)[number];

// Besoin d'alimentation fantôme d'une sortie : requise, tolérée, dangereuse.
export const PHANTOM_NEEDS = ['required', 'tolerated', 'danger'] as const;
export type PhantomNeed = (typeof PHANTOM_NEEDS)[number];

// Genre d'une source : acoustique (captée par un micro) ou électrique (sortie d'un appareil).
export const SOURCE_KINDS = ['acoustic', 'electric'] as const;
export type SourceKind = (typeof SOURCE_KINDS)[number];

// Couplage d'un chemin interne : passif (fil, transformateur) ou actif (étage électronique).
export const COUPLINGS = ['passive', 'active'] as const;
export type Coupling = (typeof COUPLINGS)[number];

// Motifs de refus d'un branchement (PRD, section 4, « Règle de branchement »).
export const CONNECTION_REFUSALS = [
  'unknown-reference',
  'port-occupied',
  'connector-mismatch',
  'gender-mismatch',
] as const;
export type ConnectionRefusal = (typeof CONNECTION_REFUSALS)[number];

// Constantes de définition (PRD, section 6).
// 0 dBu = 0,775 V eff.
export const V_REF_DBU = 0.775;
// 0 dBV = 1 V eff.
export const V_REF_DBV = 1;
// 94 dB SPL = 1 Pa.
export const SPL_AT_1_PA = 94;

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
  // Sur une sortie : besoin de 48 V (« tolerated » par défaut).
  phantom?: PhantomNeed;
  // Sur une entrée : natures de signal admises sans défaut « level-mismatch » (D-035). Sans ce
  // champ, le port n'admet que sa propre nature. Les états du port restent jugés d'après sa
  // propre nature.
  accepts?: SignalKind[];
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

// Valeur rattachée à une valeur de référence du PRD (règle D-012, contrat L1, partie 7, point 16).
export interface ValueReference {
  // Chemin du champ concerné, écrit comme celui d'une hypothèse.
  path: string;
  // Identifiant d'une entrée de reference-values.json.
  referenceValue: string;
}

// Référence à un paramètre de l'équipement.
export interface ParamRef {
  param: string;
}

// Étage d'un chemin interne, dans l'ordre du signal.
export type Stage =
  // Gain fixe, ou lu dans un paramètre numérique.
  | { kind: 'gain'; db: number | ParamRef }
  // Atténuation de « db » décibels (valeur positive) quand le paramètre booléen est vrai.
  | { kind: 'pad'; db: number; when: ParamRef }
  // Inversion de polarité, toujours ou quand le paramètre est vrai.
  | { kind: 'polarity'; when?: ParamRef }
  // Coupure quand le paramètre est vrai.
  | { kind: 'mute'; when: ParamRef }
  // Transformateur de rapport n:1, sur un chemin passif seulement.
  | { kind: 'transformer'; ratio: number }
  // Conversion analogique vers numérique.
  | { kind: 'adc' }
  // Conversion numérique vers analogique.
  | { kind: 'dac' };

// Chemin interne d'un équipement, d'un port d'entrée à un port de sortie.
export interface InternalPath {
  // Identifiant du port d'entrée.
  from: string;
  // Identifiant du port de sortie.
  to: string;
  // « passive » : fil ou transformateur ; « active » : étage électronique.
  coupling: Coupling;
  // Passif seulement : le chemin ne change pas la nature du signal (fil, multipaire, splitter).
  transparent?: boolean;
  stages: Stage[];
}

// Générateur : port qui produit un signal.
export type GeneratorDef =
  // Micro : niveau acoustique multiplié par la sensibilité du port.
  | { kind: 'capsule'; port: string; maxSplDb?: number }
  // Source électrique : niveau lu dans un profil, selon le paramètre de niveau de jeu.
  | { kind: 'electric'; port: string; profile: string; effortParam: string };

// Alimentation fantôme fournie par un équipement sur certains de ses ports d'entrée.
export interface PhantomSupply {
  ports: string[];
  // Paramètre booléen (48 V global ou par voie).
  when: ParamRef;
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
  // Clé descriptive du comportement de l'équipement. Le moteur du lot L1 ne la lit pas.
  behavior: string;
  // Chemins internes, générateurs et alimentations fantômes (lot L1). Tableaux vides admis.
  paths: InternalPath[];
  generators: GeneratorDef[];
  phantomSupplies: PhantomSupply[];
  assumptions: Assumption[];
  // Valeurs rattachées au PRD (règle D-012).
  references?: ValueReference[];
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
  // Câble croisé (points 2 et 3 inversés).
  invertsPolarity?: boolean;
}

// Profil de niveau d'une source (D-021) : trois plages de niveau moyen et un facteur de crête.
export interface SourceProfile {
  id: string;
  // Libellé français.
  label: string;
  kind: SourceKind;
  // « dB SPL » à 1 m pour une source acoustique ; niveau à vide pour une source électrique.
  unit: 'dB SPL' | 'dBu' | 'dBV';
  mean: Record<Effort, number>;
  crestDb: number;
  assumptions: Assumption[];
  // Valeurs rattachées au PRD (règle D-012).
  references?: ValueReference[];
}

// Réglages du moteur. Leurs valeurs vivent dans le paquet de contenu, avec leur provenance.
export interface EngineSettings {
  // Niveau analogique, en dBu, qui correspond à 0 dBFS : 18 (PRD, EBU R 68).
  alignmentDbuAt0Dbfs: number;
  // Fenêtre cible des crêtes en numérique (PRD).
  targetPeakDbfs: { min: number; max: number };
  // Fenêtre cible des crêtes en analogique (réponse A).
  targetPeakDbu: { min: number; max: number };
  // Seuil de l'état « faible », en dBFS par l'alignement (réponse C).
  lowPeakBelowDbfs: number;
  // Longueur au-delà de laquelle une liaison asymétrique est un défaut (réponse E).
  unbalancedMaxLengthM: number;
  // Rapport minimal entre la charge et l'impédance de la source (réponse F).
  minLoadToSourceRatio: number;
  // Distance minimale entre une source acoustique et un micro (réponse G).
  minDistanceM: number;
}

// Catalogue : tout ce que le paquet de contenu décrit et que le moteur lit.
export interface Catalog {
  equipment: EquipmentDef[];
  cables: CableDef[];
  sourceProfiles: SourceProfile[];
  settings: EngineSettings;
}

// ---------------------------------------------------------------------------------------------
// Installation : ce que l'utilisateur a posé et réglé.
// ---------------------------------------------------------------------------------------------

// Désignation d'un port d'un appareil posé.
export interface PortRef {
  // Identifiant de l'appareil dans l'installation.
  device: string;
  // Identifiant du port dans sa description.
  port: string;
}

// Appareil posé.
export interface DeviceInstance {
  id: string;
  // Identifiant de l'équipement dans le catalogue.
  def: string;
  // Un paramètre absent prend sa valeur par défaut.
  params: Record<string, boolean | number | string>;
}

// Câble posé.
export interface CableInstance {
  id: string;
  // Identifiant du câble dans le catalogue.
  def: string;
  lengthM: number;
  // ends[i] reçoit l'extrémité i de la description du câble.
  ends: [PortRef, PortRef];
}

// Source acoustique (voix, instrument).
export interface AcousticSource {
  id: string;
  // Identifiant d'un profil acoustique.
  profile: string;
  effort: Effort;
}

// Position d'un micro devant une source acoustique.
export interface Placement {
  // Identifiant d'une source acoustique.
  source: string;
  // Identifiant d'un appareil qui a un générateur « capsule ».
  microphone: string;
  // Bornée par le bas à settings.minDistanceM.
  distanceM: number;
}

export interface Installation {
  devices: DeviceInstance[];
  cables: CableInstance[];
  acousticSources: AcousticSource[];
  placements: Placement[];
}

// ---------------------------------------------------------------------------------------------
// État calculé : ce que le moteur déduit de l'installation, port par port.
// ---------------------------------------------------------------------------------------------

// Signal présent sur un port.
export interface SignalAtPort {
  // Identifiant de la source acoustique, ou de l'appareil qui porte le générateur électrique.
  origin: string;
  // Ports traversés, du port du générateur jusqu'à ce port, bornes comprises.
  path: PortRef[];
  // Crête et niveau moyen, dans l'unité du port.
  peak: number;
  mean: number;
  // Nombre impair d'inversions depuis la source.
  polarityInverted: boolean;
  // Le signal a été écrêté en amont ou ici.
  clipped: boolean;
}

export interface PortState {
  device: string;
  port: string;
  // null : port sans niveau audio (réseau, horloge, alimentation).
  unit: 'dBu' | 'dBFS' | null;
  // Triés par origine.
  signals: SignalAtPort[];
  // Niveaux du signal le plus fort ; null si aucun.
  peak: number | null;
  mean: number | null;
  status: PortStatus;
  // Dans l'ordre de FAULT_CODES.
  faults: FaultCode[];
  warnings: WarningCode[];
  // Le 48 V est présent sur ce port.
  phantom: boolean;
  // Sortie active ou générateur qui débite : impédance totale vue par le port ; null ailleurs.
  loadOhm: number | null;
}

export interface FaultReport {
  code: FaultCode;
  ports: PortRef[];
  // Une phrase en français, sans nom de marque.
  message: string;
}

export interface InstallationState {
  // Tous les ports, dans l'ordre des appareils de l'installation puis des ports de la description.
  ports: PortState[];
  // Dans l'ordre de FAULT_CODES, puis du rang du premier port concerné.
  faults: FaultReport[];
}

// Résultat du contrôle mécanique d'un branchement.
export type ConnectionCheck =
  { ok: true } | { ok: false; reason: ConnectionRefusal; message: string };
