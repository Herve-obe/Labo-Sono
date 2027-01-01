// Plan du plateau, en SVG : zones, appareils et leurs ports, sources, visées, câbles.
//
// Tous les gestes passent par les événements de pointeur (souris, trackpad, et tablette plus
// tard ; PRD, section 9). Un geste ne change jamais l'état affiché de lui-même : il devient une
// action envoyée au moteur, et le dessin suit la réponse. Seuls l'aperçu d'un déplacement en cours
// et le cadrage (zoom, déplacement du plan) restent dans l'interface.
import { catalog } from '@labo-sono/content';
import type {
  AcousticSource,
  CableInstance,
  DeviceInstance,
  EquipmentDef,
  EquipmentPart,
  PlanDef,
  Point,
  PortRef,
  PortStatus,
} from '@labo-sono/engine';
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { KeyboardEvent, PointerEvent } from 'react';
import { registerFrame, resolveCamera, zoomBy } from './camera';
import { cableDefOf, equipmentOf, partOfPort, partsOf, planOf, profileOf } from './catalogIndex';
import { EFFORT_LABELS, formatLength, STATUS_LABELS } from './format';
import {
  BODY_WIDTH,
  cablePath,
  cablePoint,
  pendingPath,
  PORT_HIT,
  shapeOfPart,
  SOURCE_RADIUS,
  toUnits,
  UNIT,
  wrapLabel,
} from './geometry';
import type { Anchor, PartShape } from './geometry';
import { DRAG_THRESHOLD_PX } from './pointer';
import { cableStatus, portKey, statesByPort } from './reading';
import {
  activatePort,
  cancelPending,
  dispatch,
  dispatchLatest,
  requestLink,
  select,
  setCamera,
  setFrame,
  startPending,
  usePlateauStore,
} from './store';
import type { Camera } from './store';
import { FamilyGlyph, FaultMark, PortGlyph, SourceGlyph, WarningMark } from './symbols';

// Aperçu d'un déplacement en cours : l'objet suit le pointeur, le document ne change pas.
type Preview =
  | { kind: 'device'; id: string; part: string; at: Point }
  | { kind: 'source'; id: string; at: Point };

interface GestureBase {
  pointerId: number;
  startX: number;
  startY: number;
  moved: boolean;
}

type Gesture = GestureBase &
  (
    | { kind: 'pan'; camera: Camera; deselects: boolean }
    | { kind: 'device'; id: string; part: string; origin: Point }
    | { kind: 'source'; id: string; origin: Point }
    | { kind: 'port'; ref: PortRef }
    | { kind: 'cable'; id: string }
  );

interface PartNode {
  device: DeviceInstance;
  def: EquipmentDef;
  part: EquipmentPart;
  shape: PartShape;
  x: number;
  y: number;
}

const ARROWS: Record<string, readonly [number, number]> = {
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
  ArrowUp: [0, -1],
  ArrowDown: [0, 1],
};

function isFormField(target: EventTarget | null): boolean {
  return (
    target instanceof HTMLInputElement ||
    target instanceof HTMLSelectElement ||
    target instanceof HTMLTextAreaElement ||
    target instanceof HTMLButtonElement
  );
}

// Objet du plan visé par un événement : l'élément le plus proche qui porte « data-hit ».
function hitOf(target: EventTarget | null): HTMLElement | SVGElement | null {
  if (!(target instanceof Element)) {
    return null;
  }
  const hit = target.closest('[data-hit]');
  return hit instanceof SVGElement || hit instanceof HTMLElement ? hit : null;
}

function portRefOf(hit: HTMLElement | SVGElement): PortRef | null {
  const { device, port } = hit.dataset;
  return device === undefined || port === undefined ? null : { device, port };
}

// Nom accessible d'un port, dans l'ordre du contrat (partie 9.3, point 23) : libellé du port,
// libellé de l'appareil, état du signal, « occupé » ou « libre », puis « défaut » ou
// « avertissement » s'il en porte.
function portName(
  port: string,
  device: string,
  status: PortStatus,
  occupied: boolean,
  faults: number,
  warnings: number,
): string {
  const marks = `${faults > 0 ? ', défaut' : ''}${warnings > 0 ? ', avertissement' : ''}`;
  return `${port}, ${device}, ${STATUS_LABELS[status]}, ${occupied ? 'occupé' : 'libre'}${marks}`;
}

// Identifiant du masque qui retire du dessin des câbles ce qui passe sous un appareil, un port ou
// une source.
const CABLE_MASK_ID = 'plan-cable-mask';
// Le masque couvre tout ce qui peut être dessiné, bien au-delà du plan (en unités de dessin).
const MASK_REACH = 100_000;
// Rayon masqué autour d'un port : celui de son symbole, trait compris.
const PORT_MASK_RADIUS = 7.2;

function Zones({ plan }: { plan: PlanDef }) {
  return (
    <>
      <rect
        className="plan-floor"
        x={0}
        y={0}
        width={plan.widthM * UNIT}
        height={plan.depthM * UNIT}
      />
      <rect
        className="plan-grid"
        x={0}
        y={0}
        width={plan.widthM * UNIT}
        height={plan.depthM * UNIT}
        fill="url(#plan-grid-dots)"
      />
      {plan.zones.map((zone) => (
        <g key={zone.id} className={`zone zone-${zone.kind}`}>
          <rect
            data-testid={`zone-${zone.id}`}
            x={zone.xM * UNIT}
            y={zone.yM * UNIT}
            width={zone.widthM * UNIT}
            height={zone.depthM * UNIT}
          />
          <text x={zone.xM * UNIT + 7} y={zone.yM * UNIT + 15}>
            {zone.label}
          </text>
        </g>
      ))}
    </>
  );
}

export function Plan() {
  const document = usePlateauStore((state) => state.document);
  const engineState = usePlateauStore((state) => state.state);
  const probes = usePlateauStore((state) => state.probes);
  const selection = usePlateauStore((state) => state.selection);
  const pending = usePlateauStore((state) => state.pending);
  const chooser = usePlateauStore((state) => state.chooser);
  const storedCamera = usePlateauStore((state) => state.camera);
  const frame = usePlateauStore((state) => state.frame);

  const frameRef = useRef<HTMLDivElement>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  const gesture = useRef<Gesture | null>(null);
  // Barre d'espace enfoncée : un glisser déplace le plan, même au-dessus d'un objet.
  const spaceHeld = useRef(false);
  const spaceUsed = useRef(false);
  const [preview, setPreview] = useState<Preview | null>(null);
  // Position du pointeur, en unités de dessin : bout libre du câble en cours.
  const [pointer, setPointer] = useState<{ x: number; y: number } | null>(null);
  const [panning, setPanning] = useState(false);

  const plan = document === null ? undefined : planOf(document.plan);
  const camera = resolveCamera(storedCamera, plan, frame);

  // Mesure du cadre de vue, à l'ouverture puis à chaque changement de taille de la fenêtre.
  useLayoutEffect(() => {
    const element = frameRef.current;
    if (element === null) {
      return undefined;
    }
    registerFrame(element);
    const measure = (): void => {
      setFrame({ width: element.clientWidth, height: element.clientHeight });
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => {
      observer.disconnect();
      registerFrame(null);
    };
  }, []);

  // Molette ou pincement du trackpad : zoom autour du pointeur. L'écouteur n'est pas passif, pour
  // retenir le zoom de la page que le navigateur ferait avec Ctrl.
  useEffect(() => {
    const element = svgRef.current;
    if (element === null) {
      return undefined;
    }
    const onWheel = (event: WheelEvent): void => {
      event.preventDefault();
      const box = element.getBoundingClientRect();
      // HYPOTHÈSE DE L'INTERFACE : sensibilité de la molette (un cran de 100 fait environ 16 %) ;
      // un pincement du trackpad, annoncé avec Ctrl, envoie de petits écarts et zoome plus fort.
      const sensitivity = event.ctrlKey ? 0.01 : 0.0015;
      zoomBy(Math.exp(-event.deltaY * sensitivity), {
        x: event.clientX - box.left,
        y: event.clientY - box.top,
      });
    };
    element.addEventListener('wheel', onWheel, { passive: false });
    return () => {
      element.removeEventListener('wheel', onWheel);
    };
  }, []);

  // Barre d'espace : tenue, elle fait du glisser un déplacement du plan.
  useEffect(() => {
    const onKeyDown = (event: globalThis.KeyboardEvent): void => {
      if (event.code !== 'Space' || isFormField(event.target)) {
        return;
      }
      // Pas de défilement de la page.
      event.preventDefault();
      if (!spaceHeld.current) {
        spaceHeld.current = true;
        spaceUsed.current = false;
      }
    };
    const onKeyUp = (event: globalThis.KeyboardEvent): void => {
      if (event.code === 'Space') {
        spaceHeld.current = false;
      }
    };
    const onBlur = (): void => {
      spaceHeld.current = false;
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
    };
  }, []);

  // Le câble en cours n'a plus de bout libre à montrer une fois annulé ou terminé.
  useEffect(() => {
    if (pending === null) {
      setPointer(null);
    }
  }, [pending]);

  // --- Ce qui est dessiné ------------------------------------------------------------------------

  const portStates = useMemo(() => statesByPort(engineState), [engineState]);

  const occupied = useMemo(() => {
    const set = new Set<string>();
    for (const cable of document?.installation.cables ?? []) {
      cable.ends.forEach((end) => set.add(portKey(end)));
    }
    return set;
  }, [document]);

  const positionOfPart = (device: string, part: string): Point | undefined =>
    preview?.kind === 'device' && preview.id === device && preview.part === part
      ? preview.at
      : document?.layout.devices[device]?.[part];

  const positionOfSource = (source: string): Point | undefined =>
    preview?.kind === 'source' && preview.id === source
      ? preview.at
      : document?.layout.sources[source];

  const nodes: PartNode[] = [];
  const anchors = new Map<string, Anchor>();
  for (const device of document?.installation.devices ?? []) {
    const def = equipmentOf(device.def);
    if (def === undefined) {
      continue;
    }
    for (const part of partsOf(def)) {
      const at = positionOfPart(device.id, part.id);
      if (at === undefined) {
        continue;
      }
      const shape = shapeOfPart(def, part);
      const { x, y } = toUnits(at);
      nodes.push({ device, def, part, shape, x, y });
      for (const place of shape.ports) {
        anchors.set(portKey({ device: device.id, port: place.port.id }), {
          x: x + place.x,
          y: y + place.y,
          side: place.side,
        });
      }
    }
  }

  const scale = camera === null ? 1 : camera.pxPerM / UNIT;

  const toDrawing = (clientX: number, clientY: number): { x: number; y: number } | null => {
    const element = frameRef.current;
    if (element === null || camera === null) {
      return null;
    }
    const box = element.getBoundingClientRect();
    return {
      x: (clientX - box.left - camera.x) / scale,
      y: (clientY - box.top - camera.y) / scale,
    };
  };

  // --- Gestes du pointeur ------------------------------------------------------------------------

  const onPointerDown = (event: PointerEvent<SVGSVGElement>): void => {
    if (camera === null || document === null || gesture.current !== null) {
      return;
    }
    // Bouton principal ; le bouton du milieu déplace le plan.
    if (event.button !== 0 && event.button !== 1) {
      return;
    }
    const base: GestureBase = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      moved: false,
    };
    const hit = hitOf(event.target);
    const kind = hit?.dataset.hit;
    if (event.button === 1 || spaceHeld.current) {
      gesture.current = { ...base, kind: 'pan', camera, deselects: false };
      spaceUsed.current = true;
      event.preventDefault();
    } else if (hit === null || kind === undefined) {
      gesture.current = { ...base, kind: 'pan', camera, deselects: true };
    } else if (kind === 'port') {
      const ref = portRefOf(hit);
      if (ref === null) {
        return;
      }
      gesture.current = { ...base, kind: 'port', ref };
    } else if (kind === 'device') {
      const { device, part } = hit.dataset;
      const origin =
        device === undefined || part === undefined
          ? undefined
          : document.layout.devices[device]?.[part];
      if (device === undefined || part === undefined || origin === undefined) {
        return;
      }
      gesture.current = { ...base, kind: 'device', id: device, part, origin };
    } else if (kind === 'source') {
      const { source } = hit.dataset;
      const origin = source === undefined ? undefined : document.layout.sources[source];
      if (source === undefined || origin === undefined) {
        return;
      }
      gesture.current = { ...base, kind: 'source', id: source, origin };
    } else if (kind === 'cable') {
      const { cable } = hit.dataset;
      if (cable === undefined) {
        return;
      }
      gesture.current = { ...base, kind: 'cable', id: cable };
    } else {
      return;
    }
    event.currentTarget.setPointerCapture(event.pointerId);
  };

  const onPointerMove = (event: PointerEvent<SVGSVGElement>): void => {
    const current = gesture.current;
    if (current === null) {
      // Câble commencé par un clic : son bout libre suit le pointeur.
      if (pending !== null) {
        setPointer(toDrawing(event.clientX, event.clientY));
      }
      return;
    }
    if (current.pointerId !== event.pointerId || camera === null) {
      return;
    }
    const dx = event.clientX - current.startX;
    const dy = event.clientY - current.startY;
    if (!current.moved && Math.hypot(dx, dy) < DRAG_THRESHOLD_PX) {
      return;
    }
    current.moved = true;
    switch (current.kind) {
      case 'pan':
        setPanning(true);
        setCamera({ ...current.camera, x: current.camera.x + dx, y: current.camera.y + dy });
        break;
      case 'device':
        setPreview({
          kind: 'device',
          id: current.id,
          part: current.part,
          at: {
            xM: current.origin.xM + dx / camera.pxPerM,
            yM: current.origin.yM + dy / camera.pxPerM,
          },
        });
        break;
      case 'source':
        setPreview({
          kind: 'source',
          id: current.id,
          at: {
            xM: current.origin.xM + dx / camera.pxPerM,
            yM: current.origin.yM + dy / camera.pxPerM,
          },
        });
        break;
      case 'port':
        // Glisser depuis un port : le câble part de ce port.
        if (pending?.device !== current.ref.device || pending.port !== current.ref.port) {
          startPending(current.ref);
        }
        setPointer(toDrawing(event.clientX, event.clientY));
        break;
      case 'cable':
        break;
    }
  };

  const endGesture = (event: PointerEvent<SVGSVGElement>): Gesture | null => {
    const current = gesture.current;
    if (current?.pointerId !== event.pointerId) {
      return null;
    }
    gesture.current = null;
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
    setPanning(false);
    return current;
  };

  const onPointerUp = (event: PointerEvent<SVGSVGElement>): void => {
    const current = endGesture(event);
    if (current === null || camera === null) {
      return;
    }
    const dx = event.clientX - current.startX;
    const dy = event.clientY - current.startY;
    switch (current.kind) {
      case 'pan':
        // Clic dans le vide : désélectionne et annule le câble en cours.
        if (!current.moved && current.deselects) {
          cancelPending();
          select(null);
        }
        break;
      case 'device':
        if (current.moved) {
          // L'action part au lâcher ; l'aperçu reste jusqu'à la réponse du moteur. Un refus remet
          // l'objet à sa place.
          void dispatch({
            type: 'move-device',
            device: current.id,
            part: current.part,
            to: {
              xM: current.origin.xM + dx / camera.pxPerM,
              yM: current.origin.yM + dy / camera.pxPerM,
            },
          }).then(() => {
            setPreview(null);
          });
        } else {
          cancelPending();
          select({ kind: 'device', id: current.id, part: current.part });
        }
        break;
      case 'source':
        if (current.moved) {
          void dispatch({
            type: 'move-source',
            source: current.id,
            to: {
              xM: current.origin.xM + dx / camera.pxPerM,
              yM: current.origin.yM + dy / camera.pxPerM,
            },
          }).then(() => {
            setPreview(null);
          });
        } else {
          cancelPending();
          select({ kind: 'source', id: current.id });
        }
        break;
      case 'port':
        if (current.moved) {
          // Glisser d'un port à l'autre : le port d'arrivée est celui sous le pointeur au lâcher.
          const under = hitOf(window.document.elementFromPoint(event.clientX, event.clientY));
          const other = under?.dataset.hit === 'port' ? portRefOf(under) : null;
          if (other === null) {
            cancelPending();
          } else {
            void requestLink(current.ref, other);
          }
        } else {
          activatePort(current.ref);
          setPointer(toDrawing(event.clientX, event.clientY));
        }
        break;
      case 'cable':
        cancelPending();
        select({ kind: 'cable', id: current.id });
        // Le clic a porté sur la zone sensible du câble, qui ne prend pas le focus : il va au
        // dessin du câble, d'où le clavier reprend.
        svgRef.current
          ?.querySelector<SVGGElement>(
            `g[data-hit="cable"][data-cable="${CSS.escape(current.id)}"]`,
          )
          ?.focus({ preventScroll: true });
        break;
    }
  };

  const onPointerCancel = (event: PointerEvent<SVGSVGElement>): void => {
    const current = endGesture(event);
    if (current !== null) {
      setPreview(null);
      if (current.kind === 'port' && current.moved) {
        cancelPending();
      }
    }
  };

  // --- Clavier -----------------------------------------------------------------------------------

  // Déplace un objet d'un pas de grille. La position de départ est lue dans le dernier document
  // reçu : plusieurs appuis rapprochés s'ajoutent sans se perdre.
  const nudge = (hit: HTMLElement | SVGElement, dx: number, dy: number): void => {
    const step = catalog.settings.gridM;
    const { device, part, source } = hit.dataset;
    void dispatchLatest((latest) => {
      if (hit.dataset.hit === 'device' && device !== undefined && part !== undefined) {
        const at = latest.layout.devices[device]?.[part];
        return at === undefined
          ? null
          : {
              type: 'move-device',
              device,
              part,
              to: { xM: at.xM + dx * step, yM: at.yM + dy * step },
            };
      }
      if (hit.dataset.hit === 'source' && source !== undefined) {
        const at = latest.layout.sources[source];
        return at === undefined
          ? null
          : { type: 'move-source', source, to: { xM: at.xM + dx * step, yM: at.yM + dy * step } };
      }
      return null;
    });
  };

  // Sélectionne l'appareil, la source ou le câble qui a le focus.
  const selectHit = (hit: HTMLElement | SVGElement): void => {
    const { hit: kind, device, part, source, cable } = hit.dataset;
    if (kind === 'device' && device !== undefined && part !== undefined) {
      select({ kind: 'device', id: device, part });
    } else if (kind === 'source' && source !== undefined) {
      select({ kind: 'source', id: source });
    } else if (kind === 'cable' && cable !== undefined) {
      select({ kind: 'cable', id: cable });
    }
  };

  const onKeyDown = (event: KeyboardEvent<SVGSVGElement>): void => {
    if (event.altKey || event.ctrlKey || event.metaKey) {
      return;
    }
    // Entrée ou Espace maintenue : la répétition de la touche est ignorée, un appui fait une
    // action (contrat, partie 9.4, point 34). Les flèches, elles, se répètent.
    if (event.repeat && (event.key === 'Enter' || event.code === 'Space')) {
      event.preventDefault();
      return;
    }
    const hit = hitOf(event.target);
    const kind = hit?.dataset.hit;
    if (hit === null || kind === undefined) {
      return;
    }
    if (kind === 'port') {
      // Entrée : le port est désigné tout de suite. Espace : au relâchement de la touche, comme
      // sur un bouton (voir onKeyUp).
      if (event.key === 'Enter') {
        event.preventDefault();
        const ref = portRefOf(hit);
        if (ref !== null) {
          activatePort(ref);
        }
      }
      return;
    }
    const arrow = ARROWS[event.key];
    if (arrow !== undefined && (kind === 'device' || kind === 'source')) {
      // Pas de défilement de la page.
      event.preventDefault();
      nudge(hit, arrow[0], arrow[1]);
      return;
    }
    if (event.key === 'Enter') {
      event.preventDefault();
      selectHit(hit);
    }
  };

  const onKeyUp = (event: KeyboardEvent<SVGSVGElement>): void => {
    if (event.code !== 'Space' || event.altKey || event.ctrlKey || event.metaKey) {
      return;
    }
    const hit = hitOf(event.target);
    // La barre d'espace qui vient de servir à déplacer le plan ne désigne ni ne sélectionne rien.
    if (hit === null || spaceUsed.current) {
      return;
    }
    if (hit.dataset.hit === 'port') {
      const ref = portRefOf(hit);
      if (ref !== null) {
        activatePort(ref);
      }
    } else {
      // Espace sélectionne, comme Entrée (contrat, partie 9.3, point 24).
      selectHit(hit);
    }
  };

  // --- Dessin ------------------------------------------------------------------------------------

  // Un câble est dessiné en deux fois (contrat, partie 9.3, point 24). L'ordre de tabulation suit
  // l'ordre du document : les câbles y viennent après les appareils et les sources. Leur dessin,
  // qui prend le focus, est donc écrit en dernier, et un masque en retire ce qui passe sous un
  // appareil, un port ou une source. Leur zone sensible au pointeur, elle, reste écrite avant les
  // appareils : un port ou un appareil placé sur un câble reçoit le clic.
  const renderCableHit = (cable: CableInstance) => {
    const a = anchors.get(portKey(cable.ends[0]));
    const b = anchors.get(portKey(cable.ends[1]));
    return a === undefined || b === undefined ? null : (
      <path
        key={cable.id}
        className="cable-hit"
        data-hit="cable"
        data-cable={cable.id}
        d={cablePath(a, b)}
        aria-hidden="true"
      />
    );
  };

  const renderCableMask = () => (
    <mask
      id={CABLE_MASK_ID}
      maskUnits="userSpaceOnUse"
      x={-MASK_REACH}
      y={-MASK_REACH}
      width={2 * MASK_REACH}
      height={2 * MASK_REACH}
    >
      <rect
        x={-MASK_REACH}
        y={-MASK_REACH}
        width={2 * MASK_REACH}
        height={2 * MASK_REACH}
        fill="white"
      />
      {nodes.map((node) => (
        <g
          key={`${node.device.id}/${node.part.id}`}
          transform={`translate(${node.x} ${node.y})`}
          fill="black"
        >
          <rect
            x={-node.shape.width / 2}
            y={-node.shape.height / 2}
            width={node.shape.width}
            height={node.shape.height}
            rx={6}
          />
          {node.shape.ports.map((place) => (
            <circle key={place.port.id} cx={place.x} cy={place.y} r={PORT_MASK_RADIUS} />
          ))}
        </g>
      ))}
      {(document?.installation.acousticSources ?? []).map((source) => {
        const at = positionOfSource(source.id);
        if (at === undefined) {
          return null;
        }
        const { x, y } = toUnits(at);
        return <circle key={source.id} cx={x} cy={y} r={SOURCE_RADIUS} fill="black" />;
      })}
    </mask>
  );

  const renderCable = (cable: CableInstance) => {
    const a = anchors.get(portKey(cable.ends[0]));
    const b = anchors.get(portKey(cable.ends[1]));
    const def = cableDefOf(cable.def);
    if (a === undefined || b === undefined) {
      return null;
    }
    const status = cableStatus(cable, portStates);
    const selected = selection?.kind === 'cable' && selection.id === cable.id;
    const d = cablePath(a, b);
    const label = def?.label ?? 'Câble';
    return (
      <g
        key={cable.id}
        className={`cable cable-${status}`}
        data-testid={`cable-${cable.id}`}
        data-hit="cable"
        data-cable={cable.id}
        data-def={cable.def}
        data-length={String(cable.lengthM)}
        data-status={status}
        data-selected={selected ? 'true' : 'false'}
        role="button"
        tabIndex={0}
        aria-pressed={selected}
        aria-label={`${label}, ${formatLength(cable.lengthM)}, signal : ${STATUS_LABELS[status]}`}
      >
        <path className="cable-halo" d={d} />
        <path className="cable-bed" d={d} />
        <path className="cable-tint" d={d} />
        <path className="cable-line" d={d} />
      </g>
    );
  };

  const renderNode = (node: PartNode) => {
    const { device, def, part, shape } = node;
    const selected = selection?.kind === 'device' && selection.id === device.id;
    const selectedPart = selected && selection.part === part.id;
    // Partie étroite (appareil en plusieurs parties) : libellé et symbole resserrés.
    const narrow = shape.width < BODY_WIDTH;
    const halfW = shape.width / 2;
    const halfH = shape.height / 2;
    return (
      <g
        key={`${device.id}/${part.id}`}
        className="node"
        transform={`translate(${node.x} ${node.y})`}
      >
        <g
          className="device"
          data-testid={`device-${device.id}-${part.id}`}
          data-hit="device"
          data-device={device.id}
          data-part={part.id}
          data-def={def.id}
          data-selected={selected ? 'true' : 'false'}
          role="button"
          tabIndex={0}
          aria-pressed={selected}
          aria-label={def.parts === undefined ? def.label : `${def.label}, ${part.label}`}
        >
          <rect
            className="device-body"
            x={-halfW}
            y={-halfH}
            width={shape.width}
            height={shape.height}
            rx={6}
          />
          {selected ? (
            <rect
              className={
                selectedPart ? 'device-selection' : 'device-selection device-selection-other'
              }
              x={-halfW + 3.5}
              y={-halfH + 3.5}
              width={shape.width - 7}
              height={shape.height - 7}
              rx={3}
            />
          ) : null}
          {narrow ? (
            <g transform="scale(0.7)">
              <FamilyGlyph family={def.family} />
            </g>
          ) : (
            <FamilyGlyph family={def.family} />
          )}
          <rect
            className="focus-ring"
            x={-halfW - 3}
            y={-halfH - 3}
            width={shape.width + 6}
            height={shape.height + 6}
            rx={8}
          />
        </g>
        {shape.ports.map((place) => {
          const ref = { device: device.id, port: place.port.id };
          const key = portKey(ref);
          const state = portStates.get(key);
          const status = state?.status ?? 'absent';
          const faults = state?.faults ?? [];
          const warnings = state?.warnings ?? [];
          const isPending = pending?.device === ref.device && pending.port === ref.port;
          return (
            <g
              key={place.port.id}
              className={isPending ? 'port port-pending' : 'port'}
              transform={`translate(${place.x} ${place.y})`}
              data-testid={`port-${device.id}-${place.port.id}`}
              data-hit="port"
              data-device={device.id}
              data-port={place.port.id}
              data-status={status}
              data-occupied={occupied.has(key) ? 'true' : 'false'}
              data-faults={faults.join(' ')}
              data-warnings={warnings.join(' ')}
              role="button"
              tabIndex={0}
              aria-label={portName(
                place.port.label,
                def.label,
                status,
                occupied.has(key),
                faults.length,
                warnings.length,
              )}
            >
              <rect
                className="port-hit"
                x={-PORT_HIT / 2}
                y={-PORT_HIT / 2}
                width={PORT_HIT}
                height={PORT_HIT}
                rx={3}
              />
              <PortGlyph status={status} />
              {faults.length > 0 ? <FaultMark /> : null}
              {warnings.length > 0 ? <WarningMark /> : null}
            </g>
          );
        })}
      </g>
    );
  };

  const renderSource = (source: AcousticSource) => {
    const at = positionOfSource(source.id);
    if (at === undefined) {
      return null;
    }
    const { x, y } = toUnits(at);
    const profile = profileOf(source.profile);
    const label = profile?.label ?? 'Source';
    const selected = selection?.kind === 'source' && selection.id === source.id;
    return (
      <g key={source.id} className="node" transform={`translate(${x} ${y})`}>
        <g
          className="source"
          data-testid={`source-${source.id}`}
          data-hit="source"
          data-source={source.id}
          data-profile={source.profile}
          data-effort={source.effort}
          data-selected={selected ? 'true' : 'false'}
          role="button"
          tabIndex={0}
          aria-pressed={selected}
          aria-label={`${label}, niveau de jeu : ${EFFORT_LABELS[source.effort].toLowerCase()}`}
        >
          <circle className="source-body" r={SOURCE_RADIUS} />
          {selected ? <circle className="device-selection" r={SOURCE_RADIUS - 3.5} /> : null}
          <SourceGlyph effort={source.effort} />
          <circle className="focus-ring" r={SOURCE_RADIUS + 3} />
        </g>
      </g>
    );
  };

  // Libellés des appareils et des sources. Ils sont écrits après les câbles, pour qu'un câble qui
  // passe dessous ne les coupe pas ; ils ne reçoivent ni le pointeur ni le focus.
  const renderLabel = (key: string, x: number, y: number, lines: string[]) => (
    <text key={key} className="node-label" x={x} y={y} aria-hidden="true">
      {lines.map((line, rank) => (
        <tspan key={rank} x={x} dy={rank === 0 ? 0 : 11.5}>
          {line}
        </tspan>
      ))}
    </text>
  );

  const renderLabels = () => [
    ...nodes.map((node) => {
      // Partie étroite (appareil en plusieurs parties) : libellé resserré.
      const narrow = node.shape.width < BODY_WIDTH;
      const label = node.def.parts === undefined ? node.def.label : node.part.label;
      return renderLabel(
        `${node.device.id}/${node.part.id}`,
        node.x,
        node.y + node.shape.height / 2 + 12,
        wrapLabel(label, narrow ? 9 : 19),
      );
    }),
    ...(document?.installation.acousticSources ?? []).map((source) => {
      const at = positionOfSource(source.id);
      if (at === undefined) {
        return null;
      }
      const { x, y } = toUnits(at);
      return renderLabel(
        `source/${source.id}`,
        x,
        y + SOURCE_RADIUS + 12,
        wrapLabel(profileOf(source.profile)?.label ?? 'Source'),
      );
    }),
  ];

  // Liaison entre les parties d'un même appareil (multipaire du boîtier de scène).
  const renderLinks = () =>
    (document?.installation.devices ?? []).flatMap((device) => {
      const parts = nodes.filter((node) => node.device.id === device.id);
      const first = parts[0];
      if (first === undefined || parts.length < 2) {
        return [];
      }
      return parts
        .slice(1)
        .map((node) => (
          <path
            key={`${device.id}/${node.part.id}`}
            className="part-link"
            d={`M ${first.x} ${first.y} L ${node.x} ${node.y}`}
          />
        ));
    });

  // Visée : un trait du micro vers la source qu'il vise.
  const renderAims = () =>
    (document?.installation.placements ?? []).map((placement) => {
      const device = document?.installation.devices.find(
        (candidate) => candidate.id === placement.microphone,
      );
      const def = device === undefined ? undefined : equipmentOf(device.def);
      const capsule = def?.generators.find((generator) => generator.kind === 'capsule');
      const part =
        def === undefined || capsule === undefined ? undefined : partOfPort(def, capsule.port);
      const from = part === undefined ? undefined : positionOfPart(placement.microphone, part);
      const to = positionOfSource(placement.source);
      if (from === undefined || to === undefined) {
        return null;
      }
      const a = toUnits(from);
      const b = toUnits(to);
      // Le trait s'arrête au bord du symbole de la source, où il porte une pointe.
      const length = Math.hypot(b.x - a.x, b.y - a.y);
      if (length === 0) {
        return null;
      }
      const ux = (b.x - a.x) / length;
      const uy = (b.y - a.y) / length;
      const reach = Math.max(0, length - SOURCE_RADIUS - 2);
      const tip = { x: a.x + ux * reach, y: a.y + uy * reach };
      const base = { x: tip.x - ux * 9, y: tip.y - uy * 9 };
      return (
        <g
          key={placement.microphone}
          className="aim"
          data-testid={`aim-${placement.microphone}`}
          aria-hidden="true"
        >
          <path className="aim-line" d={`M ${a.x} ${a.y} L ${base.x} ${base.y}`} />
          <path
            className="aim-head"
            d={`M ${tip.x} ${tip.y} L ${base.x - uy * 4.5} ${base.y + ux * 4.5} L ${base.x + uy * 4.5} ${base.y - ux * 4.5} Z`}
          />
        </g>
      );
    });

  // Repère d'une sonde sur son câble, au quart du tracé : le milieu reste libre pour le clic.
  const renderProbeMarks = () =>
    probes.map((probe, rank) => {
      const cable = document?.installation.cables.find((candidate) => candidate.id === probe.cable);
      const a = cable === undefined ? undefined : anchors.get(portKey(cable.ends[0]));
      const b = cable === undefined ? undefined : anchors.get(portKey(cable.ends[1]));
      if (a === undefined || b === undefined) {
        return null;
      }
      const at = cablePoint(a, b, 0.25);
      return (
        <g
          key={probe.probe}
          className="probe-mark"
          transform={`translate(${at.x} ${at.y})`}
          aria-hidden="true"
        >
          <rect x={-7} y={-7} width={14} height={14} rx={2} />
          <text y={3.6}>{rank + 1}</text>
        </g>
      );
    });

  const renderPending = () => {
    if (pending === null) {
      return null;
    }
    const from = anchors.get(portKey(pending));
    if (from === undefined) {
      return null;
    }
    // Sans pointeur (câble commencé au clavier) : une amorce sort du port.
    const to = pointer ?? { x: from.x + (from.side === 'left' ? -28 : 28), y: from.y + 14 };
    return (
      <path
        className="cable-pending"
        data-testid="cable-pending"
        d={pendingPath(from, to)}
        aria-hidden="true"
      />
    );
  };

  // Pendant le choix du câble : un trait provisoire entre les deux ports désignés.
  const renderChoice = () => {
    if (chooser === null) {
      return null;
    }
    const a = anchors.get(portKey(chooser.a));
    const b = anchors.get(portKey(chooser.b));
    return a === undefined || b === undefined ? null : (
      <path className="cable-choice" d={cablePath(a, b)} aria-hidden="true" />
    );
  };

  const zoom = camera === null ? '' : String(Math.round(camera.pxPerM * 1000) / 1000);

  return (
    <div className="plan-frame" ref={frameRef} data-panning={panning ? 'true' : 'false'}>
      <svg
        ref={svgRef}
        className="plan"
        data-testid="plan"
        data-plan={document?.plan ?? ''}
        data-zoom={zoom}
        role="group"
        aria-label={plan === undefined ? 'Plan' : `Plan : ${plan.label}`}
        tabIndex={-1}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerCancel}
        onKeyDown={onKeyDown}
        onKeyUp={onKeyUp}
      >
        <defs>
          <pattern
            id="plan-grid-dots"
            width={UNIT}
            height={UNIT}
            patternUnits="userSpaceOnUse"
            x={-UNIT / 2}
            y={-UNIT / 2}
          >
            <circle className="plan-dot" cx={UNIT / 2} cy={UNIT / 2} r={1.1} />
          </pattern>
        </defs>
        {plan === undefined || camera === null || document === null ? null : (
          <g transform={`translate(${camera.x} ${camera.y}) scale(${scale})`}>
            <Zones plan={plan} />
            {renderLinks()}
            {renderAims()}
            {document.installation.cables.map(renderCableHit)}
            {renderChoice()}
            {nodes.map(renderNode)}
            {document.installation.acousticSources.map(renderSource)}
            {renderCableMask()}
            <g mask={`url(#${CABLE_MASK_ID})`}>{document.installation.cables.map(renderCable)}</g>
            {renderLabels()}
            {renderProbeMarks()}
            {renderPending()}
          </g>
        )}
      </svg>
    </div>
  );
}
