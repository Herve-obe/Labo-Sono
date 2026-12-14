// Client du moteur côté interface.
//
// Le moteur tourne dans un Web Worker. Chaque requête reçoit un identifiant ; la promesse rendue
// est tenue quand la réponse qui porte le même identifiant arrive.
import type { ConversionStep } from '@labo-sono/content';
import type {
  CableInstance,
  Catalog,
  ConnectionCheck,
  EngineRequest,
  EngineResponse,
  Installation,
  InstallationState,
} from '@labo-sono/engine';
import type { BenchConversionRequest, BenchConversionResponse } from './benchProtocol';
import { EngineResponseError } from './engineResponseError';
import { spawnEngineWorker } from './spawnWorker';

// Messages échangés avec le Worker : le protocole du moteur, et le message provisoire du banc
// d'essai (voir benchProtocol.ts).
type WorkerRequest = EngineRequest | BenchConversionRequest;
type WorkerResponse = EngineResponse | BenchConversionResponse;

// Omit appliqué à chaque membre d'une union (le protocole s'enrichit aux lots suivants).
type DistributiveOmit<T, K extends PropertyKey> = T extends unknown ? Omit<T, K> : never;

// Une requête sans son identifiant : il est attribué par le client.
export type EngineRequestBody = DistributiveOmit<WorkerRequest, 'id'>;

export interface EngineClient {
  // Envoie une requête au moteur. La promesse est rompue si le Worker ne peut pas répondre.
  send: (body: EngineRequestBody) => Promise<WorkerResponse>;
  // Calcule l'état d'une installation. La promesse est rompue si le moteur répond par une erreur.
  evaluate: (catalog: Catalog, installation: Installation) => Promise<InstallationState>;
  // Contrôle mécanique d'un branchement. La promesse est rompue si le moteur répond par une erreur.
  checkConnection: (
    catalog: Catalog,
    installation: Installation,
    cable: CableInstance,
  ) => Promise<ConnectionCheck>;
  // Provisoire (banc d'essai du lot L1) : suite de conversions calculée par le moteur.
  convert: (steps: ConversionStep[]) => Promise<number>;
  // Arrête le Worker ; les requêtes en attente sont rompues.
  dispose: () => void;
}

interface PendingRequest {
  resolve: (response: WorkerResponse) => void;
  reject: (error: Error) => void;
}

// Erreur d'une réponse qui n'est pas celle attendue. Une réponse « error » du moteur garde son
// message et se reconnaît à sa classe ; toute autre réponse est une faute de transport.
function refusal(response: WorkerResponse): Error {
  return response.type === 'error'
    ? new EngineResponseError(response.message)
    : new Error('Le moteur a renvoyé une réponse inattendue.');
}

export function createEngineClient(): EngineClient {
  const worker = spawnEngineWorker();
  const pending = new Map<number, PendingRequest>();
  let nextId = 1;
  // Une fois le Worker en échec ou arrêté, toute requête est rompue avec cette erreur.
  let failure: Error | null = null;

  function fail(error: Error): void {
    failure = error;
    for (const request of pending.values()) {
      request.reject(error);
    }
    pending.clear();
  }

  worker.addEventListener('message', (event: MessageEvent<WorkerResponse>) => {
    const response = event.data;
    const request = pending.get(response.id);
    if (request !== undefined) {
      pending.delete(response.id);
      request.resolve(response);
    }
  });
  // Script du Worker introuvable, ou exception non rattrapée dans le Worker. Le détail reste
  // affiché par le navigateur dans sa console.
  worker.addEventListener('error', () => {
    fail(new Error("Le moteur n'a pas pu démarrer ou s'est arrêté."));
  });
  worker.addEventListener('messageerror', () => {
    fail(new Error('Une réponse du moteur est illisible.'));
  });

  function send(body: EngineRequestBody): Promise<WorkerResponse> {
    if (failure !== null) {
      return Promise.reject(failure);
    }
    const id = nextId;
    nextId += 1;
    return new Promise<WorkerResponse>((resolve, reject) => {
      pending.set(id, { resolve, reject });
      const request: WorkerRequest = { ...body, id };
      try {
        worker.postMessage(request);
      } catch {
        // La requête contient une donnée que postMessage ne sait pas copier.
        pending.delete(id);
        reject(new Error("La requête n'a pas pu être envoyée au moteur."));
      }
    });
  }

  return {
    send,
    async evaluate(catalog, installation) {
      const response = await send({ type: 'evaluate', catalog, installation });
      if (response.type !== 'state') {
        throw refusal(response);
      }
      return response.state;
    },
    async checkConnection(catalog, installation, cable) {
      const response = await send({ type: 'check-connection', catalog, installation, cable });
      if (response.type !== 'connection') {
        throw refusal(response);
      }
      return response.result;
    },
    async convert(steps) {
      const response = await send({ type: 'bench-conversion', steps });
      if (response.type !== 'bench-conversion-result') {
        throw refusal(response);
      }
      return response.value;
    },
    dispose() {
      worker.terminate();
      fail(new Error('Le moteur a été arrêté.'));
    },
  };
}
