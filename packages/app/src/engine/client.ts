// Client du moteur côté interface.
//
// Le moteur tourne dans un Web Worker. Chaque requête reçoit un identifiant ; la promesse rendue
// est tenue quand la réponse qui porte le même identifiant arrive.
import type { EngineRequest, EngineResponse } from '@labo-sono/engine';

// Omit appliqué à chaque membre d'une union (le protocole s'enrichit aux lots suivants).
type DistributiveOmit<T, K extends PropertyKey> = T extends unknown ? Omit<T, K> : never;

// Une requête sans son identifiant : il est attribué par le client.
export type EngineRequestBody = DistributiveOmit<EngineRequest, 'id'>;

export interface EngineClient {
  // Envoie une requête au moteur. La promesse est rompue si le Worker ne peut pas répondre.
  send: (body: EngineRequestBody) => Promise<EngineResponse>;
  // Arrête le Worker ; les requêtes en attente sont rompues.
  dispose: () => void;
}

interface PendingRequest {
  resolve: (response: EngineResponse) => void;
  reject: (error: Error) => void;
}

export function createEngineClient(): EngineClient {
  // L'adresse du script est calculée par Vite : elle suit le sous-dossier de déploiement.
  const worker = new Worker(new URL('../worker/engine.worker.ts', import.meta.url), {
    type: 'module',
    name: 'labo-sono-engine',
  });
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

  worker.addEventListener('message', (event: MessageEvent<EngineResponse>) => {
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

  return {
    send(body) {
      if (failure !== null) {
        return Promise.reject(failure);
      }
      const id = nextId;
      nextId += 1;
      return new Promise<EngineResponse>((resolve, reject) => {
        pending.set(id, { resolve, reject });
        const request: EngineRequest = { ...body, id };
        worker.postMessage(request);
      });
    },
    dispose() {
      worker.terminate();
      fail(new Error('Le moteur a été arrêté.'));
    },
  };
}
