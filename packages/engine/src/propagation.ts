// Propagation des signaux, de réseau en réseau (contrat du lot L1, parties 1.2, 1.3 et 2.2).
//
// Un signal part d'un générateur ou de la sortie d'un chemin actif (une « émission »), se retrouve
// sur tous les ports du réseau de cette sortie, puis traverse les chemins actifs qui partent de ces
// ports : chaque traversée donne une nouvelle émission, traitée au tour suivant.
//
// Le calcul se termine toujours : un signal ne passe pas deux fois par le même port, donc son
// trajet s'allonge à chaque tour et ne peut pas dépasser le nombre de ports de l'installation.
import type { EngineSettings } from './domain';
import { dbfsToDbu, dbuToDbfs } from './conversions';
import { EngineError } from './errors';
import type { GeneratedSignal } from './generators';
import type { Domain, Model, ModelPath, ModelPort } from './model';
import { clipLimitOf } from './model';
import type { Networks } from './network';
import { stepsTo, traceRoutes } from './network';

// Niveaux d'un signal, dans l'unité du port où il se trouve.
interface Levels {
  peak: number;
  mean: number;
  // Le signal a été écrêté, ici ou en amont.
  clipped: boolean;
  // La crête atteint la limite du port où se trouve le signal.
  hitLimit: boolean;
}

// Signal présent sur un port.
export interface Arrival extends Levels {
  origin: string;
  // Rangs des ports traversés, du port du générateur jusqu'à ce port.
  path: readonly number[];
  inverted: boolean;
  // Le signal a traversé au moins un chemin actif (D-041, réponse 4).
  amplified: boolean;
}

// Signal qui part d'une source. « cut » : un étage de coupure l'a coupé en amont ; il n'a plus de
// niveau, mais les ports qu'il aurait atteints savent qu'un signal existait.
interface Emission extends Arrival {
  port: number;
  cut: boolean;
}

export interface PortSignals {
  // Un signal par origine : le plus fort quand plusieurs trajets mènent au même port.
  live: Map<string, Arrival>;
  // Origines des signaux coupés en amont.
  cut: Set<string>;
}

// Borne crête et niveau moyen à la même limite (contrat, partie 7, point 9).
function limitLevels(levels: Levels, limit: number | null): Levels {
  if (limit === null) {
    return { ...levels, hitLimit: false };
  }
  return {
    peak: Math.min(levels.peak, limit),
    mean: Math.min(levels.mean, limit),
    clipped: levels.clipped || levels.peak > limit,
    hitLimit: levels.peak >= limit,
  };
}

// Fait correspondre des niveaux d'un domaine à l'autre par l'alignement : le niveau numérique
// s'obtient en retranchant l'alignement du niveau analogique, et inversement.
function convertLevels(levels: Levels, from: Domain, to: Domain, settings: EngineSettings): Levels {
  if (from === to) {
    return levels;
  }
  if (to === 'digital') {
    return {
      ...levels,
      peak: dbuToDbfs(levels.peak, settings.alignmentDbuAt0Dbfs),
      mean: dbuToDbfs(levels.mean, settings.alignmentDbuAt0Dbfs),
    };
  }
  return {
    ...levels,
    peak: dbfsToDbu(levels.peak, settings.alignmentDbuAt0Dbfs),
    mean: dbfsToDbu(levels.mean, settings.alignmentDbuAt0Dbfs),
  };
}

interface StageResult {
  levels: Levels;
  inverted: boolean;
  cut: boolean;
}

// Fait traverser un chemin actif à un signal : niveau à vide de la sortie du chemin.
function throughActivePath(
  signal: Arrival,
  path: ModelPath,
  from: ModelPort,
  to: ModelPort,
  settings: EngineSettings,
): StageResult {
  let levels: Levels = {
    peak: signal.peak,
    mean: signal.mean,
    clipped: signal.clipped,
    hitLimit: false,
  };
  let domain: Domain = from.domain;
  let inverted = signal.inverted;
  let cut = false;
  for (const stage of path.stages) {
    switch (stage.kind) {
      case 'gain':
        levels = { ...levels, peak: levels.peak + stage.db, mean: levels.mean + stage.db };
        break;
      case 'ratio':
        // Un transformateur n'a sa place que sur un chemin passif. La lecture de l'installation
        // refuse déjà cette description (model.ts ; contrat, partie 8, point 30) : ce garde-fou
        // interdit de la réinterpréter en silence si cette lecture venait à changer.
        throw new EngineError(
          "Un transformateur est décrit sur un chemin actif : il n'a sa place que sur un chemin passif.",
        );
      case 'invert':
        inverted = !inverted;
        break;
      case 'mute':
        cut = true;
        break;
      // HYPOTHÈSE DU SIMULATEUR : un étage « adc » sur un signal déjà numérique, ou « dac » sur un
      // signal déjà analogique, est sans effet. Le schéma du contenu refuse cette description
      // (contrat, partie 8, point 35).
      case 'adc':
        if (domain === 'analog') {
          // Au-delà de 0 dBFS, le convertisseur sature : le niveau est borné à la pleine échelle.
          levels = limitLevels(convertLevels(levels, 'analog', 'digital', settings), 0);
          domain = 'digital';
        }
        break;
      case 'dac':
        if (domain === 'digital') {
          levels = convertLevels(levels, 'digital', 'analog', settings);
          domain = 'analog';
        }
        break;
    }
  }
  // HYPOTHÈSE DU SIMULATEUR : un chemin actif qui relie un port analogique à un port numérique
  // sans étage de conversion (« adc » ou « dac ») convertit quand même, à sa sortie, par
  // l'alignement. Le schéma du contenu refuse cette description (contrat, partie 8, point 31).
  if (domain !== to.domain && to.domain !== 'none') {
    levels = convertLevels(levels, domain, to.domain, settings);
  }
  // Le niveau maximal d'une sortie borne son niveau à vide (contrat, partie 7, point 9). La sortie
  // n'est en saturation que si la crête atteint sa propre limite.
  return { levels: limitLevels(levels, clipLimitOf(to, settings)), inverted, cut };
}

// Traversée possible depuis un port : le chemin interne, et le port où le signal ressort.
interface Crossing {
  path: ModelPath;
  target: number;
}

// Un signal coupé n'a plus de niveau : ces valeurs ne sont jamais lues.
const CUT_LEVELS: Levels = { peak: 0, mean: 0, clipped: false, hitLimit: false };

// De deux signaux de même origine, garde le plus fort : crête, puis niveau moyen ; à égalité, le
// premier venu. Un signal vivant l'emporte sur un signal coupé.
function isStronger(candidate: Emission | Arrival, current: Emission | Arrival): boolean {
  const candidateCut = 'cut' in candidate && candidate.cut;
  const currentCut = 'cut' in current && current.cut;
  if (candidateCut !== currentCut) {
    return currentCut;
  }
  if (candidateCut) {
    return false;
  }
  return (
    candidate.peak > current.peak ||
    (candidate.peak === current.peak && candidate.mean > current.mean)
  );
}

function emissionKey(port: number, origin: string): string {
  return `${port} ${origin}`;
}

function keepStrongest(emissions: Map<string, Emission>, candidate: Emission): void {
  const key = emissionKey(candidate.port, candidate.origin);
  const current = emissions.get(key);
  if (current === undefined || isStronger(candidate, current)) {
    emissions.set(key, candidate);
  }
}

function sortedEmissions(emissions: Map<string, Emission>): Emission[] {
  return [...emissions.values()].sort(
    (a, b) => a.port - b.port || (a.origin < b.origin ? -1 : a.origin > b.origin ? 1 : 0),
  );
}

// Calcule les signaux présents sur chaque port.
//
// HYPOTHÈSE DU SIMULATEUR : avant le lot L3, les signaux ne sont pas additionnés. Deux signaux de
// même origine arrivés au même port par deux trajets n'en font qu'un, le plus fort.
export function propagate(
  model: Model,
  networks: Networks,
  phantom: readonly boolean[],
  generated: readonly GeneratedSignal[],
): PortSignals[] {
  const { settings } = model;
  const signals: PortSignals[] = model.ports.map(() => ({ live: new Map(), cut: new Set() }));

  // Ce qu'un signal arrivé sur un port traverse : les chemins actifs qui en partent, et les chemins
  // passifs coupés.
  // HYPOTHÈSE DU SIMULATEUR : sur un chemin passif, une coupure (« mute ») active ouvre le chemin
  // comme un interrupteur. Rien ne passe, dans un sens comme dans l'autre, mais l'autre côté sait
  // qu'un signal existait : ses ports sont à l'état « cut ».
  const crossingsFrom: Crossing[][] = model.ports.map(() => []);
  for (const path of model.paths) {
    if (path.coupling === 'active') {
      crossingsFrom[path.from]?.push({ path, target: path.to });
    } else if (path.muted) {
      crossingsFrom[path.from]?.push({ path, target: path.to });
      crossingsFrom[path.to]?.push({ path, target: path.from });
    }
  }

  // Une sortie qui exige le 48 V ne produit rien tant qu'elle ne le reçoit pas.
  const isPowered = (port: ModelPort): boolean =>
    port.def.phantom !== 'required' || phantom[port.index] === true;

  // Tour 0 : les générateurs.
  let current = new Map<string, Emission>();
  for (const signal of generated) {
    const port = model.ports[signal.port];
    if (port === undefined || port.domain === 'none' || !isPowered(port)) {
      continue;
    }
    // HYPOTHÈSE DU SIMULATEUR : un générateur posé sur un port numérique est converti par
    // l'alignement. Son niveau à vide, calculé en dBu, est exprimé dans l'unité du port.
    const inPortUnit = convertLevels(
      { peak: signal.peakDbu, mean: signal.meanDbu, clipped: signal.clipped, hitLimit: false },
      'analog',
      port.domain,
      settings,
    );
    const levels = limitLevels(inPortUnit, clipLimitOf(port, settings));
    keepStrongest(current, {
      ...levels,
      hitLimit: levels.hitLimit || signal.hitLimit,
      port: signal.port,
      origin: signal.origin,
      path: [signal.port],
      inverted: false,
      // Un générateur n'est pas un étage de gain : son signal n'a encore traversé aucun chemin actif.
      amplified: false,
      cut: false,
    });
  }

  while (current.size > 0) {
    const next = new Map<string, Emission>();
    for (const emission of sortedEmissions(current)) {
      const source = model.ports[emission.port];
      const drive = networks.driveOfSource.get(emission.port);
      // Niveau présent au port de la source, une fois chargée. Un facteur nul (source court-
      // circuitée par une impédance nulle) ne laisse aucun signal.
      const factor = emission.cut ? 1 : (drive?.factor ?? 1);
      if (source === undefined || source.domain === 'none' || factor <= 0) {
        continue;
      }
      const lossDb = 20 * Math.log10(factor);
      const sourceScale = networks.scale[emission.port] ?? 1;

      // HYPOTHÈSE DU SIMULATEUR : un signal ne repasse pas deux fois par le même port de son
      // trajet (contrat, partie 7, point 10). Une boucle ne tourne donc pas sans fin, et le
      // rebouclage d'un signal sur lui-même n'est pas calculé.
      const blocked = new Set(emission.path);
      blocked.delete(emission.port);
      const routes = traceRoutes(model, networks, emission.port, blocked);

      for (const reached of routes.reached) {
        const port = model.ports[reached];
        const state = signals[reached];
        if (port === undefined || state === undefined) {
          continue;
        }
        const isOwnPort = reached === emission.port;
        const path = isOwnPort ? emission.path : [...emission.path, ...stepsTo(routes, reached)];
        const inverted = emission.inverted !== (routes.inverted.get(reached) ?? false);

        let arrival: Arrival | null = null;
        if (emission.cut) {
          state.cut.add(emission.origin);
        } else {
          // De l'autre côté d'un transformateur n:1, la tension est divisée par n.
          const scaleDb = 20 * Math.log10(sourceScale / (networks.scale[reached] ?? 1));
          const onNetwork: Levels = {
            peak: emission.peak + lossDb + scaleDb,
            mean: emission.mean + lossDb + scaleDb,
            clipped: emission.clipped,
            hitLimit: false,
          };
          // Le niveau maximal d'une entrée borne le niveau présent à ce port, et à lui seul. Le
          // port de la source garde la marque de l'écrêtage de son niveau à vide.
          let levels: Levels;
          if (isOwnPort) {
            levels = { ...onNetwork, hitLimit: emission.hitLimit };
          } else if (port.isSource) {
            levels = onNetwork;
          } else {
            levels = limitLevels(onNetwork, clipLimitOf(port, settings));
          }
          arrival = {
            ...levels,
            origin: emission.origin,
            path,
            inverted,
            // Un réseau (câbles et chemins passifs) n'amplifie pas : le drapeau est celui de la source.
            amplified: emission.amplified,
          };
          const known = state.live.get(emission.origin);
          if (known === undefined || isStronger(arrival, known)) {
            state.live.set(emission.origin, arrival);
          }
        }

        // Traversée des chemins qui partent de ce port. Une source ne se réinjecte pas par son
        // propre port.
        if (isOwnPort) {
          continue;
        }
        for (const crossing of crossingsFrom[reached] ?? []) {
          const target = model.ports[crossing.target];
          // HYPOTHÈSE DU SIMULATEUR (la même) : le signal ne ressort pas par un port de son trajet.
          if (
            target === undefined ||
            target.domain === 'none' ||
            path.includes(crossing.target) ||
            !isPowered(target)
          ) {
            continue;
          }
          const base = {
            port: crossing.target,
            origin: emission.origin,
            path: [...path, crossing.target],
          };
          if (arrival === null || crossing.path.coupling === 'passive') {
            keepStrongest(next, {
              ...base,
              ...CUT_LEVELS,
              inverted,
              amplified: emission.amplified,
              cut: true,
            });
            continue;
          }
          const result = throughActivePath(arrival, crossing.path, port, target, settings);
          keepStrongest(next, {
            ...base,
            ...result.levels,
            inverted: result.inverted,
            // Tout chemin actif compte, quel que soit son gain : étage à gain unité, convertisseur.
            amplified: true,
            cut: result.cut,
          });
        }
      }
    }
    current = next;
  }
  return signals;
}
