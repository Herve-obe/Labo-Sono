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
import { readSavedValue, writeSavedDocument } from './storage';
import type { SaveState } from './storage';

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
  // Sauvegarde locale du document présent (contrat, partie 9.3, point 14).
  saveState: SaveState;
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
  saveState: 'pending',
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
const STORAGE_UNAVAILABLE = 'storage-unavailable';

// HYPOTHÈSE DE L'INTERFACE : taille maximale d'un fichier importé, en octets (1 Mo). Un plateau
// exporté pèse quelques dizaines de kilooctets ; au-delà de cette taille, le fichier est refusé
// sans être lu. La valeur ne vient ni du PRD ni d'une norme (contrat, partie 9.3, point 16).
const IMPORT_MAX_BYTES = 1_000_000;

let engine: EngineClient | null = null;

// Donne au plateau le client du moteur, dès sa création : une panne au démarrage l'arrête aussi.
export function attachEngine(client: EngineClient): void {
  engine = client;
}

// --- Panne du moteur -----------------------------------------------------------------------------

// Vrai dès que le moteur est tenu pour en panne. Il le reste jusqu'au rechargement de la page.
let engineFailed = false;

// Le moteur ne répond plus, ou son Worker s'est arrêté (contrat, partie 9.3, point 17). La barre
// d'état le dit et invite à recharger la page ; le Worker est arrêté, ce qui rejette aussitôt les
// requêtes encore en attente ; plus aucune requête ne part. Rien n'est inventé : l'état affiché
// reste le dernier reçu, et la sauvegarde garde le dernier document accepté.
export function reportEngineFailure(message: string): void {
  if (engineFailed) {
    return;
  }
  engineFailed = true;
  setState({ pending: null, chooser: null });
  useAppStore.getState().setEngineStatus({
    state: 'error',
    message: `${message} Recharge la page pour relancer le moteur.`,
  });
  engine?.dispose();
}

// --- File des requêtes ---------------------------------------------------------------------------

let tail: Promise<void> = Promise.resolve();

// Le moteur n'a pas répondu comme attendu. Une réponse « error » s'affiche comme un refus, à
// l'endroit des refus, et le moteur reste « prêt » (contrat, partie 9.3, point 18). Toute autre
// requête rompue (délai de garde dépassé, Worker arrêté, faute de transport) est une panne.
function reportFailure(error: unknown): void {
  if (error instanceof EngineResponseError) {
    setState({
      toast: {
        code: ENGINE_ERROR,
        message: `Le moteur n'a pas pu traiter ce geste : ${error.message}`,
      },
    });
    return;
  }
  reportEngineFailure(error instanceof Error ? error.message : "Le moteur n'a pas répondu.");
}

// Met une tâche à la suite des précédentes. La promesse rendue est toujours tenue. Une fois le
// moteur en panne, les tâches en file et les suivantes ne sont plus lancées.
function enqueue(task: (client: EngineClient) => Promise<void>): Promise<void> {
  if (engineFailed) {
    return Promise.resolve();
  }
  const run = tail
    .then(async () => {
      if (engine !== null && !engineFailed) {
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

// --- Sauvegarde locale ---------------------------------------------------------------------------

// Dernier document confié à la base, que l'écriture ait abouti ou non.
let attempted: ProjectDocument | null = null;
let writing = false;
// Le message « storage-unavailable » n'est affiché qu'une fois (contrat, partie 9.3, point 14).
let storageWarned = false;
// La sauvegarde n'a pas pu être lue à l'ouverture : elle est peut-être intacte. Rien n'est écrit
// tant qu'aucune action n'a été acceptée, pour que le plateau neuf ne la recouvre pas (contrat,
// partie 9.4, point 30).
let writesHeld = false;

// La base ne s'ouvre pas, ou une écriture a échoué : le plateau reste utilisable, sans sauvegarde.
function reportStorageFailure(): void {
  const warn = !storageWarned;
  storageWarned = true;
  setState((current) => ({
    saveState: 'failed',
    toast: warn
      ? {
          code: STORAGE_UNAVAILABLE,
          message:
            'La sauvegarde dans ce navigateur est impossible. Pour garder ton plateau, exporte-le dans un fichier avec « Exporter ».',
        }
      : current.toast,
  }));
}

// Écrit le document présent, puis le suivant s'il a changé pendant l'écriture : une seule
// écriture à la fois, et c'est toujours le dernier document reçu qui finit dans la base.
async function saveLatest(): Promise<void> {
  if (writing) {
    return;
  }
  writing = true;
  try {
    for (;;) {
      const { document } = getState();
      if (document === null || document === attempted) {
        return;
      }
      attempted = document;
      try {
        await writeSavedDocument(document);
        if (getState().document === document) {
          setState({ saveState: 'saved' });
        }
      } catch {
        reportStorageFailure();
      }
    }
  } finally {
    writing = false;
  }
}

// Range la réponse du moteur et la sauvegarde (contrat, partie 4.6 : après chaque réponse de
// session). Un refus s'affiche ; une réponse sans refus efface le message précédent.
// « origin » dit d'où vient la réponse : de l'ouverture de la session, ou d'un geste.
function applyResponse(response: SessionResponse, origin: 'opening' | 'action' = 'action'): void {
  const { document, rejection } = response;
  setState((current) => ({
    document,
    state: response.state,
    probes: response.probes,
    canUndo: response.canUndo,
    canRedo: response.canRedo,
    // Le document présent n'est pas encore écrit. Après un échec, l'état reste « failed » tant
    // qu'une écriture n'a pas abouti.
    saveState: current.saveState === 'failed' ? 'failed' : 'pending',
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
  // Première action acceptée après une lecture en échec : les écritures reprennent.
  if (writesHeld && origin === 'action' && rejection === null) {
    writesHeld = false;
  }
  if (!writesHeld) {
    void saveLatest();
  }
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
// 4.6) ; une sauvegarde illisible est écartée, et on le dit. Une base qui ne s'ouvre pas ne rend
// rien : un plateau neuf s'ouvre, et l'échec de la sauvegarde est signalé (partie 9.3, point 14).
type SavedDocument =
  | { kind: 'none' }
  | { kind: 'document'; document: ProjectDocument }
  | { kind: 'unreadable' }
  | { kind: 'storage-failed' };

async function readSavedDocument(): Promise<SavedDocument> {
  let value: unknown;
  try {
    value = await readSavedValue();
  } catch {
    return { kind: 'storage-failed' };
  }
  if (value === undefined || value === '') {
    return { kind: 'none' };
  }
  if (typeof value !== 'string') {
    return { kind: 'unreadable' };
  }
  try {
    const parsed = parseProjectDocument(JSON.parse(value) as unknown);
    return parsed.success ? { kind: 'document', document: parsed.data } : { kind: 'unreadable' };
  } catch {
    return { kind: 'unreadable' };
  }
}

// Ouvre la session du plateau : le document sauvegardé s'il est lisible, un plateau neuf sinon.
export function openPlateauSession(): Promise<void> {
  return enqueue(async (client) => {
    const saved = await readSavedDocument();
    const response = await client.openSession(
      catalog,
      saved.kind === 'document' ? saved.document : null,
      DEFAULT_PLAN,
    );
    // Lecture en échec : le plateau neuf qui s'ouvre n'est pas écrit.
    writesHeld = saved.kind === 'storage-failed';
    applyResponse(response, 'opening');
    if (saved.kind === 'storage-failed') {
      // Dit après la réponse du moteur, qui efface le message précédent.
      reportStorageFailure();
    } else if (saved.kind === 'unreadable') {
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
  // Même port deux fois, ou réponse du moteur encore attendue sur deux ports déjà désignés : le
  // geste est ignoré, il n'est pas gardé pour plus tard (contrat, partie 9.3, point 29).
  if (samePort(a, b) || linking > 0) {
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
//
// Tout passe par la file des requêtes, refus de forme compris (partie 9.3, point 16) : le message
// d'un refus est écrit après les réponses des gestes plus anciens, qui ne l'effacent donc pas.
export function importDocumentFile(file: Blob): Promise<boolean> {
  let accepted = false;
  return enqueue(async (client) => {
    if (getState().document === null) {
      // Pas de session ouverte : rien à remplacer.
      return;
    }
    if (file.size > IMPORT_MAX_BYTES) {
      // Refusé sur sa taille, sans être lu.
      setState({
        toast: {
          code: INVALID_DOCUMENT,
          message:
            "Ce fichier dépasse 1 Mo : ce n'est pas un plateau Labo Sono. Rien n'a été remplacé sur le plateau.",
        },
      });
      return;
    }
    let json: unknown;
    try {
      json = JSON.parse(await file.text()) as unknown;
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
      return;
    }
    setState({ pending: null, chooser: null });
    const response = await client.dispatch({ type: 'replace-document', document: parsed.data });
    applyResponse(response);
    accepted = response.rejection === null;
  }).then(() => accepted);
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
