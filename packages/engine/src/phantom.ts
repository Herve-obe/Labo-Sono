// Alimentation fantôme (48 V) : où elle est présente (contrat du lot L1, partie 2.6).
//
// Elle part des ports listés par une alimentation active, suit les câbles symétriques dont les
// deux extrémités sont des XLR 3 points et les chemins passifs transparents, et s'arrête aux
// transformateurs et aux chemins actifs.
import type { Model } from './model';
import { readBooleanParam } from './model';

// Rend, pour chaque port, la présence du 48 V.
export function phantomPresence(model: Model): boolean[] {
  const links: number[][] = model.ports.map(() => []);

  for (const cable of model.cables) {
    const carries =
      cable.def.balanced === true && cable.def.ends.every((end) => end.connector === 'xlr3');
    if (carries) {
      const [a, b] = cable.ends;
      links[a]?.push(b);
      links[b]?.push(a);
    }
  }
  for (const path of model.paths) {
    // Un fil conduit dans les deux sens.
    // HYPOTHÈSE DU SIMULATEUR : sur un chemin passif, une coupure (« mute ») active ouvre le
    // chemin comme un interrupteur ; le 48 V ne le franchit pas non plus.
    const carries =
      path.coupling === 'passive' && path.transparent && !path.hasTransformer && !path.muted;
    if (carries) {
      links[path.from]?.push(path.to);
      links[path.to]?.push(path.from);
    }
  }

  const present: boolean[] = model.ports.map(() => false);
  const queue: number[] = [];
  for (const device of model.devices) {
    for (const supply of device.def.phantomSupplies) {
      if (!readBooleanParam(device, supply.when)) {
        continue;
      }
      for (const portId of supply.ports) {
        const index = device.portIndexById.get(portId);
        if (index !== undefined && present[index] !== true) {
          present[index] = true;
          queue.push(index);
        }
      }
    }
  }
  for (let head = 0; head < queue.length; head += 1) {
    const current = queue[head];
    if (current === undefined) {
      continue;
    }
    for (const next of links[current] ?? []) {
      if (present[next] !== true) {
        present[next] = true;
        queue.push(next);
      }
    }
  }
  return present;
}
