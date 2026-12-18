// Actions sur le document (contrat du lot L2, partie 2.3 ; partie 8, points 4 à 8 et 20).
//
// applyAction est pure : elle ne modifie ni le catalogue ni le document reçus, et le document
// rendu ne partage aucun objet avec eux. Chaque action travaille sur une copie du document, qu'elle
// seule connaît. Les contrôles suivent le même ordre que ceux d'un document importé : références,
// valeurs, positions, branchements, longueurs.
import { findConnectionProblem } from './connection';
import type {
  Action,
  ActionResult,
  CableInstance,
  Catalog,
  PlanDef,
  Point,
  ProjectDocument,
} from './domain';
import { EngineError } from './errors';
import {
  MESSAGES,
  aimDistanceRefusal,
  cableLengthRefusal,
  cableTooShort,
  cloneDocument,
  connectionRefusal,
  createDocument,
  findAcousticProfile,
  findCable,
  findCableDef,
  findDevice,
  findEquipment,
  findPlan,
  hasCapsule,
  isEffort,
  isRecord,
  isRefusal,
  linkTooShort,
  notAMicrophoneMessage,
  paramRefusal,
  partOfPort,
  partPositions,
  partsOf,
  placeOnPlan,
  reject,
  resolvePort,
  unknownParamMessage,
  unknownPartMessage,
  validateDocument,
} from './document';

type ActionOf<T extends Action['type']> = Extract<Action, { type: T }>;

function accept(document: ProjectDocument): ActionResult {
  return { ok: true, document };
}

// Plan du document. Un document rendu par le moteur cite toujours un plan du catalogue ; un autre
// catalogue que celui qui a servi à le construire est une erreur de l'appelant.
function planOf(catalog: Catalog, document: ProjectDocument): PlanDef {
  const plan = findPlan(catalog, document.plan);
  if (plan === undefined) {
    throw new EngineError('Le plan de ce document est absent du catalogue.');
  }
  return plan;
}

// Identifiant d'un objet créé : la lettre de son genre et le numéro suivant du compteur. Le
// compteur avance de 1 par objet créé et ne recule jamais.
function nextId(document: ProjectDocument, letter: 'd' | 'c' | 's' | 'p'): string {
  document.seq += 1;
  return `${letter}${String(document.seq)}`;
}

function newDocument(catalog: Catalog, action: ActionOf<'new-document'>): ActionResult {
  if (findPlan(catalog, action.plan) === undefined) {
    return reject('unknown-reference', MESSAGES.unknownPlan);
  }
  return accept(createDocument(catalog, action.plan));
}

function addDevice(
  catalog: Catalog,
  next: ProjectDocument,
  action: ActionOf<'add-device'>,
): ActionResult {
  const def = findEquipment(catalog, action.def);
  if (def === undefined) {
    return reject('unknown-reference', MESSAGES.unknownModel);
  }
  const plan = planOf(catalog, next);
  // La position donnée est contrôlée telle quelle ; les parties suivantes, elles, sont ramenées
  // dans le plan (partie 8, point 4).
  const origin = placeOnPlan(catalog, plan, action.at);
  if (isRefusal(origin)) {
    return origin;
  }
  const id = nextId(next, 'd');
  // Aucun réglage : les valeurs par défaut de la description s'appliquent, comme au lot L1.
  next.installation.devices.push({ id, def: def.id, params: {} });
  next.layout.devices[id] = partPositions(catalog, plan, def, {
    xM: action.at.xM,
    yM: action.at.yM,
  });
  return accept(next);
}

function moveDevice(
  catalog: Catalog,
  next: ProjectDocument,
  action: ActionOf<'move-device'>,
): ActionResult {
  const device = findDevice(next, action.device);
  if (device === undefined) {
    return reject('unknown-reference', MESSAGES.unknownDevice);
  }
  const def = findEquipment(catalog, device.def);
  if (def === undefined) {
    return reject('unknown-reference', MESSAGES.unknownModel);
  }
  if (!partsOf(def).some((part) => part.id === action.part)) {
    return reject('unknown-reference', unknownPartMessage(def));
  }
  const to = placeOnPlan(catalog, planOf(catalog, next), action.to);
  if (isRefusal(to)) {
    return to;
  }
  const positions: Record<string, Point> = { ...next.layout.devices[device.id], [action.part]: to };
  next.layout.devices[device.id] = positions;
  const link = linkTooShort(def, positions);
  if (link !== null) {
    return link;
  }
  // Seuls les câbles de la partie déplacée sont jugés ; le premier trop court, dans l'ordre de
  // pose, donne le message.
  for (const cable of next.installation.cables) {
    const onMovedPart = cable.ends.some(
      (end) => end.device === device.id && partOfPort(def, end.port) === action.part,
    );
    const tooShort = onMovedPart ? cableTooShort(catalog, next, cable) : null;
    if (tooShort !== null) {
      return tooShort;
    }
  }
  return accept(next);
}

// Retire des câbles, et les sondes posées dessus.
function dropCables(next: ProjectDocument, isDropped: (cable: string) => boolean): void {
  next.installation.cables = next.installation.cables.filter((cable) => !isDropped(cable.id));
  next.probes = next.probes.filter((probe) => !isDropped(probe.cable));
}

function removeDevice(next: ProjectDocument, action: ActionOf<'remove-device'>): ActionResult {
  const device = findDevice(next, action.device);
  if (device === undefined) {
    return reject('unknown-reference', MESSAGES.unknownDevice);
  }
  const dropped = new Set(
    next.installation.cables
      .filter((cable) => cable.ends.some((end) => end.device === device.id))
      .map((cable) => cable.id),
  );
  dropCables(next, (cable) => dropped.has(cable));
  next.installation.devices = next.installation.devices.filter((other) => other.id !== device.id);
  next.installation.placements = next.installation.placements.filter(
    (placement) => placement.microphone !== device.id,
  );
  const { [device.id]: _removed, ...positions } = next.layout.devices;
  next.layout.devices = positions;
  return accept(next);
}

function setParam(
  catalog: Catalog,
  next: ProjectDocument,
  action: ActionOf<'set-param'>,
): ActionResult {
  const device = findDevice(next, action.device);
  if (device === undefined) {
    return reject('unknown-reference', MESSAGES.unknownDevice);
  }
  const def = findEquipment(catalog, device.def);
  if (def === undefined) {
    return reject('unknown-reference', MESSAGES.unknownModel);
  }
  const param = def.params.find((candidate) => candidate.id === action.param);
  if (param === undefined) {
    return reject('unknown-reference', unknownParamMessage(def));
  }
  const refusal = paramRefusal(def, param, action.value);
  if (refusal !== null) {
    return refusal;
  }
  device.params = { ...device.params, [param.id]: action.value };
  return accept(next);
}

function addCable(
  catalog: Catalog,
  next: ProjectDocument,
  action: ActionOf<'add-cable'>,
): ActionResult {
  const def = findCableDef(catalog, action.def);
  if (def === undefined) {
    return reject('unknown-reference', MESSAGES.unknownCableModel);
  }
  const ends: readonly unknown[] = Array.isArray(action.ends) ? action.ends : [];
  if (ends.length !== 2) {
    return reject('unknown-reference', MESSAGES.badCableEnds);
  }
  const first = resolvePort(catalog, next, ends[0]);
  if (isRefusal(first)) {
    return first;
  }
  const second = resolvePort(catalog, next, ends[1]);
  if (isRefusal(second)) {
    return second;
  }
  const length = cableLengthRefusal(def, action.lengthM);
  if (length !== null) {
    return length;
  }
  // ends[i] reçoit l'extrémité i de la description du câble : le sens demandé est gardé.
  const cable: CableInstance = {
    id: `c${String(next.seq + 1)}`,
    def: def.id,
    lengthM: action.lengthM,
    ends: [first.ref, second.ref],
  };
  const found = findConnectionProblem(catalog, next.installation, cable);
  if (found !== null) {
    return connectionRefusal(found);
  }
  const tooShort = cableTooShort(catalog, next, cable);
  if (tooShort !== null) {
    return tooShort;
  }
  cable.id = nextId(next, 'c');
  next.installation.cables.push(cable);
  return accept(next);
}

function setCableLength(
  catalog: Catalog,
  next: ProjectDocument,
  action: ActionOf<'set-cable-length'>,
): ActionResult {
  const cable = findCable(next, action.cable);
  if (cable === undefined) {
    return reject('unknown-reference', MESSAGES.unknownCable);
  }
  const def = findCableDef(catalog, cable.def);
  if (def === undefined) {
    return reject('unknown-reference', MESSAGES.unknownCableModel);
  }
  const length = cableLengthRefusal(def, action.lengthM);
  if (length !== null) {
    return length;
  }
  cable.lengthM = action.lengthM;
  return cableTooShort(catalog, next, cable) ?? accept(next);
}

function removeCable(next: ProjectDocument, action: ActionOf<'remove-cable'>): ActionResult {
  const cable = findCable(next, action.cable);
  if (cable === undefined) {
    return reject('unknown-reference', MESSAGES.unknownCable);
  }
  dropCables(next, (id) => id === cable.id);
  return accept(next);
}

function addSource(
  catalog: Catalog,
  next: ProjectDocument,
  action: ActionOf<'add-source'>,
): ActionResult {
  const profile = findAcousticProfile(catalog, action.profile);
  if (profile === undefined) {
    return reject('unknown-reference', MESSAGES.unknownProfile);
  }
  if (!isEffort(action.effort)) {
    return reject('invalid-value', MESSAGES.badEffort);
  }
  const at = placeOnPlan(catalog, planOf(catalog, next), action.at);
  if (isRefusal(at)) {
    return at;
  }
  const id = nextId(next, 's');
  next.installation.acousticSources.push({ id, profile: profile.id, effort: action.effort });
  next.layout.sources[id] = at;
  return accept(next);
}

function hasSource(document: ProjectDocument, id: unknown): boolean {
  return document.installation.acousticSources.some((source) => source.id === id);
}

function moveSource(
  catalog: Catalog,
  next: ProjectDocument,
  action: ActionOf<'move-source'>,
): ActionResult {
  if (!hasSource(next, action.source)) {
    return reject('unknown-reference', MESSAGES.unknownSource);
  }
  const to = placeOnPlan(catalog, planOf(catalog, next), action.to);
  if (isRefusal(to)) {
    return to;
  }
  next.layout.sources = { ...next.layout.sources, [action.source]: to };
  return accept(next);
}

function setSourceEffort(
  next: ProjectDocument,
  action: ActionOf<'set-source-effort'>,
): ActionResult {
  const source = next.installation.acousticSources.find(
    (candidate) => candidate.id === action.source,
  );
  if (source === undefined) {
    return reject('unknown-reference', MESSAGES.unknownSource);
  }
  if (!isEffort(action.effort)) {
    return reject('invalid-value', MESSAGES.badEffort);
  }
  source.effort = action.effort;
  return accept(next);
}

function removeSource(next: ProjectDocument, action: ActionOf<'remove-source'>): ActionResult {
  if (!hasSource(next, action.source)) {
    return reject('unknown-reference', MESSAGES.unknownSource);
  }
  next.installation.acousticSources = next.installation.acousticSources.filter(
    (source) => source.id !== action.source,
  );
  next.installation.placements = next.installation.placements.filter(
    (placement) => placement.source !== action.source,
  );
  const { [action.source]: _removed, ...positions } = next.layout.sources;
  next.layout.sources = positions;
  return accept(next);
}

function aimMicrophone(
  catalog: Catalog,
  next: ProjectDocument,
  action: ActionOf<'aim-microphone'>,
): ActionResult {
  const device = findDevice(next, action.microphone);
  if (device === undefined) {
    return reject('unknown-reference', MESSAGES.unknownDevice);
  }
  const def = findEquipment(catalog, device.def);
  if (def === undefined) {
    return reject('unknown-reference', MESSAGES.unknownModel);
  }
  if (!hasSource(next, action.source)) {
    return reject('unknown-reference', MESSAGES.unknownSource);
  }
  if (!hasCapsule(def)) {
    return reject('not-a-microphone', notAMicrophoneMessage(def));
  }
  const distance = aimDistanceRefusal(catalog, action.distanceM);
  if (distance !== null) {
    return distance;
  }
  // La visée remplace celle du micro, à la même place dans la liste ; une première visée s'ajoute
  // à la fin.
  const aim = { source: action.source, microphone: device.id, distanceM: action.distanceM };
  const placements = next.installation.placements;
  const rank = placements.findIndex((placement) => placement.microphone === device.id);
  next.installation.placements =
    rank < 0
      ? [...placements, aim]
      : [
          ...placements.slice(0, rank),
          aim,
          ...placements.slice(rank + 1).filter((placement) => placement.microphone !== device.id),
        ];
  return accept(next);
}

// Un appareil qui ne vise rien : l'action est sans effet, et acceptée.
function unaimMicrophone(
  next: ProjectDocument,
  action: ActionOf<'unaim-microphone'>,
): ActionResult {
  if (findDevice(next, action.microphone) === undefined) {
    return reject('unknown-reference', MESSAGES.unknownDevice);
  }
  next.installation.placements = next.installation.placements.filter(
    (placement) => placement.microphone !== action.microphone,
  );
  return accept(next);
}

function addProbe(next: ProjectDocument, action: ActionOf<'add-probe'>): ActionResult {
  const cable = findCable(next, action.cable);
  if (cable === undefined) {
    return reject('unknown-reference', MESSAGES.unknownCable);
  }
  next.probes.push({ id: nextId(next, 'p'), cable: cable.id });
  return accept(next);
}

function removeProbe(next: ProjectDocument, action: ActionOf<'remove-probe'>): ActionResult {
  if (!next.probes.some((probe) => probe.id === action.probe)) {
    return reject('unknown-reference', MESSAGES.unknownProbe);
  }
  next.probes = next.probes.filter((probe) => probe.id !== action.probe);
  return accept(next);
}

// Applique une action à un document. Rend le nouveau document, ou le motif du refus ; un refus
// laisse le compteur des identifiants où il était. Même document et même action : même résultat.
export function applyAction(
  catalog: Catalog,
  document: ProjectDocument,
  action: Action,
): ActionResult {
  // L'action vient de l'interface : une action illisible est refusée, pas exécutée.
  if (!isRecord(action)) {
    return reject('invalid-value', 'Action inutilisable : son genre est illisible.');
  }
  switch (action.type) {
    case 'new-document':
      return newDocument(catalog, action);
    case 'replace-document':
      // Le document donné est contrôlé ; valide, il est rendu en copie.
      return validateDocument(catalog, action.document);
    default:
      break;
  }
  // Copie de travail : les fonctions ci-dessus la modifient, elle n'est rendue que si l'action est
  // acceptée.
  const next = cloneDocument(document);
  switch (action.type) {
    case 'add-device':
      return addDevice(catalog, next, action);
    case 'move-device':
      return moveDevice(catalog, next, action);
    case 'remove-device':
      return removeDevice(next, action);
    case 'set-param':
      return setParam(catalog, next, action);
    case 'add-cable':
      return addCable(catalog, next, action);
    case 'set-cable-length':
      return setCableLength(catalog, next, action);
    case 'remove-cable':
      return removeCable(next, action);
    case 'add-source':
      return addSource(catalog, next, action);
    case 'move-source':
      return moveSource(catalog, next, action);
    case 'set-source-effort':
      return setSourceEffort(next, action);
    case 'remove-source':
      return removeSource(next, action);
    case 'aim-microphone':
      return aimMicrophone(catalog, next, action);
    case 'unaim-microphone':
      return unaimMicrophone(next, action);
    case 'add-probe':
      return addProbe(next, action);
    case 'remove-probe':
      return removeProbe(next, action);
    default:
      return reject('invalid-value', 'Action inutilisable : le moteur ne connaît pas ce genre.');
  }
}
