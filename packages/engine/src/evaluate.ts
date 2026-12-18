// Calcul de l'état d'une installation (contrat du lot L1, parties 2.4 à 2.6 et 2.8 ; contrat du lot
// L2, partie 2.7, pour les règles d'état revues par D-041).
//
// Le moteur est sans mémoire : chaque appel reçoit le catalogue et l'installation, et rend un état
// neuf, qui ne partage aucun objet avec ses entrées. Mêmes entrées, même sortie, au bit près.
import type {
  Catalog,
  Installation,
  InstallationState,
  PortState,
  PortStatus,
  SignalAtPort,
  WarningCode,
} from './domain';
import { WARNING_CODES } from './domain';
import { dbuToDbfs } from './conversions';
import { EngineError } from './errors';
import { findFaults } from './faults';
import { generatedSignals } from './generators';
import type { Model, ModelPort } from './model';
import { resolveModel } from './model';
import { buildNetworks } from './network';
import { phantomPresence } from './phantom';
import type { Arrival, PortSignals } from './propagation';
import { propagate } from './propagation';

function compareText(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

// Signaux d'un port, triés par origine.
function sortedArrivals(signals: PortSignals): Arrival[] {
  return [...signals.live.values()].sort((a, b) => compareText(a.origin, b.origin));
}

// HYPOTHÈSE DU SIMULATEUR : avant le lot L3, les signaux ne sont pas additionnés. Le niveau d'un
// port qui reçoit plusieurs signaux est celui du plus fort (crête, puis niveau moyen ; à égalité,
// le premier dans l'ordre des origines).
function strongestOf(arrivals: readonly Arrival[]): Arrival | null {
  let strongest: Arrival | null = null;
  for (const arrival of arrivals) {
    if (
      strongest === null ||
      arrival.peak > strongest.peak ||
      (arrival.peak === strongest.peak && arrival.mean > strongest.mean)
    ) {
      strongest = arrival;
    }
  }
  return strongest;
}

// État d'un port (PRD, section 6 ; contrat, partie 2.5). Priorité : coupé, saturation, faible.
function statusOf(
  model: Model,
  port: ModelPort,
  signals: PortSignals,
  arrivals: readonly Arrival[],
  strongest: Arrival | null,
): PortStatus {
  if (strongest === null) {
    // Un signal existait en amont et un étage de coupure l'a coupé : « cut ». Sinon : « absent ».
    return signals.cut.size > 0 ? 'cut' : 'absent';
  }
  const { settings } = model;
  // Saturation : la crête d'un signal atteint la limite du port (0 dBFS, niveau maximal, niveau
  // acoustique maximal de la capsule). La limite d'une sortie ne vaut que pour son propre signal.
  if (arrivals.some((arrival) => arrival.hitLimit)) {
    return 'clipping';
  }
  // Trop faible : port ligne ou numérique dont la crête, exprimée en dBFS par l'alignement, est
  // sous le seuil. Les ports micro, instrument et haut-parleur ne sont jamais « trop faibles »
  // (réponse C). Le niveau n'est jugé qu'après le premier étage de gain (D-041, réponse 4) : le
  // signal le plus fort doit avoir traversé un chemin actif. La sortie d'une source, et l'entrée
  // qu'elle alimente, ne sont donc jamais « trop faibles ».
  if ((port.def.signal === 'line' || port.def.signal === 'digital') && strongest.amplified) {
    const peakDbfs =
      port.domain === 'digital'
        ? strongest.peak
        : dbuToDbfs(strongest.peak, settings.alignmentDbuAt0Dbfs);
    if (peakDbfs < settings.lowPeakBelowDbfs) {
      return 'low';
    }
  }
  return 'ok';
}

// Avertissement « marge réduite » : la crête dépasse le haut de la fenêtre cible sans écrêter
// (réponses A et B).
function hasReducedHeadroom(
  model: Model,
  port: ModelPort,
  status: PortStatus,
  strongest: Arrival | null,
): boolean {
  if (status !== 'ok' || strongest === null) {
    return false;
  }
  const { settings } = model;
  return port.domain === 'digital'
    ? strongest.peak > settings.targetPeakDbfs.max
    : port.def.signal === 'line' && strongest.peak > settings.targetPeakDbu.max;
}

// Avertissements d'un port, dans l'ordre de WARNING_CODES (contrat du lot L2, partie 8, point 12).
// « Source chargée » se lit dans la structure de l'installation : il ne dépend pas de l'état du
// port.
function warningsOf(reducedHeadroom: boolean, loadedSource: boolean): WarningCode[] {
  const carried: Record<WarningCode, boolean> = {
    'reduced-headroom': reducedHeadroom,
    'loaded-source': loadedSource,
  };
  return WARNING_CODES.filter((code) => carried[code]);
}

// JSON ne garde pas le signe du zéro : un zéro négatif est rendu sous la forme 0.
function plainZero(value: number): number {
  return value === 0 ? 0 : value;
}

function signalAtPort(model: Model, arrival: Arrival): SignalAtPort {
  return {
    origin: arrival.origin,
    path: arrival.path.map((index) => {
      const port = model.ports[index];
      return { device: port?.deviceId ?? '', port: port?.def.id ?? '' };
    }),
    peak: plainZero(arrival.peak),
    mean: plainZero(arrival.mean),
    polarityInverted: arrival.inverted,
    clipped: arrival.clipped,
    amplified: arrival.amplified,
  };
}

// Dernier garde-fou : l'état doit rester écrivable en JSON, sans valeur infinie ni NaN.
function checkFinite(state: InstallationState): void {
  const isBad = (value: number | null): boolean => value !== null && !Number.isFinite(value);
  for (const port of state.ports) {
    const bad =
      isBad(port.peak) ||
      isBad(port.mean) ||
      isBad(port.loadOhm) ||
      port.signals.some((signal) => isBad(signal.peak) || isBad(signal.mean));
    if (bad) {
      throw new EngineError(
        `Le calcul donne une valeur qui n'est pas un nombre fini sur le port « ${port.port} » de l'appareil « ${port.device} » : les valeurs du catalogue ou de l'installation sont inutilisables.`,
      );
    }
  }
}

// Calcule l'état de l'installation, port par port.
//
// Lève une erreur au message français si l'installation cite un appareil, un port, un câble, un
// profil ou un paramètre inconnu. Le contrôle mécanique des branchements n'est pas refait : une
// installation chargée telle quelle est calculée.
export function evaluate(catalog: Catalog, installation: Installation): InstallationState {
  const model = resolveModel(catalog, installation);
  const generated = generatedSignals(model, catalog, installation);
  const networks = buildNetworks(model);
  const phantom = phantomPresence(model);
  const signals = propagate(model, networks, phantom, generated);

  const arrivals = signals.map((entry) => sortedArrivals(entry));
  const strongest = arrivals.map((entry) => strongestOf(entry));
  const faults = findFaults(model, networks, phantom, strongest);

  const ports: PortState[] = model.ports.map((port) => {
    const own = arrivals[port.index] ?? [];
    const top = strongest[port.index] ?? null;
    const entry = signals[port.index] ?? { live: new Map(), cut: new Set() };
    const status = statusOf(model, port, entry, own, top);
    return {
      device: port.deviceId,
      port: port.def.id,
      unit: port.domain === 'analog' ? 'dBu' : port.domain === 'digital' ? 'dBFS' : null,
      signals: own.map((arrival) => signalAtPort(model, arrival)),
      peak: top === null ? null : plainZero(top.peak),
      mean: top === null ? null : plainZero(top.mean),
      status,
      faults: faults.byPort[port.index] ?? [],
      warnings: warningsOf(
        hasReducedHeadroom(model, port, status, top),
        faults.loadedSource[port.index] === true,
      ),
      phantom: phantom[port.index] === true,
      loadOhm: networks.driveOfSource.get(port.index)?.loadOhm ?? null,
    };
  });

  const state: InstallationState = { ports, faults: faults.reports };
  checkFinite(state);
  return state;
}
