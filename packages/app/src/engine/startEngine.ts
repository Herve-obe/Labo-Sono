// Démarrage du moteur : lance le Worker, lui envoie un « ping » et range sa réponse dans l'état de
// l'interface (barre d'état).
import { useAppStore } from '../store/appStore';
import { createEngineClient } from './client';
import type { EngineClient } from './client';

export function startEngine(): EngineClient {
  // L'état de départ de l'interface est « starting » (voir le magasin).
  const { setEngineStatus } = useAppStore.getState();
  const client = createEngineClient();
  client.send({ type: 'ping' }).then(
    (response) => {
      if (response.type === 'pong') {
        setEngineStatus({ state: 'ready', engineVersion: response.engineVersion });
      } else {
        setEngineStatus({ state: 'error', message: response.message });
      }
    },
    (error: unknown) => {
      const message = error instanceof Error ? error.message : "Le moteur n'a pas répondu.";
      setEngineStatus({ state: 'error', message });
    },
  );
  return client;
}
