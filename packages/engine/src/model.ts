// Lecture de l'installation : chaque référence est résolue dans le catalogue, chaque paramètre
// prend sa valeur, chaque chemin interne est réduit à ce qu'il fait avec les réglages en cours.
//
// Le modèle rendu est une vue de travail, interne au moteur : il ne sort jamais du paquet et ne
// modifie ni le catalogue ni l'installation.
import type {
  CableDef,
  CableInstance,
  Catalog,
  Coupling,
  DeviceInstance,
  EngineSettings,
  EquipmentDef,
  Installation,
  InternalPath,
  Level,
  ParamDef,
  ParamRef,
  PortDef,
  SignalKind,
} from './domain';
import { dbfsToDbu, dbuToDbfs, dbvToDbu } from './conversions';
import { EngineError, formatExactNumber } from './errors';

// Domaine d'un port : niveau analogique (dBu), niveau numérique (dBFS), ou pas de niveau audio.
export type Domain = 'analog' | 'digital' | 'none';

export type ParamValue = boolean | number | string;

const DOMAIN_OF_KIND: Record<SignalKind, Domain> = {
  mic: 'analog',
  line: 'analog',
  instrument: 'analog',
  speaker: 'analog',
  digital: 'digital',
  network: 'none',
  phantom: 'none',
  clock: 'none',
};

export function domainOfKind(kind: SignalKind): Domain {
  return DOMAIN_OF_KIND[kind];
}

// Étage d'un chemin interne, une fois les paramètres lus : les étages inactifs ont disparu.
export type ResolvedStage =
  | { kind: 'gain'; db: number } // gain, ou atténuation si la valeur est négative
  | { kind: 'ratio'; divideBy: number } // transformateur n:1 : tension divisée par n
  | { kind: 'invert' }
  | { kind: 'mute' }
  | { kind: 'adc' }
  | { kind: 'dac' };

export interface ModelPort {
  // Rang du port dans l'état calculé.
  index: number;
  deviceIndex: number;
  deviceId: string;
  def: PortDef;
  domain: Domain;
  // Sortie active ou générateur : source de tension en série avec l'impédance du port.
  isSource: boolean;
  // Entrée active : elle charge le réseau de son impédance, si le port en déclare une.
  isActiveInput: boolean;
  // Port d'entrée d'un chemin passif (contrat du lot L2, partie 8, point 1) : s'il déclare une
  // impédance, elle charge le réseau, en parallèle avec la charge que le chemin ramène.
  isPassiveInput: boolean;
}

export interface ModelDevice {
  instance: DeviceInstance;
  def: EquipmentDef;
  params: ReadonlyMap<string, ParamValue>;
  portIndexById: ReadonlyMap<string, number>;
}

export interface ModelCable {
  instance: CableInstance;
  def: CableDef;
  // Rang des deux ports reliés.
  ends: readonly [number, number];
}

export interface ModelPath {
  deviceIndex: number;
  from: number;
  to: number;
  coupling: Coupling;
  transparent: boolean;
  stages: readonly ResolvedStage[];
  // Un étage de coupure est actif.
  muted: boolean;
  // Chemin passif : nombre impair d'inversions de polarité.
  inverts: boolean;
  // Chemin passif : rapport entre la tension du port « from » et celle du port « to ».
  voltageRatio: number;
  hasTransformer: boolean;
}

export interface Model {
  settings: EngineSettings;
  devices: readonly ModelDevice[];
  ports: readonly ModelPort[];
  cables: readonly ModelCable[];
  paths: readonly ModelPath[];
}

// ---------------------------------------------------------------------------------------------
// Contrôles de valeurs
// ---------------------------------------------------------------------------------------------

export function requireFinite(value: unknown, what: string): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    throw new EngineError(`Valeur inutilisable pour ${what} : un nombre fini est attendu.`);
  }
  return value;
}

function checkSettings(settings: EngineSettings): void {
  requireFinite(settings.alignmentDbuAt0Dbfs, "l'alignement numérique des réglages du moteur");
  requireFinite(settings.targetPeakDbfs?.min, 'la fenêtre cible numérique des réglages du moteur');
  requireFinite(settings.targetPeakDbfs?.max, 'la fenêtre cible numérique des réglages du moteur');
  requireFinite(settings.targetPeakDbu?.min, 'la fenêtre cible analogique des réglages du moteur');
  requireFinite(settings.targetPeakDbu?.max, 'la fenêtre cible analogique des réglages du moteur');
  requireFinite(settings.lowPeakBelowDbfs, 'le seuil de niveau faible des réglages du moteur');
  requireFinite(settings.unbalancedMaxLengthM, 'la longueur maximale en asymétrique');
  requireFinite(settings.minLoadToSourceRatio, "le rapport minimal d'impédances");
  requireFinite(settings.impedanceFaultRatio, "le rapport du défaut d'impédance");
  requireFinite(settings.minDistanceM, 'la distance minimale entre une source et un micro');
}

// ---------------------------------------------------------------------------------------------
// Paramètres
// ---------------------------------------------------------------------------------------------

// Ce qui rend une valeur inutilisable pour un paramètre. Le lot L1 en fait une exception, le lot L2
// un refus « invalid-value » (contrat du lot L2, partie 2.3) : la règle est écrite une seule fois.
export type ParamProblem =
  | { kind: 'not-boolean' }
  | { kind: 'not-finite' }
  | { kind: 'below-min'; value: number; min: number }
  | { kind: 'above-max'; value: number; max: number }
  | { kind: 'not-an-option' };

export function findParamProblem(param: ParamDef, value: unknown): ParamProblem | null {
  if (param.kind === 'boolean' && typeof value !== 'boolean') {
    return { kind: 'not-boolean' };
  }
  if (param.kind === 'number') {
    if (typeof value !== 'number' || !Number.isFinite(value)) {
      return { kind: 'not-finite' };
    }
    // Bornes déclarées par le modèle (contrat, partie 8, point 29 ; D-037). Une borne absente
    // laisse son côté libre. Le pas n'est pas contrôlé : c'est une aide de l'interface.
    if (typeof param.min === 'number' && value < param.min) {
      return { kind: 'below-min', value, min: param.min };
    }
    if (typeof param.max === 'number' && value > param.max) {
      return { kind: 'above-max', value, max: param.max };
    }
  }
  if (param.kind === 'enum') {
    const options = param.options ?? [];
    if (typeof value !== 'string' || !options.some((option) => option.value === value)) {
      return { kind: 'not-an-option' };
    }
  }
  return null;
}

// Phrase qui dit pourquoi la valeur est refusée ; « where » désigne le réglage.
export function describeParamProblem(found: ParamProblem, where: string): string {
  switch (found.kind) {
    case 'not-boolean':
      return `Valeur inutilisable pour ${where} : vrai ou faux est attendu.`;
    case 'not-finite':
      return `Valeur inutilisable pour ${where} : un nombre fini est attendu.`;
    case 'below-min':
      return `Valeur hors bornes pour ${where} : ${formatExactNumber(found.value)} est sous le minimum de ${formatExactNumber(found.min)}.`;
    case 'above-max':
      return `Valeur hors bornes pour ${where} : ${formatExactNumber(found.value)} dépasse le maximum de ${formatExactNumber(found.max)}.`;
    case 'not-an-option':
      return `Valeur inutilisable pour ${where} : ce choix n'existe pas.`;
  }
}

function checkParamValue(device: DeviceInstance, param: ParamDef, value: ParamValue): void {
  const found = findParamProblem(param, value);
  if (found !== null) {
    throw new EngineError(
      describeParamProblem(found, `le réglage « ${param.id} » de l'appareil « ${device.id} »`),
    );
  }
}

function resolveParams(device: DeviceInstance, def: EquipmentDef): Map<string, ParamValue> {
  // Un réglage qui ne correspond à aucun paramètre du modèle est une référence inconnue.
  for (const id of Object.keys(device.params)) {
    if (!def.params.some((param) => param.id === id)) {
      throw new EngineError(
        `L'appareil « ${device.id} » porte un réglage que son modèle n'a pas : « ${id} ».`,
      );
    }
  }
  const values = new Map<string, ParamValue>();
  for (const param of def.params) {
    // Un paramètre absent de l'installation prend sa valeur par défaut.
    const own = Object.hasOwn(device.params, param.id) ? device.params[param.id] : undefined;
    const value = own ?? param.default;
    checkParamValue(device, param, value);
    values.set(param.id, value);
  }
  return values;
}

function readParam(device: ModelDevice, ref: ParamRef): ParamValue {
  const value = device.params.get(ref.param);
  if (value === undefined) {
    throw new EngineError(
      `Le modèle « ${device.def.id} » cite un paramètre qu'il ne décrit pas : « ${ref.param} ».`,
    );
  }
  return value;
}

export function readBooleanParam(device: ModelDevice, ref: ParamRef): boolean {
  const value = readParam(device, ref);
  if (typeof value !== 'boolean') {
    throw new EngineError(
      `Le paramètre « ${ref.param} » du modèle « ${device.def.id} » commande un étage : vrai ou faux est attendu.`,
    );
  }
  return value;
}

export function readNumberParam(device: ModelDevice, ref: ParamRef): number {
  return requireFinite(
    readParam(device, ref),
    `le paramètre « ${ref.param} » du modèle « ${device.def.id} »`,
  );
}

export function readTextParam(device: ModelDevice, paramId: string): string {
  const value = readParam(device, { param: paramId });
  if (typeof value !== 'string') {
    throw new EngineError(
      `Le paramètre « ${paramId} » du modèle « ${device.def.id} » doit offrir un choix parmi une liste.`,
    );
  }
  return value;
}

// ---------------------------------------------------------------------------------------------
// Chemins internes
// ---------------------------------------------------------------------------------------------

function resolveStages(device: ModelDevice, path: InternalPath): ResolvedStage[] {
  const stages: ResolvedStage[] = [];
  for (const stage of path.stages) {
    switch (stage.kind) {
      case 'gain': {
        const db =
          typeof stage.db === 'number'
            ? requireFinite(stage.db, `un gain du modèle « ${device.def.id} »`)
            : readNumberParam(device, stage.db);
        stages.push({ kind: 'gain', db });
        break;
      }
      case 'pad':
        // « db » est la valeur de l'atténuation, positive : 20 retire 20 dB (contrat, partie 7).
        if (readBooleanParam(device, stage.when)) {
          const db = requireFinite(stage.db, `un atténuateur du modèle « ${device.def.id} »`);
          stages.push({ kind: 'gain', db: -db });
        }
        break;
      case 'polarity':
        if (stage.when === undefined || readBooleanParam(device, stage.when)) {
          stages.push({ kind: 'invert' });
        }
        break;
      case 'mute':
        if (readBooleanParam(device, stage.when)) {
          stages.push({ kind: 'mute' });
        }
        break;
      case 'transformer': {
        // Un transformateur n'a sa place que sur un chemin passif : sur un chemin actif, la
        // description est refusée, et non réinterprétée (contrat, partie 8, points 30 et 50). Seuls
        // les modèles des appareils posés dans l'installation sont lus ici.
        if (path.coupling !== 'passive') {
          throw new EngineError(
            `Le modèle « ${device.def.id} » décrit un transformateur sur un chemin actif, du port « ${path.from} » au port « ${path.to} » : un transformateur n'a sa place que sur un chemin passif.`,
          );
        }
        const ratio = requireFinite(
          stage.ratio,
          `un rapport de transformateur du modèle « ${device.def.id} »`,
        );
        if (ratio <= 0) {
          throw new EngineError(
            `Valeur inutilisable pour un rapport de transformateur du modèle « ${device.def.id} » : un nombre positif est attendu.`,
          );
        }
        stages.push({ kind: 'ratio', divideBy: ratio });
        break;
      }
      case 'adc':
        stages.push({ kind: 'adc' });
        break;
      case 'dac':
        stages.push({ kind: 'dac' });
        break;
    }
  }
  return stages;
}

function portIndexOf(device: ModelDevice, portId: string, what: string): number {
  const index = device.portIndexById.get(portId);
  if (index === undefined) {
    throw new EngineError(
      `Le modèle « ${device.def.id} » cite, pour ${what}, un port qu'il ne décrit pas : « ${portId} ».`,
    );
  }
  return index;
}

function resolvePath(device: ModelDevice, deviceIndex: number, path: InternalPath): ModelPath {
  const stages = resolveStages(device, path);
  let voltageRatio = 1;
  let inverts = false;
  let hasTransformer = false;
  for (const stage of stages) {
    if (stage.kind === 'ratio') {
      voltageRatio *= stage.divideBy;
      hasTransformer = true;
    } else if (stage.kind === 'gain') {
      // HYPOTHÈSE DU SIMULATEUR : sur un chemin passif, un gain ou un atténuateur est traité comme
      // un rapport de tension idéal, à la manière d'un transformateur (les impédances sont ramenées
      // par le carré du rapport).
      voltageRatio *= 10 ** (-stage.db / 20);
    } else if (stage.kind === 'invert') {
      inverts = !inverts;
    }
  }
  return {
    deviceIndex,
    from: portIndexOf(device, path.from, 'un chemin interne'),
    to: portIndexOf(device, path.to, 'un chemin interne'),
    coupling: path.coupling,
    transparent: path.transparent === true,
    stages,
    muted: stages.some((stage) => stage.kind === 'mute'),
    inverts,
    voltageRatio,
    hasTransformer,
  };
}

// ---------------------------------------------------------------------------------------------
// Niveaux limites
// ---------------------------------------------------------------------------------------------

// Exprime un niveau de la description dans l'unité du port : dBu en analogique, dBFS en numérique.
// Entre les deux domaines, c'est l'alignement qui fait correspondre les niveaux.
export function levelInDomain(level: Level, domain: Domain, settings: EngineSettings): number {
  const value = requireFinite(level.value, 'un niveau de la description');
  if (domain === 'digital') {
    if (level.unit === 'dBFS') {
      return value;
    }
    const dbu = level.unit === 'dBV' ? dbvToDbu(value) : value;
    return dbuToDbfs(dbu, settings.alignmentDbuAt0Dbfs);
  }
  if (level.unit === 'dBFS') {
    return dbfsToDbu(value, settings.alignmentDbuAt0Dbfs);
  }
  return level.unit === 'dBV' ? dbvToDbu(value) : value;
}

// Limite d'écrêtage d'un port, dans son unité : 0 dBFS en numérique (ou moins si la description le
// dit), « maxLevel » en analogique. Un port analogique sans « maxLevel » n'écrête pas.
export function clipLimitOf(port: ModelPort, settings: EngineSettings): number | null {
  if (port.domain === 'none') {
    return null;
  }
  const declared =
    port.def.maxLevel === undefined
      ? null
      : levelInDomain(port.def.maxLevel, port.domain, settings);
  if (port.domain === 'digital') {
    return declared === null ? 0 : Math.min(0, declared);
  }
  return declared;
}

// Impédance d'un port, si la description en donne une.
export function impedanceOf(port: ModelPort): number | null {
  if (port.def.impedanceOhm === undefined) {
    return null;
  }
  const value = requireFinite(
    port.def.impedanceOhm,
    `l'impédance du port « ${port.def.id} » de l'appareil « ${port.deviceId} »`,
  );
  if (value < 0) {
    throw new EngineError(
      `Valeur inutilisable pour l'impédance du port « ${port.def.id} » de l'appareil « ${port.deviceId} » : elle est négative.`,
    );
  }
  return value;
}

// ---------------------------------------------------------------------------------------------
// Résolution
// ---------------------------------------------------------------------------------------------

export function resolveModel(catalog: Catalog, installation: Installation): Model {
  checkSettings(catalog.settings);

  const devices: ModelDevice[] = [];
  const ports: ModelPort[] = [];
  const deviceIndexById = new Map<string, number>();

  for (const instance of installation.devices) {
    if (deviceIndexById.has(instance.id)) {
      throw new EngineError(
        `L'installation contient deux appareils de même identifiant : « ${instance.id} ».`,
      );
    }
    const def = catalog.equipment.find((candidate) => candidate.id === instance.def);
    if (def === undefined) {
      throw new EngineError(
        `L'appareil « ${instance.id} » cite un modèle absent du catalogue : « ${instance.def} ».`,
      );
    }
    const deviceIndex = devices.length;
    const portIndexById = new Map<string, number>();
    for (const portDef of def.ports) {
      portIndexById.set(portDef.id, ports.length);
      ports.push({
        index: ports.length,
        deviceIndex,
        deviceId: instance.id,
        def: portDef,
        domain: domainOfKind(portDef.signal),
        isSource: false,
        isActiveInput: false,
        isPassiveInput: false,
      });
    }
    deviceIndexById.set(instance.id, deviceIndex);
    devices.push({ instance, def, params: resolveParams(instance, def), portIndexById });
  }

  // Chemins internes, puis rôle électrique de chaque port.
  const paths: ModelPath[] = [];
  const touchedByPassivePath = new Set<number>();
  const passiveInputs = new Set<number>();
  const activeInputs = new Set<number>();
  const sources = new Set<number>();
  for (const [deviceIndex, device] of devices.entries()) {
    for (const pathDef of device.def.paths) {
      const path = resolvePath(device, deviceIndex, pathDef);
      paths.push(path);
      if (path.coupling === 'active') {
        activeInputs.add(path.from);
        sources.add(path.to);
      } else {
        touchedByPassivePath.add(path.from);
        touchedByPassivePath.add(path.to);
        passiveInputs.add(path.from);
      }
    }
    for (const generator of device.def.generators) {
      sources.add(portIndexOf(device, generator.port, 'un générateur'));
    }
    for (const supply of device.def.phantomSupplies) {
      for (const portId of supply.ports) {
        portIndexOf(device, portId, 'une alimentation fantôme');
      }
      readBooleanParam(device, supply.when);
    }
  }
  for (const port of ports) {
    port.isSource = sources.has(port.index);
    // Une entrée sans chemin interne est une charge comme une autre (contrat, partie 7). L'entrée
    // d'un appareil passif (fil, transformateur) n'est pas une charge : elle prolonge le réseau.
    port.isActiveInput =
      !port.isSource &&
      (activeInputs.has(port.index) ||
        (port.def.direction !== 'out' && !touchedByPassivePath.has(port.index)));
    // Seul le port d'entrée (« from ») d'un chemin passif est concerné. Une impédance déclarée sur
    // sa sortie garde le traitement du lot L1 : elle n'est pas une charge (partie 8, point 25).
    port.isPassiveInput = !port.isSource && !port.isActiveInput && passiveInputs.has(port.index);
  }

  // Câbles.
  const cables: ModelCable[] = [];
  for (const instance of installation.cables) {
    const def = catalog.cables.find((candidate) => candidate.id === instance.def);
    if (def === undefined) {
      throw new EngineError(
        `Le câble « ${instance.id} » cite un modèle absent du catalogue : « ${instance.def} ».`,
      );
    }
    // Longueur finie et jamais négative (contrat, partie 8, point 29 ; D-037). Zéro est admis.
    const lengthM = requireFinite(instance.lengthM, `la longueur du câble « ${instance.id} »`);
    if (lengthM < 0) {
      throw new EngineError(
        `Valeur inutilisable pour la longueur du câble « ${instance.id} » : elle est négative.`,
      );
    }
    const ends: number[] = [];
    for (const ref of instance.ends) {
      const deviceIndex = deviceIndexById.get(ref.device);
      const device = deviceIndex === undefined ? undefined : devices[deviceIndex];
      if (device === undefined) {
        throw new EngineError(
          `Le câble « ${instance.id} » est branché sur un appareil absent de l'installation : « ${ref.device} ».`,
        );
      }
      const portIndex = device.portIndexById.get(ref.port);
      if (portIndex === undefined) {
        throw new EngineError(
          `Le câble « ${instance.id} » est branché sur un port que l'appareil « ${ref.device} » n'a pas : « ${ref.port} ».`,
        );
      }
      ends.push(portIndex);
    }
    const [first, second] = ends;
    if (first === undefined || second === undefined || ends.length !== 2) {
      throw new EngineError(`Le câble « ${instance.id} » n'a pas exactement deux extrémités.`);
    }
    cables.push({ instance, def, ends: [first, second] });
  }

  return { settings: catalog.settings, devices, ports, cables, paths };
}
