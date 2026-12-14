// Lecture d'une sonde dans l'état calculé par le moteur (contrat du lot L1, partie 3, type Probe).
//
// Aucun niveau n'est calculé ici : la sonde lit ce que le moteur a rendu. Les seules opérations
// sont celles que le type Probe définit : l'écart entre deux ports (« difference ») et l'écart à
// une cible (« gain-to-target »).
import type { Probe } from '@labo-sono/content';
import type { InstallationState, PortRef, PortState } from '@labo-sono/engine';
import type { BenchUnit } from './format';

export interface ProbeReading {
  value: number;
  unit: BenchUnit;
}

function portState(state: InstallationState, ref: PortRef): PortState {
  const found = state.ports.find(
    (candidate) => candidate.device === ref.device && candidate.port === ref.port,
  );
  if (found === undefined) {
    throw new Error(`Le port ${ref.device}.${ref.port} est absent de l'état calculé.`);
  }
  return found;
}

function levelOf(state: InstallationState, ref: PortRef, value: 'peak' | 'mean'): number {
  const level = portState(state, ref)[value];
  if (level === null) {
    throw new Error(`Aucun signal sur le port ${ref.device}.${ref.port}.`);
  }
  return level;
}

export function readProbe(state: InstallationState, probe: Probe): ProbeReading {
  if (probe.kind === 'level') {
    const port = portState(state, probe.port);
    if (port.unit === null) {
      throw new Error(`Le port ${probe.port.device}.${probe.port.port} n'a pas de niveau audio.`);
    }
    if (probe.origin === undefined) {
      return { value: levelOf(state, probe.port, probe.value), unit: port.unit };
    }
    const signal = port.signals.find((candidate) => candidate.origin === probe.origin);
    if (signal === undefined) {
      throw new Error(`Aucun signal d'origine « ${probe.origin} » sur ce port.`);
    }
    return { value: signal[probe.value], unit: port.unit };
  }
  if (probe.kind === 'difference') {
    return {
      value: levelOf(state, probe.port, probe.value) - levelOf(state, probe.minus, probe.value),
      unit: 'dB',
    };
  }
  return { value: probe.target - levelOf(state, probe.port, probe.value), unit: 'dB' };
}

// L'unité lue convient-elle au résultat attendu ? Un niveau se lit dans la même unité. Un résultat
// en dB est un écart ou une perte : « une perte de pont diviseur se lit comme le niveau d'un port
// alimenté par une source de 0 dBu à vide » (contrat, partie 3), donc comme un niveau en dBu.
export function unitFits(read: BenchUnit, expected: BenchUnit): boolean {
  return read === expected || (expected === 'dB' && read === 'dBu');
}
