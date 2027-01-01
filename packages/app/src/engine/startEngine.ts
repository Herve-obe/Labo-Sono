// Démarrage du moteur : lance le Worker, lui envoie un « ping » et range sa réponse dans l'état de
// l'interface (barre d'état), puis ouvre la session du plateau (contrat du lot L2, partie 4.6).
// Le client créé est celui de toute l'application.
import { attachEngine, openPlateauSession, reportEngineFailure } from '../plateau/store';
import { useAppStore } from '../store/appStore';
import { createEngineClient } from './client';
import type { EngineClient } from './client';

export function startEngine(): EngineClient {
  // L'état de départ de l'interface est « starting » (voir le magasin).
  const { setEngineStatus } = useAppStore.getState();
  const client = createEngineClient();
  attachEngine(client);
  // Panne du Worker, au démarrage ou plus tard : la barre d'état le dit et invite à recharger la
  // page (contrat du lot L2, parties 4.1 et 9.3, point 17). L'interface reste affichée avec ce
  // qu'elle montrait, et plus rien n'est envoyé au moteur.
  client.onFailure((error) => {
    reportEngineFailure(error.message);
  });
  client.send({ type: 'ping' }).then(
    (response) => {
      if (response.type === 'pong') {
        setEngineStatus({ state: 'ready', engineVersion: response.engineVersion });
        // Le moteur répond : le plateau sauvegardé s'ouvre, ou un plateau neuf.
        void openPlateauSession();
      } else if (response.type === 'error') {
        reportEngineFailure(response.message);
      } else {
        reportEngineFailure('Le moteur a renvoyé une réponse inattendue.');
      }
    },
    (error: unknown) => {
      reportEngineFailure(error instanceof Error ? error.message : "Le moteur n'a pas répondu.");
    },
  );
  return client;
}
