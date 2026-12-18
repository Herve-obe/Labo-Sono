// Document du plateau (contrat du lot L2, parties 2.2 à 2.4 et partie 8) : création, copie,
// lectures communes aux actions, et contrôle des invariants.
//
// Un document est une donnée simple, sérialisable en JSON, sans aucune valeur calculée. Toutes les
// fonctions de ce fichier sont pures : elles ne modifient ni le catalogue ni le document reçus.
//
// Les messages de refus sont en français, en une phrase, et ne citent aucun identifiant interne
// (partie 8, point 8) : un appareil est nommé par le libellé de son modèle, un port par son
// libellé, un câble par le libellé de son modèle et sa longueur.
import { CONNECTOR_LABELS, GENDER_LABELS, findConnectionProblem } from './connection';
import type { ConnectionProblem } from './connection';
import { DOCUMENT_FORMAT, DOCUMENT_VERSION, EFFORTS } from './domain';
import type {
  ActionRejection,
  ActionResult,
  CableDef,
  CableInstance,
  Catalog,
  DeviceInstance,
  Effort,
  EquipmentDef,
  EquipmentPart,
  ParamDef,
  PlanDef,
  Point,
  PortDef,
  PortRef,
  ProjectDocument,
  SourceProfile,
} from './domain';
import { EngineError, formatExactNumber } from './errors';
import { describeParamProblem, findParamProblem, requireFinite } from './model';

// Refus d'une action ou d'un document.
export type Refusal = Extract<ActionResult, { ok: false }>;

export function reject(code: ActionRejection, message: string): Refusal {
  return { ok: false, code, message };
}

// ---------------------------------------------------------------------------------------------
// Lectures du catalogue
// ---------------------------------------------------------------------------------------------

export function findPlan(catalog: Catalog, id: unknown): PlanDef | undefined {
  return catalog.plans.find((plan) => plan.id === id);
}

export function findEquipment(catalog: Catalog, id: unknown): EquipmentDef | undefined {
  return catalog.equipment.find((def) => def.id === id);
}

export function findCableDef(catalog: Catalog, id: unknown): CableDef | undefined {
  return catalog.cables.find((def) => def.id === id);
}

// Profil d'une source acoustique. Un profil qui n'est pas acoustique compte comme introuvable
// (partie 8, points 6 et 21) ; la condition est celle du calcul du lot L1.
export function findAcousticProfile(catalog: Catalog, id: unknown): SourceProfile | undefined {
  return catalog.sourceProfiles.find(
    (profile) => profile.id === id && profile.kind === 'acoustic' && profile.unit === 'dB SPL',
  );
}

export function isEffort(value: unknown): value is Effort {
  return EFFORTS.some((effort) => effort === value);
}

export function hasCapsule(def: EquipmentDef): boolean {
  return def.generators.some((generator) => generator.kind === 'capsule');
}

// Identifiant de la partie unique d'un appareil sans « parts » (contrat, partie 2.10).
export const MAIN_PART = 'main';

// Parties d'un équipement, dans l'ordre de sa description.
export function partsOf(def: EquipmentDef): EquipmentPart[] {
  if (Array.isArray(def.parts) && def.parts.length > 0) {
    return def.parts;
  }
  return [{ id: MAIN_PART, label: def.label, ports: def.ports.map((port) => port.id) }];
}

// Partie qui porte un port. Le schéma du contenu garantit qu'un port appartient à une partie et
// une seule ; un port qu'aucune partie ne cite est lu sur la première.
export function partOfPort(def: EquipmentDef, portId: string): string {
  const parts = partsOf(def);
  const owner = parts.find((part) => part.ports.includes(portId));
  return (owner ?? parts[0])?.id ?? MAIN_PART;
}

// ---------------------------------------------------------------------------------------------
// Lectures du document
// ---------------------------------------------------------------------------------------------

export function findDevice(document: ProjectDocument, id: unknown): DeviceInstance | undefined {
  return document.installation.devices.find((device) => device.id === id);
}

export function findCable(document: ProjectDocument, id: unknown): CableInstance | undefined {
  return document.installation.cables.find((cable) => cable.id === id);
}

// Port d'un appareil posé, avec le modèle qui le décrit.
export interface ResolvedPort {
  ref: PortRef;
  def: EquipmentDef;
  port: PortDef;
}

// Résout une désignation de port. La désignation vient de l'interface : elle est lue sans confiance.
export function resolvePort(
  catalog: Catalog,
  document: ProjectDocument,
  ref: unknown,
): ResolvedPort | Refusal {
  if (!isRecord(ref) || typeof ref.device !== 'string' || typeof ref.port !== 'string') {
    return reject('unknown-reference', MESSAGES.badPortRef);
  }
  const device = findDevice(document, ref.device);
  if (device === undefined) {
    return reject('unknown-reference', MESSAGES.unknownDevice);
  }
  const def = findEquipment(catalog, device.def);
  if (def === undefined) {
    return reject('unknown-reference', MESSAGES.unknownModel);
  }
  const port = def.ports.find((candidate) => candidate.id === ref.port);
  if (port === undefined) {
    return reject('unknown-reference', unknownPortMessage(def));
  }
  return { ref: { device: ref.device, port: ref.port }, def, port };
}

export function isRefusal(value: object): value is Refusal {
  return 'ok' in value && value.ok === false;
}

// ---------------------------------------------------------------------------------------------
// Géométrie
// ---------------------------------------------------------------------------------------------

// Marge d'arrondi des comparaisons de longueurs et de positions, en mètres (contrat, partie 2.4).
// Elle sert aussi aux bords du plan : un multiple de la grille (200 × 0,1 m) peut dépasser le bord
// d'un cheveu par le seul calcul en virgule flottante.
export const LENGTH_MARGIN_M = 1e-9;

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

// Position utilisable : deux nombres finis (partie 8, point 20).
export function isFinitePoint(value: unknown): value is Point {
  return isRecord(value) && isFiniteNumber(value.xM) && isFiniteNumber(value.yM);
}

// Pas de la grille du plan. Un réglage inutilisable est une erreur du catalogue, pas de l'action.
function gridOf(catalog: Catalog): number {
  const gridM = requireFinite(catalog.settings.gridM, 'le pas de la grille du plan');
  if (gridM <= 0) {
    throw new EngineError(
      'Valeur inutilisable pour le pas de la grille du plan : un nombre positif est attendu.',
    );
  }
  return gridM;
}

// Ramène une position à la grille : au plus proche multiple du pas, la moitié vers le haut (partie
// 8, point 5). La marge d'arrondi garde cette règle pour un pas que la virgule flottante n'écrit
// pas exactement (0,35 m sur une grille de 0,1 m est à mi-chemin, et monte). Le zéro négatif
// devient 0, que JSON écrit de la même façon.
export function snapToGrid(catalog: Catalog, point: Point): Point {
  const gridM = gridOf(catalog);
  const snap = (value: number): number => {
    const snapped = Math.floor((value + LENGTH_MARGIN_M) / gridM + 0.5) * gridM;
    return snapped === 0 ? 0 : snapped;
  };
  return { xM: snap(point.xM), yM: snap(point.yM) };
}

// Le plan inclut ses bords (partie 8, point 5).
export function isInPlan(plan: PlanDef, point: Point): boolean {
  return (
    point.xM >= -LENGTH_MARGIN_M &&
    point.xM <= plan.widthM + LENGTH_MARGIN_M &&
    point.yM >= -LENGTH_MARGIN_M &&
    point.yM <= plan.depthM + LENGTH_MARGIN_M
  );
}

// Ramène une position dans le plan, sur son bord le plus proche.
export function clampToPlan(plan: PlanDef, point: Point): Point {
  return {
    xM: Math.min(Math.max(point.xM, 0), plan.widthM),
    yM: Math.min(Math.max(point.yM, 0), plan.depthM),
  };
}

// HYPOTHÈSE DU SIMULATEUR (contrat, partie 2.4) : la distance à couvrir est la ligne droite entre
// deux positions ; le cheminement réel et le mou ne sont pas simulés.
// La racine carrée est arrondie de la même façon partout (IEEE 754), ce que Math.hypot ne garantit
// pas : le résultat ne dépend pas de la machine.
export function distanceM(a: Point, b: Point): number {
  const dx = a.xM - b.xM;
  const dy = a.yM - b.yM;
  return Math.sqrt(dx * dx + dy * dy);
}

// Une longueur couvre une distance si elle lui est supérieure ou égale, à la marge d'arrondi près.
export function covers(lengthM: number, distance: number): boolean {
  return lengthM >= distance - LENGTH_MARGIN_M;
}

// Position de la partie qui porte un port ; null si le document ne la donne pas.
export function portPosition(
  catalog: Catalog,
  document: ProjectDocument,
  ref: PortRef,
): Point | null {
  const device = findDevice(document, ref.device);
  const def = device === undefined ? undefined : findEquipment(catalog, device.def);
  if (def === undefined) {
    return null;
  }
  const parts = document.layout.devices[ref.device];
  const position = parts === undefined ? undefined : parts[partOfPort(def, ref.port)];
  return position ?? null;
}

// Distance qu'un câble doit couvrir : entre les deux parties qui portent ses ports (partie 2.4).
export function cableDistanceM(
  catalog: Catalog,
  document: ProjectDocument,
  ends: readonly [PortRef, PortRef],
): number | null {
  const from = portPosition(catalog, document, ends[0]);
  const to = portPosition(catalog, document, ends[1]);
  return from === null || to === null ? null : distanceM(from, to);
}

// Longueur de la liaison entre les parties d'un équipement ; null si le modèle n'en déclare pas
// (une seule partie) : aucune règle ne s'applique alors.
function linkLengthOf(def: EquipmentDef): number | null {
  return isFiniteNumber(def.linkLengthM) && partsOf(def).length > 1 ? def.linkLengthM : null;
}

// ---------------------------------------------------------------------------------------------
// Messages
// ---------------------------------------------------------------------------------------------

export const MESSAGES = {
  unknownPlan: 'Ce plan est absent du catalogue.',
  unknownModel: "Ce modèle d'appareil est absent du catalogue.",
  unknownCableModel: 'Ce modèle de câble est absent du catalogue.',
  unknownProfile: 'Ce profil de source acoustique est absent du catalogue.',
  unknownDevice: 'Cet appareil est introuvable sur le plateau.',
  unknownCable: 'Ce câble est introuvable sur le plateau.',
  unknownSource: 'Cette source est introuvable sur le plateau.',
  unknownProbe: 'Cette sonde est introuvable sur le plateau.',
  badPortRef: 'Ce branchement ne désigne pas un port : un appareil et un port sont attendus.',
  badCableEnds: 'Un câble relie deux ports : ses deux extrémités sont attendues.',
  badPosition: 'Position inutilisable : deux nombres finis sont attendus, en mètres.',
  badEffort: 'Niveau de jeu inutilisable : faible, moyen ou fort est attendu.',
} as const;

export function lengthText(lengthM: number): string {
  return `${formatExactNumber(lengthM)} m`;
}

// Distance citée dans un message : arrondie au centimètre supérieur, pour ne jamais écrire qu'un
// câble de 5 m est trop court pour « 5 m ».
function distanceText(distance: number): string {
  return lengthText(Math.ceil(distance * 100 - LENGTH_MARGIN_M) / 100);
}

function listText(items: readonly string[]): string {
  if (items.length < 2) {
    return items.join('');
  }
  return `${items.slice(0, -1).join(', ')} et ${items[items.length - 1] ?? ''}`;
}

// Nom d'un câble dans un message : libellé du modèle et longueur, comme « Câble XLR 3 points de
// 5 m » (partie 8, point 8).
export function cableName(def: CableDef, lengthM: number): string {
  return `« ${def.label} de ${lengthText(lengthM)} »`;
}

function deviceName(def: EquipmentDef): string {
  return `l'appareil « ${def.label} »`;
}

function portName(end: { def: EquipmentDef; port: PortDef }): string {
  return `le port « ${end.port.label} » de ${deviceName(end.def)}`;
}

export function unknownPortMessage(def: EquipmentDef): string {
  return `Ce port n'existe pas sur ${deviceName(def)}.`;
}

export function unknownPartMessage(def: EquipmentDef): string {
  return `Cette partie n'existe pas sur ${deviceName(def)}.`;
}

export function unknownParamMessage(def: EquipmentDef): string {
  return `Ce réglage n'existe pas sur ${deviceName(def)}.`;
}

export function notAMicrophoneMessage(def: EquipmentDef): string {
  return `Sans capsule, ${deviceName(def)} ne peut pas viser une source.`;
}

export function outOfPlanMessage(plan: PlanDef): string {
  return `Cette position est hors du plan « ${plan.label} », qui mesure ${lengthText(plan.widthM)} sur ${lengthText(plan.depthM)}.`;
}

// Embase d'un port : connecteur et genre.
export function socketName(port: PortDef): string {
  const connector = CONNECTOR_LABELS[port.connector];
  return port.gender === undefined ? connector : `${connector} ${GENDER_LABELS[port.gender]}`;
}

// ---------------------------------------------------------------------------------------------
// Règles communes aux actions et au contrôle d'un document
// ---------------------------------------------------------------------------------------------

// Réglage : genre et bornes contrôlés comme au lot L1 (D-037), par un refus au lieu d'une
// exception (contrat, partie 2.3).
export function paramRefusal(def: EquipmentDef, param: ParamDef, value: unknown): Refusal | null {
  const found = findParamProblem(param, value);
  if (found === null) {
    return null;
  }
  return reject(
    'invalid-value',
    describeParamProblem(found, `le réglage « ${param.label} » de ${deviceName(def)}`),
  );
}

// Longueur d'un câble : elle figure dans la liste de son modèle (partie 8, point 7).
export function cableLengthRefusal(def: CableDef, lengthM: unknown): Refusal | null {
  if (isFiniteNumber(lengthM) && def.lengthsM.includes(lengthM)) {
    return null;
  }
  const offered =
    def.lengthsM.length > 0
      ? `il existe en ${listText(def.lengthsM.map(lengthText))}`
      : 'son modèle ne propose aucune longueur';
  return reject(
    'invalid-value',
    `Longueur inutilisable pour le câble « ${def.label} » : ${offered}.`,
  );
}

// Distance de visée : entre minDistanceM et maxAimDistanceM, bornes comprises (partie 2.3).
// HYPOTHÈSE DU SIMULATEUR (contrat, partie 2.3) : la distance de visée ne dépend pas des positions
// sur le plan ; une prise de proximité de 5 cm ne se dessine pas à l'échelle d'une salle.
export function aimDistanceRefusal(catalog: Catalog, distance: unknown): Refusal | null {
  const min = requireFinite(
    catalog.settings.minDistanceM,
    'la distance minimale entre une source et un micro',
  );
  const max = requireFinite(
    catalog.settings.maxAimDistanceM,
    'la distance maximale entre une source et le micro qui la vise',
  );
  if (isFiniteNumber(distance) && distance >= min && distance <= max) {
    return null;
  }
  return reject(
    'invalid-value',
    `Distance de visée inutilisable : elle va de ${lengthText(min)} à ${lengthText(max)}.`,
  );
}

// Position donnée par l'interface : contrôlée, ramenée à la grille, puis située dans le plan
// (partie 8, points 5 et 20).
export function placeOnPlan(catalog: Catalog, plan: PlanDef, at: unknown): Point | Refusal {
  if (!isFinitePoint(at)) {
    return reject('invalid-value', MESSAGES.badPosition);
  }
  const snapped = snapToGrid(catalog, at);
  return isInPlan(plan, snapped) ? snapped : reject('out-of-plan', outOfPlanMessage(plan));
}

// Refus d'un branchement, repris de la règle du lot L1 sous le même motif, avec un message qui ne
// cite aucun identifiant.
export function connectionRefusal(found: ConnectionProblem): Refusal {
  const end = found.end;
  if (found.reason === 'unknown-reference' || end === null) {
    return reject(
      'unknown-reference',
      'Ce câble cite un modèle, un appareil ou un port introuvable.',
    );
  }
  switch (found.reason) {
    case 'port-occupied':
      return reject(
        'port-occupied',
        found.samePort
          ? `Les deux extrémités du câble visent ${portName(end)}.`
          : `Un câble est déjà branché sur ${portName(end)}.`,
      );
    case 'connector-mismatch':
      return reject(
        'connector-mismatch',
        `Une fiche ${CONNECTOR_LABELS[end.plug.connector]} n'entre pas dans une embase ${CONNECTOR_LABELS[end.port.connector]} : ${portName(end)} ne reçoit pas ce câble.`,
      );
    case 'gender-mismatch': {
      const gender = end.plug.gender === undefined ? '' : ` ${GENDER_LABELS[end.plug.gender]}`;
      return reject(
        'gender-mismatch',
        `Une fiche${gender} n'entre pas dans une embase${gender} : ${portName(end)} ne reçoit pas cette extrémité du câble.`,
      );
    }
  }
}

// Règle de longueur d'un câble posé (partie 2.4) : null s'il couvre la distance.
export function cableTooShort(
  catalog: Catalog,
  document: ProjectDocument,
  cable: { def: string; lengthM: number; ends: readonly [PortRef, PortRef] },
): Refusal | null {
  const distance = cableDistanceM(catalog, document, cable.ends);
  const def = findCableDef(catalog, cable.def);
  if (distance === null || def === undefined || covers(cable.lengthM, distance)) {
    return null;
  }
  return reject(
    'cable-too-short',
    `Le câble ${cableName(def, cable.lengthM)} est trop court : il y a ${distanceText(distance)} à couvrir.`,
  );
}

// Liaison entre les parties d'un appareil (partie 2.4 ; partie 8, point 24) : chaque partie reste à
// portée de la première.
export function linkTooShort(
  def: EquipmentDef,
  positions: Readonly<Record<string, Point>>,
): Refusal | null {
  const linkLengthM = linkLengthOf(def);
  const [first, ...others] = partsOf(def);
  const origin = first === undefined ? undefined : positions[first.id];
  if (linkLengthM === null || origin === undefined) {
    return null;
  }
  for (const part of others) {
    const position = positions[part.id];
    if (position === undefined) {
      continue;
    }
    const distance = distanceM(origin, position);
    if (!covers(linkLengthM, distance)) {
      return reject(
        'link-too-short',
        `La liaison de ${deviceName(def)} mesure ${lengthText(linkLengthM)} : ses parties ne peuvent pas être éloignées de ${distanceText(distance)}.`,
      );
    }
  }
  return null;
}

// Positions des parties d'un appareil que l'on pose (partie 8, points 4 et 24) : la partie de rang
// k est décalée de k pas vers la droite, puis ramenée à la grille, puis ramenée dans le plan. Le
// pas vaut 1 m, ou la longueur de la liaison si elle est plus courte.
export function partPositions(
  catalog: Catalog,
  plan: PlanDef,
  def: EquipmentDef,
  at: Point,
): Record<string, Point> {
  const linkLengthM = linkLengthOf(def);
  const stepM = linkLengthM === null ? 1 : Math.min(1, linkLengthM);
  const positions: Record<string, Point> = {};
  let origin: Point | null = null;
  partsOf(def).forEach((part, rank) => {
    let position = clampToPlan(plan, snapToGrid(catalog, { xM: at.xM + rank * stepM, yM: at.yM }));
    if (origin === null) {
      origin = position;
    } else if (linkLengthM !== null && !covers(linkLengthM, distanceM(origin, position))) {
      // HYPOTHÈSE DU SIMULATEUR : si le retour à la grille éloigne la partie au-delà de la liaison
      // (pas de grille plus grand que la liaison), elle est posée sur la première.
      position = { xM: origin.xM, yM: origin.yM };
    }
    positions[part.id] = position;
  });
  return positions;
}

// ---------------------------------------------------------------------------------------------
// Création et copie
// ---------------------------------------------------------------------------------------------

// Document neuf : aucun objet posé, compteur à zéro (partie 8, point 2).
export function createDocument(catalog: Catalog, plan: string): ProjectDocument {
  if (findPlan(catalog, plan) === undefined) {
    throw new EngineError(MESSAGES.unknownPlan);
  }
  return {
    format: DOCUMENT_FORMAT,
    version: DOCUMENT_VERSION,
    plan,
    seq: 0,
    installation: { devices: [], cables: [], acousticSources: [], placements: [] },
    layout: { devices: {}, sources: {} },
    probes: [],
  };
}

function clonePoint(point: Point): Point {
  return { xM: point.xM, yM: point.yM };
}

function clonePoints(points: Readonly<Record<string, Point>>): Record<string, Point> {
  const copy: Record<string, Point> = {};
  for (const [key, point] of Object.entries(points)) {
    copy[key] = clonePoint(point);
  }
  return copy;
}

// Copie profonde d'un document : la copie ne partage aucun objet avec l'original. Les champs sont
// écrits dans un ordre fixe, pour que deux documents de même contenu aient la même écriture JSON ;
// les listes et les tables gardent l'ordre reçu. Un champ en trop n'est pas repris.
export function cloneDocument(document: ProjectDocument): ProjectDocument {
  const devices: Record<string, Record<string, Point>> = {};
  for (const [device, parts] of Object.entries(document.layout.devices)) {
    devices[device] = clonePoints(parts);
  }
  return {
    format: DOCUMENT_FORMAT,
    version: DOCUMENT_VERSION,
    plan: document.plan,
    seq: document.seq,
    installation: {
      devices: document.installation.devices.map((device) => ({
        id: device.id,
        def: device.def,
        params: { ...device.params },
      })),
      cables: document.installation.cables.map((cable) => ({
        id: cable.id,
        def: cable.def,
        lengthM: cable.lengthM,
        ends: [
          { device: cable.ends[0].device, port: cable.ends[0].port },
          { device: cable.ends[1].device, port: cable.ends[1].port },
        ],
      })),
      acousticSources: document.installation.acousticSources.map((source) => ({
        id: source.id,
        profile: source.profile,
        effort: source.effort,
      })),
      placements: document.installation.placements.map((placement) => ({
        source: placement.source,
        microphone: placement.microphone,
        distanceM: placement.distanceM,
      })),
    },
    layout: { devices, sources: clonePoints(document.layout.sources) },
    probes: document.probes.map((probe) => ({ id: probe.id, cable: probe.cable })),
  };
}

// ---------------------------------------------------------------------------------------------
// Contrôle d'un document (partie 2.2 ; partie 8, points 2, 3 et 21)
// ---------------------------------------------------------------------------------------------

function isArrayOf<T>(value: unknown, isItem: (item: unknown) => item is T): value is T[] {
  return Array.isArray(value) && value.every((item) => isItem(item));
}

function isPortRefShape(value: unknown): value is PortRef {
  return isRecord(value) && typeof value.device === 'string' && typeof value.port === 'string';
}

// Forme des objets du document. Les nombres (longueur, distance, coordonnées) et les valeurs des
// réglages ne sont pas jugés ici : une valeur inutilisable est l'affaire de l'étape des valeurs.
function isDeviceShape(value: unknown): value is DeviceInstance {
  return (
    isRecord(value) &&
    typeof value.id === 'string' &&
    typeof value.def === 'string' &&
    isRecord(value.params)
  );
}

function isCableShape(value: unknown): value is CableInstance {
  return (
    isRecord(value) &&
    typeof value.id === 'string' &&
    typeof value.def === 'string' &&
    Array.isArray(value.ends) &&
    value.ends.length === 2 &&
    value.ends.every((end) => isPortRefShape(end))
  );
}

function isSourceShape(value: unknown): value is { id: string; profile: string } {
  return isRecord(value) && typeof value.id === 'string' && typeof value.profile === 'string';
}

function isPlacementShape(value: unknown): value is { source: string; microphone: string } {
  return (
    isRecord(value) && typeof value.source === 'string' && typeof value.microphone === 'string'
  );
}

function isProbeShape(value: unknown): value is { id: string; cable: string } {
  return isRecord(value) && typeof value.id === 'string' && typeof value.cable === 'string';
}

function isRecordOf<T>(
  value: unknown,
  isItem: (item: unknown) => item is T,
): value is Record<string, T> {
  return isRecord(value) && Object.values(value).every((item) => isItem(item));
}

function isRecordOfRecords(value: unknown): value is Record<string, Record<string, unknown>> {
  return isRecordOf(value, isRecord);
}

function hasSections(value: Record<string, unknown>): value is Record<string, unknown> & {
  plan: string;
  installation: ProjectDocument['installation'];
  layout: ProjectDocument['layout'];
  probes: ProjectDocument['probes'];
} {
  const { installation, layout } = value;
  return (
    typeof value.plan === 'string' &&
    isRecord(installation) &&
    isArrayOf(installation.devices, isDeviceShape) &&
    isArrayOf(installation.cables, isCableShape) &&
    isArrayOf(installation.acousticSources, isSourceShape) &&
    isArrayOf(installation.placements, isPlacementShape) &&
    isRecord(layout) &&
    isRecordOf(layout.devices, isRecordOfRecords) &&
    isRecordOfRecords(layout.sources) &&
    isArrayOf(value.probes, isProbeShape)
  );
}

// Genres d'objets qui portent un identifiant créé par le moteur : lettre, puis un entier d'au moins
// 1, sans zéro de tête (partie 8, point 2).
const ID_KINDS = [
  { letter: 'd', one: 'un appareil', two: 'deux appareils' },
  { letter: 'c', one: 'un câble', two: 'deux câbles' },
  { letter: 's', one: 'une source', two: 'deux sources' },
  { letter: 'p', one: 'une sonde', two: 'deux sondes' },
] as const;

const ID_NUMBER = /^[1-9][0-9]*$/;

function invalid(message: string): Refusal {
  return reject('invalid-document', `Document illisible : ${message}.`);
}

// (a) Forme : format, version, compteur, structure, identifiants, unicité des visées, positions
// manquantes ou sans objet. Rend le document, dont la forme est alors sûre, ou le refus.
function checkShape(catalog: Catalog, value: unknown): ProjectDocument | Refusal {
  if (!isRecord(value)) {
    return invalid("ce n'est pas une installation du simulateur");
  }
  if (value.format !== DOCUMENT_FORMAT) {
    return invalid("son format n'est pas celui d'une installation du simulateur");
  }
  if (value.version !== DOCUMENT_VERSION) {
    return invalid("sa version n'est pas prise en charge");
  }
  const seq = value.seq;
  if (typeof seq !== 'number' || !Number.isSafeInteger(seq) || seq < 0) {
    return invalid("son compteur d'identifiants n'est pas un entier positif ou nul");
  }
  if (!hasSections(value)) {
    return invalid('sa structure est incomplète');
  }
  const document: ProjectDocument = {
    format: DOCUMENT_FORMAT,
    version: DOCUMENT_VERSION,
    plan: value.plan,
    seq,
    installation: value.installation,
    layout: value.layout,
    probes: value.probes,
  };
  const { installation, layout, probes } = document;

  // Identifiants : forme, unicité, numéro au plus égal au compteur.
  const idsByKind: readonly (readonly string[])[] = [
    installation.devices.map((device) => device.id),
    installation.cables.map((cable) => cable.id),
    installation.acousticSources.map((source) => source.id),
    probes.map((probe) => probe.id),
  ];
  for (const [rank, kind] of ID_KINDS.entries()) {
    const seen = new Set<string>();
    for (const id of idsByKind[rank] ?? []) {
      const number = id.slice(1);
      if (!id.startsWith(kind.letter) || !ID_NUMBER.test(number)) {
        return invalid(`${kind.one} porte un identifiant mal formé`);
      }
      if (seen.has(id)) {
        return invalid(`${kind.two} portent le même identifiant`);
      }
      seen.add(id);
      if (Number(number) > seq) {
        return invalid(
          "son compteur d'identifiants est en retard sur un identifiant déjà attribué",
        );
      }
    }
  }

  // Visées : une au plus par micro (partie 8.5, point 30). « aim-microphone » remplace la visée du
  // micro : seul un document écrit ailleurs peut en porter deux.
  const aiming = new Set<string>();
  for (const placement of installation.placements) {
    if (aiming.has(placement.microphone)) {
      return invalid('un même micro y vise deux fois une source');
    }
    aiming.add(placement.microphone);
  }

  // Positions : une par partie de chaque appareil et une par source, aucune sans objet.
  for (const device of installation.devices) {
    const positions = Object.hasOwn(layout.devices, device.id)
      ? layout.devices[device.id]
      : undefined;
    if (positions === undefined) {
      return invalid("un appareil n'a pas de position");
    }
    // Les parties sont celles du modèle : un modèle inconnu est jugé à l'étape des références.
    const def = findEquipment(catalog, device.def);
    if (def !== undefined) {
      const parts = partsOf(def).map((part) => part.id);
      if (parts.some((part) => !Object.hasOwn(positions, part))) {
        return invalid("une partie d'un appareil n'a pas de position");
      }
      if (Object.keys(positions).some((part) => !parts.includes(part))) {
        return invalid("une position désigne une partie que l'appareil n'a pas");
      }
    }
  }
  if (Object.keys(layout.devices).some((id) => findDevice(document, id) === undefined)) {
    return invalid('une position ne correspond à aucun appareil');
  }
  for (const source of installation.acousticSources) {
    if (!Object.hasOwn(layout.sources, source.id)) {
      return invalid("une source n'a pas de position");
    }
  }
  if (
    Object.keys(layout.sources).some(
      (id) => !installation.acousticSources.some((source) => source.id === id),
    )
  ) {
    return invalid('une position ne correspond à aucune source');
  }
  return document;
}

// (b) Références, puis micro visé sans capsule.
function checkReferences(catalog: Catalog, document: ProjectDocument): Refusal | null {
  const { installation, probes } = document;
  if (findPlan(catalog, document.plan) === undefined) {
    return reject('unknown-reference', 'Le plan de ce document est absent du catalogue.');
  }
  for (const device of installation.devices) {
    const def = findEquipment(catalog, device.def);
    if (def === undefined) {
      return reject(
        'unknown-reference',
        'Un appareil de ce document cite un modèle absent du catalogue.',
      );
    }
    if (Object.keys(device.params).some((id) => !def.params.some((param) => param.id === id))) {
      return reject(
        'unknown-reference',
        `Un réglage de ce document n'existe pas sur ${deviceName(def)}.`,
      );
    }
  }
  for (const cable of installation.cables) {
    if (findCableDef(catalog, cable.def) === undefined) {
      return reject(
        'unknown-reference',
        'Un câble de ce document cite un modèle absent du catalogue.',
      );
    }
    for (const end of cable.ends) {
      const resolved = resolvePort(catalog, document, end);
      if (isRefusal(resolved)) {
        return reject(
          'unknown-reference',
          'Un câble de ce document est branché sur un appareil ou un port introuvable.',
        );
      }
    }
  }
  for (const source of installation.acousticSources) {
    if (findAcousticProfile(catalog, source.profile) === undefined) {
      return reject(
        'unknown-reference',
        'Une source de ce document cite un profil acoustique absent du catalogue.',
      );
    }
  }
  for (const placement of installation.placements) {
    if (!installation.acousticSources.some((source) => source.id === placement.source)) {
      return reject('unknown-reference', 'Un micro de ce document vise une source introuvable.');
    }
    if (findDevice(document, placement.microphone) === undefined) {
      return reject(
        'unknown-reference',
        'Une source de ce document est visée par un appareil introuvable.',
      );
    }
  }
  for (const probe of probes) {
    if (findCable(document, probe.cable) === undefined) {
      return reject(
        'unknown-reference',
        'Une sonde de ce document est posée sur un câble introuvable.',
      );
    }
  }
  for (const placement of installation.placements) {
    const device = findDevice(document, placement.microphone);
    const def = device === undefined ? undefined : findEquipment(catalog, device.def);
    if (def !== undefined && !hasCapsule(def)) {
      return reject('not-a-microphone', notAMicrophoneMessage(def));
    }
  }
  return null;
}

// (c) Valeurs : réglages, longueurs de câble, niveaux de jeu, distances de visée, positions finies.
function checkValues(catalog: Catalog, document: ProjectDocument): Refusal | null {
  const { installation, layout } = document;
  for (const device of installation.devices) {
    const def = findEquipment(catalog, device.def);
    for (const param of def?.params ?? []) {
      if (def !== undefined && Object.hasOwn(device.params, param.id)) {
        const refusal = paramRefusal(def, param, device.params[param.id]);
        if (refusal !== null) {
          return refusal;
        }
      }
    }
  }
  for (const cable of installation.cables) {
    const def = findCableDef(catalog, cable.def);
    const refusal = def === undefined ? null : cableLengthRefusal(def, cable.lengthM);
    if (refusal !== null) {
      return refusal;
    }
  }
  if (installation.acousticSources.some((source) => !isEffort(source.effort))) {
    return reject('invalid-value', MESSAGES.badEffort);
  }
  for (const placement of installation.placements) {
    const refusal = aimDistanceRefusal(catalog, placement.distanceM);
    if (refusal !== null) {
      return refusal;
    }
  }
  const positions: unknown[] = [
    ...Object.values(layout.devices).flatMap((parts) => Object.values(parts)),
    ...Object.values(layout.sources),
  ];
  if (positions.some((position) => !isFinitePoint(position))) {
    return reject('invalid-value', MESSAGES.badPosition);
  }
  return null;
}

// (d) Positions dans le plan.
function checkPositions(catalog: Catalog, document: ProjectDocument): Refusal | null {
  const plan = findPlan(catalog, document.plan);
  if (plan === undefined) {
    return null;
  }
  const positions = [
    ...Object.values(document.layout.devices).flatMap((parts) => Object.values(parts)),
    ...Object.values(document.layout.sources),
  ];
  return positions.every((position) => isInPlan(plan, position))
    ? null
    : reject(
        'out-of-plan',
        `Un objet de ce document est hors du plan « ${plan.label} », qui mesure ${lengthText(plan.widthM)} sur ${lengthText(plan.depthM)}.`,
      );
}

// (e) Branchements, dans l'ordre des contrôles du lot L1.
function checkConnections(catalog: Catalog, document: ProjectDocument): Refusal | null {
  for (const cable of document.installation.cables) {
    const found = findConnectionProblem(catalog, document.installation, cable);
    if (found !== null) {
      return connectionRefusal(found);
    }
  }
  return null;
}

// (f) Longueurs : liaisons entre parties, puis câbles.
function checkLengths(catalog: Catalog, document: ProjectDocument): Refusal | null {
  for (const device of document.installation.devices) {
    const def = findEquipment(catalog, device.def);
    const positions = document.layout.devices[device.id];
    const refusal =
      def === undefined || positions === undefined ? null : linkTooShort(def, positions);
    if (refusal !== null) {
      return refusal;
    }
  }
  for (const cable of document.installation.cables) {
    const refusal = cableTooShort(catalog, document, cable);
    if (refusal !== null) {
      return refusal;
    }
  }
  return null;
}

// Contrôle les invariants d'un document. Le premier invariant rompu donne le motif ; un document
// valide est rendu en copie. Le document vient d'un fichier ou d'une sauvegarde : il est lu sans
// confiance, et une lecture qui échoue est une forme rompue.
export function validateDocument(catalog: Catalog, document: ProjectDocument): ActionResult {
  let checked: ProjectDocument | Refusal;
  try {
    checked = checkShape(catalog, document);
  } catch (error) {
    if (error instanceof EngineError) {
      throw error;
    }
    return invalid('sa lecture a échoué');
  }
  if (isRefusal(checked)) {
    return checked;
  }
  const refusal =
    checkReferences(catalog, checked) ??
    checkValues(catalog, checked) ??
    checkPositions(catalog, checked) ??
    checkConnections(catalog, checked) ??
    checkLengths(catalog, checked);
  return refusal ?? { ok: true, document: cloneDocument(checked) };
}
