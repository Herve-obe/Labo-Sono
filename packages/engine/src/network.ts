// Réseaux : ensembles de ports reliés par des câbles et par des chemins internes passifs
// (contrat du lot L1, partie 1.2).
//
// En analogique, chaque sortie active ou générateur est une source de tension en série avec
// l'impédance de son port ; chaque entrée active est une charge. Un transformateur idéal n:1 divise
// la tension par n ; vue de l'autre côté, une impédance est multipliée ou divisée par n².
// En numérique, la liaison transporte le niveau sans le modifier : pas de calcul d'impédance.
import type { SignalKind } from './domain';
import type { Model, ModelPort } from './model';
import { impedanceOf } from './model';

// Lien entre deux ports d'un même réseau, dans un sens.
interface Edge {
  to: number;
  // Le lien inverse la polarité (câble croisé, étage d'inversion d'un chemin passif).
  inverts: boolean;
  // Tension du port de départ divisée par celle du port d'arrivée (1 pour un câble ou un fil).
  voltageRatio: number;
  // Chemin passif non transparent, suivi de son entrée vers sa sortie : le signal prend la nature
  // du port de sortie.
  natureAfter: SignalKind | null;
}

export interface Network {
  domain: 'analog' | 'digital';
  // Rangs des ports, croissants.
  ports: readonly number[];
  // Sorties actives et générateurs.
  sources: readonly number[];
  // Entrées qui déclarent une impédance : entrées actives, et ports d'entrée d'un chemin passif
  // (contrat du lot L2, partie 8, points 1 et 25).
  loads: readonly number[];
}

// Ce que voit une source sur son réseau.
export interface SourceDrive {
  // Impédance totale vue par le port (charges et impédances des autres sources, ramenées à travers
  // les transformateurs) ; null si la source ne débite dans rien.
  loadOhm: number | null;
  // Tension présente au port de la source, divisée par sa tension à vide (pont diviseur).
  factor: number;
}

export interface Networks {
  list: readonly Network[];
  // Réseau de chaque port ; null pour un port sans niveau audio.
  networkOfPort: readonly (Network | null)[];
  adjacency: readonly (readonly Edge[])[];
  // Tension d'un port de référence du réseau divisée par celle de ce port : 1 partout, sauf de
  // l'autre côté d'un transformateur.
  scale: readonly number[];
  driveOfSource: ReadonlyMap<number, SourceDrive>;
}

function addEdge(adjacency: Edge[][], from: number, edge: Edge): void {
  adjacency[from]?.push(edge);
}

function buildAdjacency(model: Model): Edge[][] {
  const adjacency: Edge[][] = model.ports.map(() => []);
  const sameAudioDomain = (a: ModelPort | undefined, b: ModelPort | undefined): boolean =>
    a !== undefined && b !== undefined && a.domain === b.domain && a.domain !== 'none';

  for (const cable of model.cables) {
    const [a, b] = cable.ends;
    // HYPOTHÈSE DU SIMULATEUR : un câble entre un port analogique et un port numérique, ou vers un
    // port sans niveau audio, ne transporte aucun signal ; les deux ports restent sur des réseaux
    // séparés.
    if (a === b || !sameAudioDomain(model.ports[a], model.ports[b])) {
      continue;
    }
    const inverts = cable.def.invertsPolarity === true;
    // Câbles sans perte (PRD, section 4) : la tension est la même aux deux bouts.
    // HYPOTHÈSE DU SIMULATEUR : une liaison entre un port symétrique et un port asymétrique ne
    // change pas le niveau.
    addEdge(adjacency, a, { to: b, inverts, voltageRatio: 1, natureAfter: null });
    addEdge(adjacency, b, { to: a, inverts, voltageRatio: 1, natureAfter: null });
  }

  for (const path of model.paths) {
    const from = model.ports[path.from];
    const to = model.ports[path.to];
    // HYPOTHÈSE DU SIMULATEUR : sur un chemin passif, une coupure (« mute ») active ouvre le
    // chemin comme un interrupteur. Il ne relie plus ses deux ports : rien ne passe, et les ports
    // en aval sont à l'état « cut » (propagation.ts).
    if (path.coupling !== 'passive' || path.muted || path.from === path.to) {
      continue;
    }
    if (from === undefined || to === undefined || !sameAudioDomain(from, to)) {
      continue;
    }
    // Pas de calcul de tension en numérique : le rapport ne compte qu'en analogique.
    const ratio = from.domain === 'analog' ? path.voltageRatio : 1;
    addEdge(adjacency, path.from, {
      to: path.to,
      inverts: path.inverts,
      voltageRatio: ratio,
      natureAfter: path.transparent ? null : to.def.signal,
    });
    // Pris à l'envers, le chemin ne fait pas sortir le signal par une sortie de l'appareil : sa
    // nature reste celle de la sortie non transparente la plus proche en amont.
    addEdge(adjacency, path.to, {
      to: path.from,
      inverts: path.inverts,
      voltageRatio: 1 / ratio,
      natureAfter: null,
    });
  }

  // Ordre canonique des liens : le résultat ne dépend pas de l'ordre des câbles de l'installation.
  for (const edges of adjacency) {
    edges.sort(
      (a, b) =>
        a.to - b.to ||
        Number(a.inverts) - Number(b.inverts) ||
        a.voltageRatio - b.voltageRatio ||
        Number(a.natureAfter !== null) - Number(b.natureAfter !== null),
    );
  }
  return adjacency;
}

function driveOf(
  model: Model,
  network: Network,
  scale: readonly number[],
  source: number,
): SourceDrive {
  const sourceScale = scale[source] ?? 1;
  // Admittance de tout ce dans quoi la source débite, ramenée à son propre port : une impédance Z
  // située sur un port d'échelle k se voit comme Z × (k / k_source)².
  let admittance = 0;
  const others = [...network.loads, ...network.sources.filter((port) => port !== source)];
  for (const other of others) {
    const port = model.ports[other];
    const impedance = port === undefined ? null : impedanceOf(port);
    if (port === undefined || (impedance === null && !port.isSource)) {
      continue;
    }
    // HYPOTHÈSE DU SIMULATEUR : une source dont le port ne déclare pas d'impédance est une source
    // de tension parfaite (0 Ω) ; une entrée dont le port n'en déclare pas ne charge pas le réseau.
    const seen = (impedance ?? 0) * ((scale[other] ?? 1) / sourceScale) ** 2;
    admittance += 1 / seen;
  }
  if (admittance === 0) {
    // Rien ne charge la source : le port porte son niveau à vide.
    return { loadOhm: null, factor: 1 };
  }
  const loadOhm = 1 / admittance;
  const sourcePort = model.ports[source];
  const sourceOhm = (sourcePort === undefined ? null : impedanceOf(sourcePort)) ?? 0;
  // HYPOTHÈSE DU SIMULATEUR (la même) : une source sans impédance déclarée est parfaite (0 Ω).
  // Elle impose sa tension, quelle que soit la charge.
  const factor = sourceOhm === 0 ? 1 : loadOhm / (sourceOhm + loadOhm);
  return { loadOhm, factor };
}

export function buildNetworks(model: Model): Networks {
  const adjacency = buildAdjacency(model);
  const count = model.ports.length;
  const networkOfPort: (Network | null)[] = new Array<Network | null>(count).fill(null);
  const scale: number[] = new Array<number>(count).fill(1);
  const visited: boolean[] = new Array<boolean>(count).fill(false);
  const list: Network[] = [];
  const driveOfSource = new Map<number, SourceDrive>();

  for (const start of model.ports) {
    if (start.domain === 'none' || visited[start.index] === true) {
      continue;
    }
    // Parcours en largeur depuis le port de plus petit rang. L'échelle d'un port est fixée à sa
    // première visite.
    // HYPOTHÈSE DU SIMULATEUR : dans une boucle de transformateurs dont les rapports ne se
    // referment pas, le premier chemin trouvé l'emporte. Le calcul se termine toujours et son
    // résultat est stable et fini, mais sans valeur physique : deux ports reliés par un fil peuvent
    // y afficher des niveaux différents.
    const members: number[] = [];
    const queue: number[] = [start.index];
    visited[start.index] = true;
    for (let head = 0; head < queue.length; head += 1) {
      const current = queue[head];
      if (current === undefined) {
        continue;
      }
      members.push(current);
      for (const edge of adjacency[current] ?? []) {
        if (visited[edge.to] !== true) {
          visited[edge.to] = true;
          scale[edge.to] = (scale[current] ?? 1) * edge.voltageRatio;
          queue.push(edge.to);
        }
      }
    }
    members.sort((a, b) => a - b);
    const analog = start.domain === 'analog';
    const network: Network = {
      domain: analog ? 'analog' : 'digital',
      ports: members,
      sources: members.filter((index) => model.ports[index]?.isSource === true),
      // HYPOTHÈSE DU SIMULATEUR : une entrée sans impédance déclarée ne charge pas le réseau ; elle
      // n'est pas comptée parmi les charges.
      loads: analog
        ? members.filter((index) => {
            const port = model.ports[index];
            return (
              port !== undefined &&
              (port.isActiveInput || port.isPassiveInput) &&
              impedanceOf(port) !== null
            );
          })
        : [],
    };
    list.push(network);
    for (const index of members) {
      networkOfPort[index] = network;
    }
    for (const source of network.sources) {
      driveOfSource.set(
        source,
        analog ? driveOf(model, network, scale, source) : { loadOhm: null, factor: 1 },
      );
    }
  }

  return { list, networkOfPort, adjacency, scale, driveOfSource };
}

// Trajet d'un signal dans un réseau, depuis un port de départ.
export interface Routes {
  // Ports atteints, dans l'ordre du parcours ; le port de départ est le premier.
  reached: readonly number[];
  parent: ReadonlyMap<number, number>;
  // Nombre impair d'inversions de polarité entre le départ et ce port.
  inverted: ReadonlyMap<number, boolean>;
  // Nature du signal à son arrivée sur ce port (analogique seulement).
  nature: ReadonlyMap<number, SignalKind>;
}

// Parcours en largeur du réseau depuis « start », sans repasser par les ports de « blocked ».
// HYPOTHÈSE DU SIMULATEUR : un signal ne passe pas deux fois par le même port de son trajet
// (contrat, partie 7, point 10). Les liens sont suivis dans leur ordre canonique : le trajet est le
// plus court, et il est toujours le même.
export function traceRoutes(
  model: Model,
  networks: Networks,
  start: number,
  blocked: ReadonlySet<number>,
): Routes {
  const reached: number[] = [start];
  const parent = new Map<number, number>();
  const inverted = new Map<number, boolean>([[start, false]]);
  const nature = new Map<number, SignalKind>();
  const startPort = model.ports[start];
  if (startPort !== undefined) {
    nature.set(start, startPort.def.signal);
  }
  for (let head = 0; head < reached.length; head += 1) {
    const current = reached[head];
    if (current === undefined) {
      continue;
    }
    for (const edge of networks.adjacency[current] ?? []) {
      if (inverted.has(edge.to) || blocked.has(edge.to)) {
        continue;
      }
      parent.set(edge.to, current);
      inverted.set(edge.to, (inverted.get(current) ?? false) !== edge.inverts);
      const before = nature.get(current);
      const after = edge.natureAfter ?? before;
      if (after !== undefined) {
        nature.set(edge.to, after);
      }
      reached.push(edge.to);
    }
  }
  return { reached, parent, inverted, nature };
}

// Ports traversés du départ (exclu) jusqu'à « port » (inclus).
export function stepsTo(routes: Routes, port: number): number[] {
  const steps: number[] = [];
  let current: number | undefined = port;
  while (current !== undefined && routes.parent.has(current)) {
    steps.push(current);
    current = routes.parent.get(current);
  }
  return steps.reverse();
}
