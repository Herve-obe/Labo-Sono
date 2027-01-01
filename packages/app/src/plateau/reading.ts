// Lecture de l'état calculé pour l'affichage. Rien n'est calculé ici : on retrouve dans la réponse
// du moteur ce qui concerne un port, un câble ou un appareil.
import type {
  CableInstance,
  FaultReport,
  InstallationState,
  PortRef,
  PortState,
  PortStatus,
  WarningCode,
} from '@labo-sono/engine';
import { WARNING_CODES } from '@labo-sono/engine';

export function portKey(ref: { device: string; port: string }): string {
  return `${ref.device}/${ref.port}`;
}

// Port dont un câble montre l'état. Un câble est sans perte : ses deux bouts portent le même
// signal, on lit l'extrémité 0. Entre deux domaines (analogique et numérique), rien ne passe : on
// lit l'extrémité qui porte un signal. C'est la règle de lecture d'une sonde (contrat du lot L2,
// partie 2.8), reprise telle quelle pour que le câble et sa sonde disent la même chose.
export function cableReading(
  cable: CableInstance,
  states: Map<string, PortState>,
): PortState | undefined {
  const near = states.get(portKey(cable.ends[0]));
  const far = states.get(portKey(cable.ends[1]));
  if (near === undefined || far === undefined) {
    return near ?? far;
  }
  const acrossDomains = near.unit !== far.unit;
  return acrossDomains && near.signals.length === 0 && far.signals.length > 0 ? far : near;
}

export function cableStatus(cable: CableInstance, states: Map<string, PortState>): PortStatus {
  return cableReading(cable, states)?.status ?? 'absent';
}

// Défauts du moteur qui touchent au moins un des ports donnés, dans l'ordre du moteur.
export function faultsOn(state: InstallationState | null, refs: PortRef[]): FaultReport[] {
  const keys = new Set(refs.map(portKey));
  return (state?.faults ?? []).filter((fault) => fault.ports.some((ref) => keys.has(portKey(ref))));
}

// Avertissements portés par au moins un des ports donnés, sans doublon, dans l'ordre du moteur.
export function warningsOn(states: Map<string, PortState>, refs: PortRef[]): WarningCode[] {
  const found = new Set<WarningCode>();
  for (const ref of refs) {
    for (const code of states.get(portKey(ref))?.warnings ?? []) {
      found.add(code);
    }
  }
  return WARNING_CODES.filter((code) => found.has(code));
}

export function statesByPort(state: InstallationState | null): Map<string, PortState> {
  const map = new Map<string, PortState>();
  for (const port of state?.ports ?? []) {
    map.set(portKey(port), port);
  }
  return map;
}
