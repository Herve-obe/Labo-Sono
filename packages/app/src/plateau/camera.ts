// Cadrage du plan : zoom, déplacement, conversion entre l'écran et le plan.
//
// Le cadrage n'est pas une action : il ne passe pas par le moteur, n'entre pas dans l'historique
// et n'est pas sauvegardé (contrat du lot L2, partie 4.3).
import { catalog } from '@labo-sono/content';
import type { PlanDef, Point } from '@labo-sono/engine';
import { planOf } from './catalogIndex';
import { setCamera, usePlateauStore } from './store';
import type { Camera, FrameSize } from './store';

// HYPOTHÈSES DE L'INTERFACE : marge autour du plan cadré, pas d'un bouton de zoom, bornes du
// zoom. Ce sont des réglages de confort, sans lien avec le PRD.
const FIT_MARGIN_PX = 18;
export const ZOOM_STEP = 1.25;
const MIN_PX_PER_M = 6;
const MAX_PX_PER_M = 400;

// Élément qui porte le cadre de vue (enregistré par le composant du plan).
let frameElement: Element | null = null;

export function registerFrame(element: Element | null): void {
  frameElement = element;
}

// Cadrage qui montre le plan entier, centré.
export function fitCamera(plan: PlanDef, frame: FrameSize): Camera {
  const pxPerM = Math.max(
    1,
    Math.min(
      (frame.width - 2 * FIT_MARGIN_PX) / plan.widthM,
      (frame.height - 2 * FIT_MARGIN_PX) / plan.depthM,
    ),
  );
  return {
    pxPerM,
    x: (frame.width - plan.widthM * pxPerM) / 2,
    y: (frame.height - plan.depthM * pxPerM) / 2,
  };
}

export function currentPlan(): PlanDef | undefined {
  const { document } = usePlateauStore.getState();
  return document === null ? undefined : planOf(document.plan);
}

// Cadrage affiché : celui que l'utilisateur a réglé, sinon le plan entier.
export function resolveCamera(
  camera: Camera | null,
  plan: PlanDef | undefined,
  frame: FrameSize | null,
): Camera | null {
  if (camera !== null) {
    return camera;
  }
  return plan === undefined || frame === null ? null : fitCamera(plan, frame);
}

export function currentCamera(): Camera | null {
  const { camera, frame } = usePlateauStore.getState();
  return resolveCamera(camera, currentPlan(), frame);
}

// Zoom d'un facteur autour d'un point du cadre (son centre par défaut) : ce point reste en place.
export function zoomBy(factor: number, anchor?: { x: number; y: number }): void {
  const camera = currentCamera();
  const { frame } = usePlateauStore.getState();
  if (camera === null || frame === null) {
    return;
  }
  const pxPerM = Math.min(MAX_PX_PER_M, Math.max(MIN_PX_PER_M, camera.pxPerM * factor));
  const ratio = pxPerM / camera.pxPerM;
  const center = anchor ?? { x: frame.width / 2, y: frame.height / 2 };
  setCamera({
    pxPerM,
    x: center.x - (center.x - camera.x) * ratio,
    y: center.y - (center.y - camera.y) * ratio,
  });
}

// « Cadrer » : retour au plan entier.
export function fitView(): void {
  setCamera(null);
}

// Point du plan, en mètres, sous un point de la fenêtre. Nul si le plan n'est pas affiché ou si
// le point est hors du cadre de vue.
export function clientToPlan(clientX: number, clientY: number): Point | null {
  const camera = currentCamera();
  if (camera === null || frameElement === null) {
    return null;
  }
  const box = frameElement.getBoundingClientRect();
  if (clientX < box.left || clientX > box.right || clientY < box.top || clientY > box.bottom) {
    return null;
  }
  return {
    xM: (clientX - box.left - camera.x) / camera.pxPerM,
    yM: (clientY - box.top - camera.y) / camera.pxPerM,
  };
}

// Position d'un point de la fenêtre dans le cadre de vue, en pixels.
export function clientToFrame(clientX: number, clientY: number): { x: number; y: number } | null {
  if (frameElement === null) {
    return null;
  }
  const box = frameElement.getBoundingClientRect();
  return { x: clientX - box.left, y: clientY - box.top };
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

// Écarts de la pose en cascade, en pas de 1 m : une diagonale de six places, puis d'autres
// diagonales décalées.
// HYPOTHÈSE DE L'INTERFACE : le pas de 1 m laisse voir les ports de l'objet précédent.
const CASCADE_STEP_M = 1;
const CASCADE_LENGTH = 6;
const CASCADE_SHIFTS: readonly (readonly [number, number])[] = [
  [0, 0],
  [-CASCADE_LENGTH, 0],
  [0, -CASCADE_LENGTH],
  [-CASCADE_LENGTH, -CASCADE_LENGTH],
  [-3, 3],
  [3, -3],
];

// Point où poser un objet par un clic dans la palette : le centre de la vue, ramené à la grille
// et dans le plan ; si la place est prise, la suivante de la cascade (contrat, partie 4.3).
export function cascadePoint(): Point | null {
  const { document, frame } = usePlateauStore.getState();
  const camera = currentCamera();
  const plan = currentPlan();
  if (document === null || frame === null || camera === null || plan === undefined) {
    return null;
  }
  const grid = catalog.settings.gridM;
  const snap = (value: number): number => Math.round(value / grid) * grid;
  const center = {
    xM: clamp(snap((frame.width / 2 - camera.x) / camera.pxPerM), 0, plan.widthM),
    yM: clamp(snap((frame.height / 2 - camera.y) / camera.pxPerM), 0, plan.depthM),
  };
  const taken = new Set<string>();
  const mark = (point: Point): void => {
    taken.add(`${snap(point.xM)}/${snap(point.yM)}`);
  };
  Object.values(document.layout.devices).forEach((parts) => {
    Object.values(parts).forEach(mark);
  });
  Object.values(document.layout.sources).forEach(mark);

  for (const [shiftX, shiftY] of CASCADE_SHIFTS) {
    for (let rank = 0; rank < CASCADE_LENGTH; rank += 1) {
      const point = {
        xM: center.xM + (shiftX + rank) * CASCADE_STEP_M,
        yM: center.yM + (shiftY + rank) * CASCADE_STEP_M,
      };
      const inside =
        point.xM >= 0 && point.xM <= plan.widthM && point.yM >= 0 && point.yM <= plan.depthM;
      if (inside && !taken.has(`${snap(point.xM)}/${snap(point.yM)}`)) {
        return point;
      }
    }
  }
  return center;
}
