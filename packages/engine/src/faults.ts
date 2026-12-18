// Défauts électriques (PRD, section 4 ; contrat du lot L1, partie 2.6 ; contrat du lot L2, partie
// 2.7, pour les règles revues par D-041).
//
// Chaque défaut trouvé donne un rapport, qui cite les ports qui le portent. Les défauts de câblage
// (niveau inadapté, impédance, sorties en parallèle, liaison asymétrique) se lisent dans la
// structure de l'installation : ils existent même quand la source est muette. Il en va de même de
// l'avertissement « source chargée ».
import type { FaultCode, FaultReport, PortRef, SignalKind } from './domain';
import { FAULT_CODES, IMPEDANCE_RATIO_MARGIN } from './domain';
import { formatNumber } from './errors';
import type { Model, ModelPort } from './model';
import { impedanceOf } from './model';
import type { Networks } from './network';
import { traceRoutes } from './network';
import type { Arrival } from './propagation';

// Défaut trouvé : son code, les rangs des ports qui le portent, son message.
interface Finding {
  code: FaultCode;
  ports: number[];
  message: string;
}

// Nom français des natures de signal, pour les messages.
const KIND_LABELS: Record<SignalKind, string> = {
  mic: 'micro',
  line: 'ligne',
  instrument: 'instrument',
  speaker: 'haut-parleur',
  digital: 'numérique',
  network: 'réseau',
  phantom: 'alimentation fantôme',
  clock: 'horloge',
};

// Natures concernées par le défaut d'asymétrie sur une grande longueur (contrat, partie 7).
const UNBALANCED_KINDS: readonly SignalKind[] = ['mic', 'line', 'instrument'];

// Natures de signal qu'une entrée admet sans défaut : celles de sa liste « accepts » quand elle en
// a une, sinon sa seule nature (contrat, partie 8, point 28 ; D-035).
function admittedKinds(port: ModelPort): readonly SignalKind[] {
  return port.def.accepts ?? [port.def.signal];
}

// Écrit une liste de natures en français : « micro », « instrument ou ligne », « micro, instrument
// ou ligne ».
function kindList(kinds: readonly SignalKind[]): string {
  const labels = kinds.map((kind) => KIND_LABELS[kind]);
  const last = labels.pop();
  if (last === undefined) {
    return '';
  }
  return labels.length === 0 ? last : `${labels.join(', ')} ou ${last}`;
}

function levelMismatches(model: Model, networks: Networks): Finding[] {
  // Nature non admise reçue par chaque entrée active : la première trouvée suffit au message.
  const received = new Map<number, SignalKind>();
  for (const network of networks.list) {
    if (network.domain !== 'analog') {
      continue;
    }
    for (const source of network.sources) {
      // La nature du signal est celle de la sortie non transparente la plus proche en amont.
      const natures = traceRoutes(model, networks, source, new Set()).nature;
      for (const index of network.ports) {
        const port = model.ports[index];
        const nature = natures.get(index);
        if (
          port !== undefined &&
          port.isActiveInput &&
          nature !== undefined &&
          !admittedKinds(port).includes(nature) &&
          !received.has(index)
        ) {
          received.set(index, nature);
        }
      }
    }
  }
  const findings: Finding[] = [];
  for (const [index, nature] of received) {
    const port = model.ports[index];
    if (port !== undefined) {
      const admitted = admittedKinds(port);
      // Une liste vide n'admet rien (le schéma du contenu la refuse).
      const admits =
        admitted.length === 0
          ? "cette entrée n'admet aucun niveau"
          : `cette entrée admet un signal de niveau ${kindList(admitted)}`;
      findings.push({
        code: 'level-mismatch',
        ports: [index],
        message: `Niveau inadapté : ${admits} et reçoit un signal de niveau ${KIND_LABELS[nature]}.`,
      });
    }
  }
  return findings;
}

// Charge d'une source, jugée par rapport à son impédance (contrat du lot L2, partie 2.7 ; D-041,
// réponse 3 ; D-042). Deux seuils, lus dans les réglages :
//   - sous « impedanceFaultRatio » : défaut « impedance » (à 0, jamais) ;
//   - de ce rapport, compris, à « minLoadToSourceRatio », exclu : avertissement « source chargée ».
// Le défaut et l'avertissement ne se cumulent pas. Les deux sont portés par la sortie et par les
// entrées du réseau.
// Les deux seuils se comparent avec une marge relative d'arrondi (contrat du lot L2, partie 8.5,
// point 27) : une charge au rapport 1 exactement, ramenée par un transformateur, donne toujours
// l'avertissement, jamais le défaut, quel que soit l'arrondi du calcul.
interface LoadFindings {
  faults: Finding[];
  // Rangs des ports qui portent l'avertissement « loaded-source ».
  warned: Set<number>;
}

// La charge est sous « ratio » fois l'impédance de la source, marge d'arrondi déduite.
function isUnderRatio(loadOhm: number, ratio: number, sourceOhm: number): boolean {
  return loadOhm < ratio * sourceOhm * (1 - IMPEDANCE_RATIO_MARGIN);
}

function loadFindings(model: Model, networks: Networks): LoadFindings {
  const warningRatio = model.settings.minLoadToSourceRatio;
  const faultRatio = model.settings.impedanceFaultRatio;
  const faults: Finding[] = [];
  const warned = new Set<number>();
  for (const network of networks.list) {
    const [source, ...others] = network.sources;
    // Le critère ne vaut que pour un réseau à une seule source.
    if (network.domain !== 'analog' || source === undefined || others.length > 0) {
      continue;
    }
    const port = model.ports[source];
    // Charge totale vue par la sortie, entrées passives comprises (partie 8, point 12).
    const loadOhm = networks.driveOfSource.get(source)?.loadOhm ?? null;
    const sourceOhm = port === undefined ? null : impedanceOf(port);
    if (loadOhm === null || sourceOhm === null) {
      continue;
    }
    // Porté par la sortie et par les entrées du réseau.
    const ports = [source, ...network.loads];
    if (isUnderRatio(loadOhm, faultRatio, sourceOhm)) {
      faults.push({
        code: 'impedance',
        ports,
        message: `Impédance inadaptée : la charge vue par la source (${formatNumber(loadOhm)} Ω) est inférieure à ${formatNumber(faultRatio)} fois son impédance (${formatNumber(sourceOhm)} Ω).`,
      });
    } else if (isUnderRatio(loadOhm, warningRatio, sourceOhm)) {
      for (const index of ports) {
        warned.add(index);
      }
    }
  }
  return { faults, warned };
}

// Une sortie qui exige le 48 V n'est signalée que si elle est reliée à une entrée (D-041, réponse
// 5) : son réseau contient un port de sens « in » ou « bidir » d'un autre appareil, entrée d'un
// appareil passif comprise (contrat du lot L2, partie 8, point 11).
function reachesAnotherInput(model: Model, networks: Networks, port: ModelPort): boolean {
  const network = networks.networkOfPort[port.index];
  if (network === null || network === undefined) {
    return false;
  }
  return network.ports.some((index) => {
    const other = model.ports[index];
    return (
      other !== undefined && other.deviceIndex !== port.deviceIndex && other.def.direction !== 'out'
    );
  });
}

function phantomFaults(model: Model, networks: Networks, phantom: readonly boolean[]): Finding[] {
  const findings: Finding[] = [];
  for (const port of model.ports) {
    const powered = phantom[port.index] === true;
    if (port.def.phantom === 'required' && !powered && reachesAnotherInput(model, networks, port)) {
      findings.push({
        code: 'phantom-missing',
        ports: [port.index],
        message:
          "Alimentation fantôme absente : cette sortie a besoin du 48 V et ne produit rien tant qu'elle ne le reçoit pas.",
      });
    }
    if (port.def.phantom === 'danger' && powered) {
      findings.push({
        code: 'phantom-danger',
        ports: [port.index],
        message:
          "Alimentation fantôme dangereuse : cette sortie reçoit le 48 V alors qu'elle ne le supporte pas.",
      });
    }
  }
  return findings;
}

function isBalanced(port: ModelPort | undefined): boolean {
  // Un port qui ne déclare pas sa symétrie est tenu pour asymétrique (contrat, partie 7).
  return port?.def.balanced === true;
}

function unbalancedLongFaults(model: Model): Finding[] {
  const maxLengthM = model.settings.unbalancedMaxLengthM;
  const findings: Finding[] = [];
  for (const cable of model.cables) {
    const [a, b] = cable.ends;
    const first = model.ports[a];
    const second = model.ports[b];
    if (first === undefined || second === undefined || a === b) {
      continue;
    }
    const concerned =
      UNBALANCED_KINDS.includes(first.def.signal) && UNBALANCED_KINDS.includes(second.def.signal);
    const unbalanced = cable.def.balanced !== true || !isBalanced(first) || !isBalanced(second);
    if (concerned && unbalanced && cable.instance.lengthM > maxLengthM) {
      findings.push({
        code: 'unbalanced-long',
        ports: [a, b],
        message: `Liaison asymétrique trop longue : ${formatNumber(cable.instance.lengthM)} m de câble, pour une limite de ${formatNumber(maxLengthM)} m.`,
      });
    }
  }
  return findings;
}

function polarityFaults(strongest: readonly (Arrival | null)[]): Finding[] {
  const findings: Finding[] = [];
  for (const [index, signal] of strongest.entries()) {
    if (signal !== null && signal.inverted) {
      findings.push({
        code: 'polarity-inverted',
        ports: [index],
        message: 'Polarité inversée : le signal arrive sur ce port en opposition de polarité.',
      });
    }
  }
  return findings;
}

function parallelOutputFaults(networks: Networks): Finding[] {
  const findings: Finding[] = [];
  for (const network of networks.list) {
    if (network.domain === 'analog' && network.sources.length >= 2) {
      findings.push({
        code: 'outputs-in-parallel',
        // Porté par tous les ports du réseau.
        ports: [...network.ports],
        message: `Sorties en parallèle : ${network.sources.length} sorties sont reliées ensemble et débitent l'une dans l'autre.`,
      });
    }
  }
  return findings;
}

function compareRanks(a: readonly number[], b: readonly number[]): number {
  const length = Math.min(a.length, b.length);
  for (let index = 0; index < length; index += 1) {
    const difference = (a[index] ?? 0) - (b[index] ?? 0);
    if (difference !== 0) {
      return difference;
    }
  }
  return a.length - b.length;
}

export interface Faults {
  // Défauts de chaque port, dans l'ordre de FAULT_CODES, sans doublon.
  byPort: FaultCode[][];
  // Ports qui portent l'avertissement « source chargée ».
  loadedSource: boolean[];
  // Rapports, dans l'ordre de FAULT_CODES, puis du rang du premier port concerné.
  reports: FaultReport[];
}

// Cherche tous les défauts de l'installation. « strongest » donne le signal le plus fort de chaque
// port (null s'il n'en a pas).
export function findFaults(
  model: Model,
  networks: Networks,
  phantom: readonly boolean[],
  strongest: readonly (Arrival | null)[],
): Faults {
  const load = loadFindings(model, networks);
  const findings: Finding[] = [
    ...levelMismatches(model, networks),
    ...load.faults,
    ...phantomFaults(model, networks, phantom),
    ...unbalancedLongFaults(model),
    ...polarityFaults(strongest),
    ...parallelOutputFaults(networks),
  ];
  for (const finding of findings) {
    finding.ports = [...new Set(finding.ports)].sort((a, b) => a - b);
  }
  // Tri stable : à code et ports égaux, l'ordre de découverte est gardé.
  findings.sort(
    (a, b) =>
      FAULT_CODES.indexOf(a.code) - FAULT_CODES.indexOf(b.code) || compareRanks(a.ports, b.ports),
  );

  const carried: Set<FaultCode>[] = model.ports.map(() => new Set<FaultCode>());
  const reports: FaultReport[] = [];
  for (const finding of findings) {
    const ports: PortRef[] = [];
    for (const index of finding.ports) {
      const port = model.ports[index];
      if (port !== undefined) {
        carried[index]?.add(finding.code);
        ports.push({ device: port.deviceId, port: port.def.id });
      }
    }
    reports.push({ code: finding.code, ports, message: finding.message });
  }
  return {
    byPort: carried.map((codes) => FAULT_CODES.filter((code) => codes.has(code))),
    loadedSource: model.ports.map((port) => load.warned.has(port.index)),
    reports,
  };
}
