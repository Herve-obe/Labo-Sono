// État de la vue Plateau (Zustand) : ce que le moteur a répondu (document, état calculé, sondes,
// historique) et ce qui n'appartient qu'à l'interface (sélection, câble en cours, cadrage).
//
// L'interface n'écrit jamais l'état calculé : chaque geste devient une action envoyée au Worker,
// et c'est la réponse du moteur qui est rangée ici (contrat du lot L2, partie 4.1). Les requêtes
// partent une par une, dans l'ordre des gestes : une action écrite à partir du document (un pas de
// flèche, par exemple) lit toujours le dernier document reçu.
import { catalog, parseProjectDocument } from '@labo-sono/content';
import type {
  Action,
  CableOption,
  InstallationState,
  Point,
  PortRef,
  ProbeReading,
  ProjectDocument,
} from '@labo-sono/engine';
import { create } from 'zustand';
import type { EngineClient, SessionResponse } from '../engine/client';
import { EngineResponseError } from '../engine/engineResponseError';
import { useAppStore } from '../store/appStore';
import { DEFAULT_PLAN } from './catalogIndex';
import { readSavedText, saveDocument } from './storage';

export type Selection =
  | { kind: 'device'; id: string; part: string }
  | { kind: 'cable'; id: string }
  | { kind: 'source'; id: string };

// Message de refus : le code du moteur (ou de l'interface) et une phrase en français.
export interface Toast {
  code: string;
  message: string;
}

// Cadrage du plan : échelle en pixels par mètre, et position à l'écran de l'origine du plan dans
// le cadre de vue.
export interface Camera {
  pxPerM: number;
  x: number;
  y: number;
}

export interface FrameSize {
  width: number;
  height: number;
}

// Choix du câble entre deux ports : les câbles proposés par le moteur, le modèle et la longueur
// retenus.
export interface ChooserState {
  a: PortRef;
  b: PortRef;
  options: CableOption[];
  def: string;
  lengthM: number | null;
}

interface PlateauState {
  // Réponse du moteur. « document » est nul tant que la session n'est pas ouverte.
  document: ProjectDocument | null;
  state: InstallationState | null;
  probes: ProbeReading[];
  canUndo: boolean;
  canRedo: boolean;
  // Interface.
  toast: Toast | null;
  selection: Selection | null;
  // Premier port d'un câble en cours de pose.
  pending: PortRef | null;
  chooser: ChooserState | null;
  // Nul : le plan entier est cadré dans la vue.
  camera: Camera | null;
  frame: FrameSize | null;
}

export const usePlateauStore = create<PlateauState>()(() => ({
  document: null,
  state: null,
  probes: [],
  canUndo: false,
  canRedo: false,
  toast: null,
  selection: null,
  pending: null,
  chooser: null,
  camera: null,
  frame: null,
}));

const { setState, getState } = usePlateauStore;

// Codes des refus écrits par l'interface (les autres viennent du moteur).
const INVALID_DOCUMENT = 'invalid-document';
const CABLE_TOO_SHORT = 'cable-too-short';
const ENGINE_ERROR = 'engine-error';

let engine: EngineClient | null = null;

// --- File des requêtes ---------------------------------------------------------------------------

let tail: Promise<void> = Promise.resolve();

// Le moteur n'a pas répondu comme attendu. Une réponse « error » est dite à l'endroit du geste ;
// une requête restée sans réponse est une panne, dite dans la barre d'état. Rien n'est inventé :
// l'état affiché reste le dernier reçu.
function reportFailure(error: unknown): void {
  if (error instanceof EngineResponseError) {
    setState({ toast: { code: ENGINE_ERROR, message: error.message } });
    return;
  }
  const app = useAppStore.getState();
  if (app.engine.state !== 'error') {
    const message = error instanceof Error ? error.message : "Le moteur n'a pas répondu.";
    app.setEngineStatus({ state: 'error', message });
  }
}

// Met une tâche à la suite des précédentes. La promesse rendue est toujours tenue.
function enqueue(task: (client: EngineClient) => Promise<void>): Promise<void> {
  const run = tail
    .then(async () => {
      if (engine !== null) {
        await task(engine);
      }
    })
    .catch(reportFailure);
  tail = run;
  return run;
}

// --- Réponse du moteur ---------------------------------------------------------------------------

function hasPort(document: ProjectDocument, ref: PortRef | null): ref is PortRef {
  return ref !== null && document.installation.devices.some((device) => device.id === ref.device);
}

function keepSelection(selection: Selection | null, document: ProjectDocument): Selection | null {
  if (selection === null) {
    return null;
  }
  const { installation, layout } = document;
  switch (selection.kind) {
    case 'device':
      return layout.devices[selection.id]?.[selection.part] === undefined ? null : selection;
    case 'cable':
      return installation.cables.some((cable) => cable.id === selection.id) ? selection : null;
    case 'source':
      return installation.acousticSources.some((source) => source.id === selection.id)
        ? selection
        : null;
  }
}

// Range la réponse du moteur et la sauvegarde (contrat, partie 4.6 : après chaque réponse de
// session). Un refus s'affiche ; une réponse sans refus efface le message précédent.
function applyResponse(response: SessionResponse): void {
  const { document, rejection } = response;
  setState((current) => ({
    document,
    state: response.state,
    probes: response.probes,
    canUndo: response.canUndo,
    canRedo: response.canRedo,
    toast: rejection === null ? null : { code: rejection.code, message: rejection.message },
    selection: keepSelection(current.selection, document),
    pending: hasPort(document, current.pending) ? current.pending : null,
    chooser:
      current.chooser !== null &&
      hasPort(document, current.chooser.a) &&
      hasPort(document, current.chooser.b)
        ? current.chooser
        : null,
  }));
  saveDocument(document);
}

// Envoie une requête de session. Rend vrai si le moteur l'a acceptée.
function exchange(request: (client: EngineClient) => Promise<SessionResponse>): Promise<boolean> {
  let accepted = false;
  return enqueue(async (client) => {
    const response = await request(client);
    applyResponse(response);
    accepted = response.rejection === null;
  }).then(() => accepted);
}

// --- Ouverture -----------------------------------------------------------------------------------

// Lit la sauvegarde locale. Une sauvegarde absente ou vide n'est pas une erreur (contrat, partie
// 4.6) ; une sauvegarde illisible est écartée, et on le dit.
function readSavedDocument(): { document: ProjectDocument | null; unreadable: boolean } {
  const text = readSavedText();
  if (text === null || text === '') {
    return { document: null, unreadable: false };
  }
  try {
    const parsed = parseProjectDocument(JSON.parse(text) as unknown);
    return parsed.success
      ? { document: parsed.data, unreadable: false }
      : { document: null, unreadable: true };
  } catch {
    return { document: null, unreadable: true };
  }
}

// Ouvre la session du plateau : le document sauvegardé s'il est lisible, un plateau neuf sinon.
export function openPlateauSession(client: EngineClient): Promise<void> {
  engine = client;
  return enqueue(async () => {
    const saved = readSavedDocument();
    const response = await client.openSession(catalog, saved.document, DEFAULT_PLAN);
    applyResponse(response);
    if (saved.unreadable) {
      setState({
        toast: {
          code: INVALID_DOCUMENT,
          message:
            "La sauvegarde de ce navigateur est illisible : elle a été écartée et un plateau neuf s'ouvre.",
        },
      });
    }
  });
}

// --- Actions -------------------------------------------------------------------------------------

// Envoie une action au moteur. Rend vrai si elle est acceptée.
export function dispatch(action: Action, mergeKey?: string): Promise<boolean> {
  return exchange((client) => client.dispatch(action, mergeKey));
}

// Envoie une action écrite à partir du dernier document reçu, une fois les requêtes précédentes
// traitées. « build » rend nul s'il n'y a rien à faire.
export function dispatchLatest(
  build: (document: ProjectDocument) => Action | null,
  mergeKey?: string,
): Promise<boolean> {
  let accepted = false;
  return enqueue(async (client) => {
    const { document } = getState();
    const action = document === null ? null : build(document);
    if (action === null) {
      return;
    }
    const response = await client.dispatch(action, mergeKey);
    applyResponse(response);
    accepted = response.rejection === null;
  }).then(() => accepted);
}

export function undo(): Promise<boolean> {
  return exchange((client) => client.undo());
}

export function redo(): Promise<boolean> {
  return exchange((client) => client.redo());
}

// Identifiants présents après l'action et absents avant : l'objet qu'elle a créé.
function createdId(before: string[], after: string[]): string | null {
  return after.find((id) => !before.includes(id)) ?? null;
}

// Pose un appareil, puis le sélectionne.
export async function poseDevice(def: string, at: Point): Promise<void> {
  let before: string[] = [];
  const accepted = await dispatchLatest((document) => {
    before = document.installation.devices.map((device) => device.id);
    return { type: 'add-device', def, at };
  });
  const { document } = getState();
  if (!accepted || document === null) {
    return;
  }
  const id = createdId(
    before,
    document.installation.devices.map((device) => device.id),
  );
  const part = id === null ? undefined : Object.keys(document.layout.devices[id] ?? {})[0];
  if (id !== null && part !== undefined) {
    setState({ selection: { kind: 'device', id, part } });
  }
}

// Pose une source acoustique, puis la sélectionne.
export async function poseSource(profile: string, at: Point): Promise<void> {
  let before: string[] = [];
  const accepted = await dispatchLatest((document) => {
    before = document.installation.acousticSources.map((source) => source.id);
    // HYPOTHÈSE DE L'INTERFACE : une source est posée au niveau de jeu moyen ; il se change
    // ensuite dans l'inspecteur.
    return { type: 'add-source', profile, effort: 'medium', at };
  });
  const { document } = getState();
  if (!accepted || document === null) {
    return;
  }
  const id = createdId(
    before,
    document.installation.acousticSources.map((source) => source.id),
  );
  if (id !== null) {
    setState({ selection: { kind: 'source', id } });
  }
}

// --- Câblage -------------------------------------------------------------------------------------

function samePort(a: PortRef, b: PortRef): boolean {
  return a.device === b.device && a.port === b.port;
}

// Demandes « quels câbles entre ces deux ports ? » parties au moteur et pas encore revenues.
let linking = 0;

// Deux ports sont désignés : le moteur dit quels câbles les relient. Le choix s'ouvre, ou le refus
// s'affiche (contrat, parties 4.3 et 9.2).
export function requestLink(a: PortRef, b: PortRef): Promise<void> {
  setState({ pending: null });
  if (samePort(a, b)) {
    return Promise.resolve();
  }
  linking += 1;
  return enqueue(async (client) => {
    const choice = await client.listCables(a, b);
    if (choice.refusal !== null) {
      setState({ toast: { code: choice.refusal.code, message: choice.refusal.message } });
      return;
    }
    const first = choice.options.find((option) => option.suggestedLengthM !== null);
    if (first === undefined) {
      // Des câbles conviennent, mais aucun n'est assez long : le moteur ne donne pas de phrase
      // pour ce cas, elle est écrite ici.
      setState({
        toast: {
          code: CABLE_TOO_SHORT,
          message:
            'Ces deux prises sont trop éloignées : aucune longueur de câble du catalogue ne couvre la distance. Rapproche les appareils.',
        },
      });
      return;
    }
    setState({
      toast: null,
      pending: null,
      chooser: {
        a,
        b,
        options: choice.options,
        def: first.def,
        lengthM: first.suggestedLengthM,
      },
    });
  }).finally(() => {
    linking -= 1;
  });
}

// Un port est désigné, à la souris ou au clavier : premier port d'un câble, ou second.
export function activatePort(ref: PortRef): void {
  // La réponse du moteur sur les deux ports déjà désignés n'est pas arrivée : on l'attend.
  if (linking > 0) {
    return;
  }
  const { pending } = getState();
  if (pending === null) {
    setState({ pending: ref, chooser: null });
  } else if (samePort(pending, ref)) {
    setState({ pending: null });
  } else {
    void requestLink(pending, ref);
  }
}

export function startPending(ref: PortRef): void {
  if (linking === 0) {
    setState({ pending: ref, chooser: null });
  }
}

export function cancelPending(): void {
  if (getState().pending !== null) {
    setState({ pending: null });
  }
}

// Choix d'un modèle de câble : sa longueur proposée est retenue.
export function chooseCableOption(def: string): void {
  const { chooser } = getState();
  const option = chooser?.options.find((candidate) => candidate.def === def);
  if (chooser === null || option === undefined) {
    return;
  }
  setState({ chooser: { ...chooser, def, lengthM: option.suggestedLengthM } });
}

export function chooseCableLength(lengthM: number): void {
  const { chooser } = getState();
  if (chooser !== null) {
    setState({ chooser: { ...chooser, lengthM } });
  }
}

export function closeChooser(): void {
  if (getState().chooser !== null) {
    setState({ chooser: null });
  }
}

// « Poser le câble » : l'action reprend les extrémités dans l'ordre donné par le moteur.
export async function confirmChooser(): Promise<void> {
  const { chooser } = getState();
  const option = chooser?.options.find((candidate) => candidate.def === chooser.def);
  if (chooser === null || option === undefined || chooser.lengthM === null) {
    return;
  }
  const { lengthM } = chooser;
  setState({ chooser: null });
  let before: string[] = [];
  const accepted = await dispatchLatest((document) => {
    before = document.installation.cables.map((cable) => cable.id);
    return { type: 'add-cable', def: option.def, lengthM, ends: option.ends };
  });
  const { document } = getState();
  if (!accepted || document === null) {
    return;
  }
  const id = createdId(
    before,
    document.installation.cables.map((cable) => cable.id),
  );
  if (id !== null) {
    setState({ selection: { kind: 'cable', id } });
  }
}

// --- Sélection -----------------------------------------------------------------------------------

export function select(selection: Selection | null): void {
  setState({ selection });
}

// Retire l'objet sélectionné. Un appareil part avec ses câbles, ses visées et leurs sondes : c'est
// le moteur qui le fait.
export function removeSelection(): Promise<boolean> {
  return dispatchLatest(() => {
    const { selection } = getState();
    if (selection === null) {
      return null;
    }
    switch (selection.kind) {
      case 'device':
        return { type: 'remove-device', device: selection.id };
      case 'cable':
        return { type: 'remove-cable', cable: selection.id };
      case 'source':
        return { type: 'remove-source', source: selection.id };
    }
  });
}

// --- Document ------------------------------------------------------------------------------------

export function newDocument(): Promise<boolean> {
  setState({ selection: null, pending: null, chooser: null });
  return dispatchLatest((document) => ({ type: 'new-document', plan: document.plan }));
}

// Import d'un fichier : la forme est contrôlée par le paquet de contenu, puis le document est
// confié au moteur, qui le valide (contrat, partie 4.6). Un fichier refusé ne remplace rien.
export function importDocumentText(text: string): Promise<boolean> {
  let json: unknown;
  try {
    json = JSON.parse(text) as unknown;
  } catch {
    json = undefined;
  }
  const parsed = parseProjectDocument(json);
  if (!parsed.success) {
    setState({
      toast: {
        code: INVALID_DOCUMENT,
        message:
          "Ce fichier n'est pas un plateau Labo Sono lisible. Rien n'a été remplacé sur le plateau.",
      },
    });
    return Promise.resolve(false);
  }
  setState({ pending: null, chooser: null });
  return dispatch({ type: 'replace-document', document: parsed.data });
}

// --- Messages et cadrage -------------------------------------------------------------------------

export function dismissToast(): void {
  if (getState().toast !== null) {
    setState({ toast: null });
  }
}

export function setCamera(camera: Camera | null): void {
  setState({ camera });
}

export function setFrame(frame: FrameSize): void {
  const current = getState().frame;
  if (current?.width !== frame.width || current.height !== frame.height) {
    setState({ frame });
  }
}
