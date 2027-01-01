// Géométrie du dessin du plan : taille des symboles, place des ports, tracé des câbles.
//
// Le plan est dessiné en « unités de dessin » : 40 unités par mètre. Le groupe SVG du plan est
// mis à l'échelle d'un seul coup (pixels par mètre divisés par 40), si bien que les symboles
// suivent le zoom comme des objets posés sur le plan.
//
// HYPOTHÈSE DE L'INTERFACE : toutes les dimensions de ce fichier (taille d'un symbole, écart entre
// deux ports, courbure d'un câble) sont des choix de dessin. Aucune ne vient du PRD, et aucune ne
// sert à un calcul du moteur.
import type { EquipmentDef, EquipmentPart, Point, PortDef } from '@labo-sono/engine';
import { portsOfPart } from './catalogIndex';

// Unités de dessin par mètre.
export const UNIT = 40;

// Corps d'un appareil.
// Avec ses ports, un symbole fait 72 unités de large (1,8 m) : deux appareils posés à 2 m l'un de
// l'autre gardent leurs ports séparés.
export const BODY_WIDTH = 52;
export const BODY_MIN_HEIGHT = 40;
// Corps d'une partie d'un appareil en plusieurs parties (boîtier de scène et son éclaté) : plus
// étroit, pour que deux parties posées à 1 m l'une de l'autre par le moteur ne se recouvrent pas.
export const PART_BODY_WIDTH = 24;
// Ports : côté de la zone cliquable, écart entre deux ports d'un même bord, débord sur le bord.
export const PORT_HIT = 16;
export const PORT_PITCH = 18;
const PORT_OVERHANG = 2;
// Rayon du symbole d'une source acoustique.
export const SOURCE_RADIUS = 17;

export type PortSide = 'left' | 'right';

export interface PortPlace {
  port: PortDef;
  side: PortSide;
  // Centre du port, par rapport au centre de la partie.
  x: number;
  y: number;
}

export interface PartShape {
  width: number;
  height: number;
  ports: PortPlace[];
}

const shapes = new Map<string, PartShape>();

function column(ports: PortDef[], side: PortSide, width: number): PortPlace[] {
  const x = (side === 'left' ? -1 : 1) * (width / 2 + PORT_OVERHANG);
  return ports.map((port, rank) => ({
    port,
    side,
    x,
    y: (rank - (ports.length - 1) / 2) * PORT_PITCH,
  }));
}

// Forme d'une partie d'appareil : les entrées à gauche, les sorties à droite, dans l'ordre du
// catalogue. Le corps s'allonge quand un bord porte beaucoup de ports.
export function shapeOfPart(def: EquipmentDef, part: EquipmentPart): PartShape {
  const key = `${def.id}/${part.id}`;
  const known = shapes.get(key);
  if (known !== undefined) {
    return known;
  }
  const ports = portsOfPart(def, part);
  const inputs = ports.filter((port) => port.direction === 'in');
  const outputs = ports.filter((port) => port.direction !== 'in');
  const rows = Math.max(inputs.length, outputs.length);
  const width = def.parts === undefined ? BODY_WIDTH : PART_BODY_WIDTH;
  const shape: PartShape = {
    width,
    height: Math.max(BODY_MIN_HEIGHT, rows * PORT_PITCH + 6),
    ports: [...column(inputs, 'left', width), ...column(outputs, 'right', width)],
  };
  shapes.set(key, shape);
  return shape;
}

// Position d'un point du plan, en unités de dessin.
export function toUnits(point: Point): { x: number; y: number } {
  return { x: point.xM * UNIT, y: point.yM * UNIT };
}

export interface Anchor {
  x: number;
  y: number;
  side: PortSide;
}

// Longueur de la tangente au départ d'un port. Si l'autre bout est du côté où regarde le port, la
// courbe part franchement vers lui ; s'il est derrière, elle fait une boucle courte pour revenir.
function controlOffset(from: Anchor, to: { x: number; y: number }): number {
  const ahead = (to.x - from.x) * direction(from.side);
  if (ahead <= 0) {
    return 26;
  }
  return Math.min(120, Math.max(10, ahead * 0.5));
}

// Un câble pend un peu, comme un câble posé au sol sans être tendu : même entre deux ports à la
// même hauteur, son tracé n'est jamais un trait sans épaisseur.
function sagOf(a: { x: number; y: number }, b: { x: number; y: number }): number {
  const distance = Math.hypot(b.x - a.x, b.y - a.y);
  return Math.min(18, Math.max(4, distance * 0.12));
}

function direction(side: PortSide): number {
  return side === 'left' ? -1 : 1;
}

interface Curve {
  p0: { x: number; y: number };
  p1: { x: number; y: number };
  p2: { x: number; y: number };
  p3: { x: number; y: number };
}

function curveOf(a: Anchor, b: Anchor): Curve {
  const sag = sagOf(a, b);
  return {
    p0: { x: a.x, y: a.y },
    p1: { x: a.x + direction(a.side) * controlOffset(a, b), y: a.y + sag },
    p2: { x: b.x + direction(b.side) * controlOffset(b, a), y: b.y + sag },
    p3: { x: b.x, y: b.y },
  };
}

function round(value: number): number {
  return Math.round(value * 100) / 100;
}

// Tracé d'un câble entre deux ports : une courbe qui part dans l'axe de chaque port.
export function cablePath(a: Anchor, b: Anchor): string {
  const { p0, p1, p2, p3 } = curveOf(a, b);
  return `M ${round(p0.x)} ${round(p0.y)} C ${round(p1.x)} ${round(p1.y)}, ${round(p2.x)} ${round(p2.y)}, ${round(p3.x)} ${round(p3.y)}`;
}

// Point du tracé d'un câble, à la fraction « t » de la courbe (0 : départ ; 1 : arrivée).
export function cablePoint(a: Anchor, b: Anchor, t: number): { x: number; y: number } {
  const { p0, p1, p2, p3 } = curveOf(a, b);
  const u = 1 - t;
  const weight = [u * u * u, 3 * u * u * t, 3 * u * t * t, t * t * t] as const;
  return {
    x: weight[0] * p0.x + weight[1] * p1.x + weight[2] * p2.x + weight[3] * p3.x,
    y: weight[0] * p0.y + weight[1] * p1.y + weight[2] * p2.y + weight[3] * p3.y,
  };
}

// Tracé du câble en cours de pose : du premier port jusqu'au pointeur.
export function pendingPath(a: Anchor, to: { x: number; y: number }): string {
  const offset = Math.min(80, controlOffset(a, to));
  const c1 = { x: a.x + direction(a.side) * offset, y: a.y + sagOf(a, to) };
  return `M ${round(a.x)} ${round(a.y)} Q ${round(c1.x)} ${round(c1.y)}, ${round(to.x)} ${round(to.y)}`;
}

// Libellé coupé en lignes d'au plus « max » caractères, deux lignes au plus.
export function wrapLabel(label: string, max = 19): string[] {
  const lines: string[] = [];
  let current = '';
  for (const word of label.split(' ')) {
    const candidate = current === '' ? word : `${current} ${word}`;
    if (candidate.length <= max || current === '') {
      current = candidate;
    } else {
      lines.push(current);
      current = word;
    }
  }
  if (current !== '') {
    lines.push(current);
  }
  if (lines.length <= 2) {
    return lines;
  }
  const second = lines[1] ?? '';
  return [lines[0] ?? '', `${second.slice(0, Math.max(1, max - 1))}…`];
}
