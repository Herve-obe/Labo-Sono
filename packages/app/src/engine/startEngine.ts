// Démarrage du moteur : lance le Worker, lui envoie un « ping » et range sa réponse dans l'état de
// l'interface (barre d'état). Le client créé est celui de toute l'application.
import { useAppStore } from '../store/appStore';
import { createEngineClient } from './client';
import type { EngineClient } from './client';

// Client du moteur, créé une seule fois par startEngine (appelé par main.tsx avant le rendu).
let engine: EngineClient | null = null;

export function startEngine(): EngineClient {
  // L'état de départ de l'interface est « starting » (voir le magasin).
  const { setEngineStatus } = useAppStore.getState();
  const client = createEngineClient();
  engine = client;
  // Panne du Worker, au démarrage ou plus tard : la barre d'état le dit (contrat du lot L2,
  // partie 4.1). L'interface reste affichée avec ce qu'elle montrait.
  client.onFailure((error) => {
    setEngineStatus({ state: 'error', message: error.message });
  });
  client.send({ type: 'ping' }).then(
    (response) => {
      if (response.type === 'pong') {
        setEngineStatus({ state: 'ready', engineVersion: response.engineVersion });
      } else if (response.type === 'error') {
        setEngineStatus({ state: 'error', message: response.message });
      } else {
        setEngineStatus({ state: 'error', message: 'Le moteur a renvoyé une réponse inattendue.' });
      }
    },
    (error: unknown) => {
      const message = error instanceof Error ? error.message : "Le moteur n'a pas répondu.";
      setEngineStatus({ state: 'error', message });
    },
  );
  return client;
}

// Client du moteur démarré par startEngine.
export function getEngine(): EngineClient {
  if (engine === null) {
    throw new Error("Le moteur n'est pas démarré.");
  }
  return engine;
}
