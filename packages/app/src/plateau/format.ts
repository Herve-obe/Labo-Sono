// Mise en forme des textes de la vue Plateau : nombres à la française, états en toutes lettres,
// phrases des avertissements.
import type { Effort, EquipmentFamily, PortStatus, WarningCode } from '@labo-sono/engine';

// Signe moins typographique et espace insécable.
const MINUS = '\u2212';
const NBSP = '\u00a0';

// Nombre écrit à la française, avec un nombre fixe de décimales : « 2,50 ».
export function formatFixed(value: number, decimals: number): string {
  const text = Math.abs(value).toFixed(decimals).replace('.', ',');
  // Un zéro négatif ou un arrondi à zéro ne porte pas de signe.
  const isZero = Number(Math.abs(value).toFixed(decimals)) === 0;
  return value < 0 && !isZero ? `${MINUS}${text}` : text;
}

// Nombre écrit à la française, sans décimale inutile : « 2,5 », « 10 ».
export function formatPlain(value: number): string {
  return String(value).replace('.', ',').replace('-', MINUS);
}

// Niveau avec son signe et son unité : « +5,96 dBu », « −29,66 dBu ».
export function formatLevel(value: number, unit: string): string {
  const text = formatFixed(value, 2);
  const signed = text.startsWith(MINUS) || Number(value.toFixed(2)) === 0 ? text : `+${text}`;
  return `${signed}${NBSP}${unit}`;
}

// Longueur en mètres : « 2,5 m ».
export function formatLength(lengthM: number): string {
  return `${formatPlain(lengthM)}${NBSP}m`;
}

// États d'un port, avec les mots du PRD (section 6).
export const STATUS_LABELS: Record<PortStatus, string> = {
  absent: 'absent',
  ok: 'correct',
  low: 'trop faible',
  clipping: 'saturation',
  cut: 'coupure',
};

export const EFFORT_LABELS: Record<Effort, string> = {
  low: 'Faible',
  medium: 'Moyen',
  high: 'Fort',
};

// Familles d'équipements, pour les rubriques de la palette.
export const FAMILY_LABELS: Record<EquipmentFamily, string> = {
  microphone: 'Micros',
  wireless: 'Liaisons sans fil',
  source: 'Instruments, lecteurs et boîtes de direct',
  transport: 'Transport du signal',
  console: 'Entrées de console',
  processing: 'Traitements',
  loudspeaker: 'Amplis et enceintes',
  monitoring: 'Écoute',
  recording: 'Enregistrement',
};

// Le moteur donne le code d'un avertissement, sans phrase : elle est écrite ici.
export const WARNING_SENTENCES: Record<WarningCode, string> = {
  'reduced-headroom':
    'Marge réduite : la crête dépasse le niveau visé. Le signal passe encore, mais la réserve avant la saturation est entamée.',
  'loaded-source':
    "Source chargée : l'impédance branchée sur cette sortie est basse par rapport à la sienne. Le niveau baisse.",
};
