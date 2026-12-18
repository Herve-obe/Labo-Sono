// Client du moteur côté interface (contrat du lot L2, parties 2.9, 4.1 et 9.2 ; clôt O-17).
//
// Le moteur tourne dans un Web Worker. Chaque requête reçoit un identifiant ; la promesse rendue
// est tenue quand la réponse qui porte le même identifiant arrive.
//
// Aucune requête n'attend sans fin :
// - une réponse vide, illisible ou d'identifiant inconnu est ignorée, sans erreur ;
// - une requête sans réponse est rompue au bout de 10 s, et une réponse tardive est ignorée ;
// - une panne du Worker (événement « error ») rompt toutes les requêtes en attente, et les
//   suivantes aussitôt ; les écouteurs de panne sont prévenus.
import type {
  Action,
  CableChoice,
  Catalog,
  EngineRequest,
  EngineResponse,
  PortRef,
  ProjectDocument,
} from '@labo-sono/engine';
import { EngineResponseError } from './engineResponseError';
import { spawnEngineWorker } from './spawnWorker';

// Délai de garde d'une requête, en millisecondes (contrat, partie 4.1).
const GUARD_DELAY_MS = 10_000;

// Omit appliqué à chaque membre d'une union.
type DistributiveOmit<T, K extends PropertyKey> = T extends unknown ? Omit<T, K> : never;

// Une requête sans son identifiant : il est attribué par le client.
export type EngineRequestBody = DistributiveOmit<EngineRequest, 'id'>;

// Réponse « session » du moteur : document, état calculé, sondes, historique, refus éventuel.
export type SessionResponse = Extract<EngineResponse, { type: 'session' }>;

export interface EngineClient {
  // Envoie une requête au moteur. La promesse est rompue si le Worker ne répond pas.
  send: (body: EngineRequestBody) => Promise<EngineResponse>;
  // Ouvre une session sur un document relu, ou sur un plateau neuf (document absent).
  openSession: (
    catalog: Catalog,
    document: ProjectDocument | null,
    plan: string,
  ) => Promise<SessionResponse>;
  // Envoie une action. Un refus du moteur est porté par le champ « rejection » de la réponse.
  dispatch: (action: Action, mergeKey?: string) => Promise<SessionResponse>;
  undo: () => Promise<SessionResponse>;
  redo: () => Promise<SessionResponse>;
  // Câbles du catalogue qui relient deux ports, avec leurs longueurs.
  listCables: (a: PortRef, b: PortRef) => Promise<CableChoice>;
  // Prévient quand le Worker tombe en panne. Rend la fonction qui retire l'écouteur.
  onFailure: (listener: (error: Error) => void) => () => void;
  // Arrête le Worker ; les requêtes en attente sont rompues.
  dispose: () => void;
}

interface PendingRequest {
  resolve: (response: EngineResponse) => void;
  reject: (error: Error) => void;
  timer: ReturnType<typeof setTimeout>;
}

// Erreur d'une réponse qui n'est pas celle attendue. Une réponse « error » du moteur garde son
// message et se reconnaît à sa classe ; toute autre réponse est une faute de transport.
function refusal(response: EngineResponse): Error {
  return response.type === 'error'
    ? new EngineResponseError(response.message)
    : new Error('Le moteur a renvoyé une réponse inattendue.');
}

// Une réponse lisible porte un identifiant numérique et un type. Lire un champ d'une donnée
// étrangère peut lever une exception : elle est rattrapée, la réponse est alors ignorée.
function readResponse(data: unknown): EngineResponse | null {
  try {
    if (typeof data !== 'object' || data === null) {
      return null;
    }
    const { id, type } = data as { id?: unknown; type?: unknown };
    if (typeof id !== 'number' || typeof type !== 'string') {
      return null;
    }
    return data as EngineResponse;
  } catch {
    return null;
  }
}

export function createEngineClient(): EngineClient {
  const worker = spawnEngineWorker();
  const pending = new Map<number, PendingRequest>();
  const failureListeners = new Set<(error: Error) => void>();
  let nextId = 1;
  // Une fois le Worker en panne ou arrêté, toute requête est rompue avec cette erreur.
  let failure: Error | null = null;

  function rejectAll(error: Error): void {
    failure = error;
    const waiting = [...pending.values()];
    pending.clear();
    for (const request of waiting) {
      clearTimeout(request.timer);
      request.reject(error);
    }
  }

  worker.addEventListener('message', (event: MessageEvent<unknown>) => {
    let data: unknown;
    try {
      ({ data } = event);
    } catch {
      return;
    }
    const response = readResponse(data);
    if (response === null) {
      return;
    }
    const request = pending.get(response.id);
    if (request === undefined) {
      // Identifiant inconnu, réponse en double ou arrivée après le délai de garde.
      return;
    }
    pending.delete(response.id);
    clearTimeout(request.timer);
    request.resolve(response);
  });

  // Script du Worker introuvable, ou exception non rattrapée dans le Worker. Le détail reste
  // affiché par le navigateur dans sa console.
  worker.addEventListener('error', () => {
    if (failure !== null) {
      return;
    }
    const error = new Error("Le moteur n'a pas pu démarrer ou s'est arrêté.");
    rejectAll(error);
    for (const listener of [...failureListeners]) {
      listener(error);
    }
  });

  // Une réponse illisible (« messageerror ») est ignorée : la requête qu'elle concernait tombe au
  // délai de garde, et le client reste utilisable.

  function send(body: EngineRequestBody): Promise<EngineResponse> {
    if (failure !== null) {
      return Promise.reject(failure);
    }
    const id = nextId;
    nextId += 1;
    return new Promise<EngineResponse>((resolve, reject) => {
      const timer = setTimeout(() => {
        pending.delete(id);
        reject(new Error("Le moteur n'a pas répondu dans le délai de 10 secondes."));
      }, GUARD_DELAY_MS);
      pending.set(id, { resolve, reject, timer });
      try {
        worker.postMessage({ ...body, id });
      } catch {
        // La requête contient une donnée que postMessage ne sait pas copier.
        pending.delete(id);
        clearTimeout(timer);
        reject(new Error("La requête n'a pas pu être envoyée au moteur."));
      }
    });
  }

  async function session(body: EngineRequestBody): Promise<SessionResponse> {
    const response = await send(body);
    if (response.type !== 'session') {
      throw refusal(response);
    }
    return response;
  }

  return {
    send,
    openSession: (catalog, document, plan) =>
      session({ type: 'open-session', catalog, document, plan }),
    dispatch: (action, mergeKey) =>
      session(
        mergeKey === undefined
          ? { type: 'dispatch', action }
          : { type: 'dispatch', action, mergeKey },
      ),
    undo: () => session({ type: 'undo' }),
    redo: () => session({ type: 'redo' }),
    async listCables(a, b) {
      const response = await send({ type: 'list-cables', a, b });
      if (response.type !== 'cables') {
        throw refusal(response);
      }
      return response.choice;
    },
    onFailure(listener) {
      failureListeners.add(listener);
      return () => {
        failureListeners.delete(listener);
      };
    },
    dispose() {
      worker.terminate();
      if (failure === null) {
        rejectAll(new Error('Le moteur a été arrêté.'));
      }
    },
  };
}
