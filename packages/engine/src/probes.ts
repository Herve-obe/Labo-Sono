// Lecture des sondes (contrat du lot L2, partie 2.8 ; partie 8, point 14).
//
// Une sonde est posée sur un câble. Un câble est sans perte : ses deux bouts sont sur le même
// réseau, la lecture est celle du port de l'extrémité 0.
import { FAULT_CODES, WARNING_CODES } from './domain';
import type {
  InstallationState,
  PortRef,
  PortState,
  ProbeReading,
  ProjectDocument,
  SignalAtPort,
} from './domain';
import { EngineError } from './errors';

function stateOf(state: InstallationState, ref: PortRef): PortState {
  const found = state.ports.find((port) => port.device === ref.device && port.port === ref.port);
  if (found === undefined) {
    throw new EngineError(
      "Lecture d'une sonde impossible : l'état calculé ne décrit pas les ports de son câble.",
    );
  }
  return found;
}

function copySignal(signal: SignalAtPort): SignalAtPort {
  return {
    origin: signal.origin,
    path: signal.path.map((step) => ({ device: step.device, port: step.port })),
    peak: signal.peak,
    mean: signal.mean,
    polarityInverted: signal.polarityInverted,
    clipped: signal.clipped,
    amplified: signal.amplified,
  };
}

// Lit chaque sonde du document dans l'état calculé, dans l'ordre des sondes. L'état doit être celui
// de l'installation du document.
export function readProbes(document: ProjectDocument, state: InstallationState): ProbeReading[] {
  return document.probes.map((probe) => {
    const cable = document.installation.cables.find((candidate) => candidate.id === probe.cable);
    if (cable === undefined) {
      throw new EngineError("Lecture d'une sonde impossible : son câble est absent du document.");
    }
    const near = stateOf(state, cable.ends[0]);
    const far = stateOf(state, cable.ends[1]);
    // Un câble qui relie deux domaines (analogique et numérique) ne transporte rien : la lecture
    // est celle de l'extrémité qui porte un signal, la première si les deux en portent ou si
    // aucune n'en porte.
    const acrossDomains = near.unit !== far.unit;
    const read = acrossDomains && near.signals.length === 0 && far.signals.length > 0 ? far : near;
    return {
      probe: probe.id,
      cable: cable.id,
      unit: read.unit,
      peak: read.peak,
      mean: read.mean,
      status: read.status,
      signals: read.signals.map(copySignal),
      // Réunion de ceux des deux ports, dans l'ordre des listes.
      faults: FAULT_CODES.filter((code) => near.faults.includes(code) || far.faults.includes(code)),
      warnings: WARNING_CODES.filter(
        (code) => near.warnings.includes(code) || far.warnings.includes(code),
      ),
      // Le 48 V est présent sur l'un des deux ports.
      phantom: near.phantom || far.phantom,
    };
  });
}
