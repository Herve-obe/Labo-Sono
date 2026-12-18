// Protocole de messages entre l'interface et le moteur.
//
// Le moteur ignore qu'il tourne dans un Web Worker : il reçoit une requête et renvoie une réponse.
// Requêtes et réponses sont de simples objets de données, sérialisables par postMessage et par
// JSON.
//
// handleRequest traite les trois requêtes du lot L1 : « ping » (le moteur répond-il ?), « evaluate »
// (calcul d'une installation) et « check-connection » (contrôle mécanique d'un branchement). Elles
// sont sans mémoire : le catalogue et l'installation voyagent à chaque requête. Les requêtes de
// session du lot L2 (ouverture, action, annuler, rétablir, choix d'un câble) sont décrites ici et
// traitées par reduceSession (session.ts), qui garde le catalogue d'une requête à l'autre.
import { checkConnection } from './connection';
import type {
  Action,
  CableChoice,
  CableInstance,
  Catalog,
  ConnectionCheck,
  Installation,
  InstallationState,
  PortRef,
  ProbeReading,
  ProjectDocument,
  Rejection,
} from './domain';
import { EngineError } from './errors';
import { evaluate } from './evaluate';
import { ENGINE_VERSION } from './version';

// Requête envoyée au moteur. « id » sert à apparier la réponse à sa requête.
//
// Les trois premières sont celles du lot L1 : sans mémoire, elles portent leur catalogue. Les
// suivantes (lot L2) passent par une session, ouverte par « open-session » : le catalogue n'y
// voyage qu'une fois.
export type EngineRequest =
  | { id: number; type: 'ping' }
  | { id: number; type: 'evaluate'; catalog: Catalog; installation: Installation }
  | {
      id: number;
      type: 'check-connection';
      catalog: Catalog;
      installation: Installation;
      cable: CableInstance;
    }
  | {
      id: number;
      type: 'open-session';
      catalog: Catalog;
      // null : document neuf du plan « plan ».
      document: ProjectDocument | null;
      plan: string;
    }
  | { id: number; type: 'dispatch'; action: Action; mergeKey?: string }
  | { id: number; type: 'undo' }
  | { id: number; type: 'redo' }
  | { id: number; type: 'list-cables'; a: PortRef; b: PortRef };

// Réponse du moteur. Le message d'une erreur est en français.
export type EngineResponse =
  | { id: number; type: 'pong'; engineVersion: string }
  | { id: number; type: 'state'; state: InstallationState }
  | { id: number; type: 'connection'; result: ConnectionCheck }
  | { id: number; type: 'error'; message: string }
  | {
      id: number;
      type: 'session';
      document: ProjectDocument;
      state: InstallationState;
      probes: ProbeReading[];
      canUndo: boolean;
      canRedo: boolean;
      // Motif du refus de l'action, ou du document écarté à l'ouverture ; null sinon.
      rejection: Rejection | null;
    }
  | { id: number; type: 'cables'; choice: CableChoice };

// Identifiant renvoyé quand la requête n'en fournit pas d'utilisable.
const NO_REQUEST_ID = -1;

const ERROR_MESSAGES = {
  notAnObject: 'Requête invalide : un objet est attendu.',
  unreadable: 'Requête invalide : la lecture de ses champs a échoué.',
  badId: 'Requête invalide : le champ « id » doit être un nombre fini.',
  badType: 'Requête invalide : le champ « type » doit être un texte.',
  unknownType: 'Requête invalide : ce type de requête est inconnu du moteur.',
  badCatalog:
    'Requête invalide : le champ « catalog » doit être un catalogue (équipements, câbles, profils de source et réglages).',
  badInstallation:
    'Requête invalide : le champ « installation » doit être une installation (appareils, câbles, sources acoustiques et placements).',
  badCable:
    'Requête invalide : le champ « cable » doit être un câble (identifiant, modèle, longueur et deux extrémités).',
  malformed:
    'Calcul impossible : les données reçues sont mal formées (catalogue ou installation incomplets).',
} as const;

function errorResponse(id: number, message: string): EngineResponse {
  return { id, type: 'error', message };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

// Contrôle des champs de premier niveau : un champ absent ou de mauvaise nature est refusé. Plus
// profond, les données sont lues telles quelles ; une lecture qui échoue donne une réponse d'erreur.
function isCatalog(value: unknown): value is Catalog {
  return (
    isRecord(value) &&
    Array.isArray(value.equipment) &&
    Array.isArray(value.cables) &&
    Array.isArray(value.sourceProfiles) &&
    isRecord(value.settings)
  );
}

function isInstallation(value: unknown): value is Installation {
  return (
    isRecord(value) &&
    Array.isArray(value.devices) &&
    Array.isArray(value.cables) &&
    Array.isArray(value.acousticSources) &&
    Array.isArray(value.placements)
  );
}

function isCable(value: unknown): value is CableInstance {
  return (
    isRecord(value) &&
    typeof value.id === 'string' &&
    typeof value.def === 'string' &&
    typeof value.lengthM === 'number' &&
    Array.isArray(value.ends)
  );
}

// Message d'une erreur attrapée pendant le calcul. Une erreur levée par le moteur porte un message
// français ; toute autre vient de données mal formées, et son message d'origine n'est pas repris.
function messageOf(error: unknown): string {
  return error instanceof EngineError ? error.message : ERROR_MESSAGES.malformed;
}

// Traite une requête et renvoie sa réponse.
//
// La requête vient de l'extérieur du moteur : elle est contrôlée champ par champ. La fonction ne
// lève jamais d'exception ; toute requête invalide donne une réponse de type « error », qui reprend
// l'identifiant de la requête s'il est utilisable, sinon -1. Les champs en trop sont ignorés.
export function handleRequest(request: unknown): EngineResponse {
  let id: unknown;
  let type: unknown;
  try {
    if (typeof request !== 'object' || request === null || Array.isArray(request)) {
      return errorResponse(NO_REQUEST_ID, ERROR_MESSAGES.notAnObject);
    }
    // La lecture d'un champ peut échouer (accesseur ou Proxy qui lève une exception).
    ({ id, type } = request as { id?: unknown; type?: unknown });
  } catch {
    return errorResponse(NO_REQUEST_ID, ERROR_MESSAGES.unreadable);
  }

  // NaN et les infinis sont des nombres que JSON ne sait pas écrire : ils sont refusés, pour que
  // la réponse reste sérialisable.
  if (typeof id !== 'number' || !Number.isFinite(id)) {
    return errorResponse(NO_REQUEST_ID, ERROR_MESSAGES.badId);
  }
  // Le zéro négatif devient 0 : JSON ne conserve pas son signe.
  const requestId = id === 0 ? 0 : id;

  if (typeof type !== 'string') {
    return errorResponse(requestId, ERROR_MESSAGES.badType);
  }
  if (type === 'ping') {
    return { id: requestId, type: 'pong', engineVersion: ENGINE_VERSION };
  }
  if (type !== 'evaluate' && type !== 'check-connection') {
    return errorResponse(requestId, ERROR_MESSAGES.unknownType);
  }

  // Les données d'une requête de calcul sont lues et contrôlées sous la même garde : un accesseur
  // ou un Proxy peut lever une exception à tout moment.
  try {
    const { catalog, installation, cable } = request as {
      catalog?: unknown;
      installation?: unknown;
      cable?: unknown;
    };
    if (!isCatalog(catalog)) {
      return errorResponse(requestId, ERROR_MESSAGES.badCatalog);
    }
    if (!isInstallation(installation)) {
      return errorResponse(requestId, ERROR_MESSAGES.badInstallation);
    }
    if (type === 'evaluate') {
      return { id: requestId, type: 'state', state: evaluate(catalog, installation) };
    }
    if (!isCable(cable)) {
      return errorResponse(requestId, ERROR_MESSAGES.badCable);
    }
    return {
      id: requestId,
      type: 'connection',
      result: checkConnection(catalog, installation, cable),
    };
  } catch (error) {
    return errorResponse(requestId, messageOf(error));
  }
}
