// Point d'entrée du Web Worker du moteur.
//
// Il reçoit un message, le confie au moteur et renvoie la réponse. Le moteur ignore qu'il tourne
// ici (décision D-007) et reste sans mémoire : la session (catalogue et historique des documents)
// est une valeur rendue par reduceSession, gardée ici et redonnée à l'appel suivant (contrat du
// lot L2, partie 2.9).
import { reduceSession } from '@labo-sono/engine';
import type { EngineRequest, Session } from '@labo-sono/engine';

let session: Session | null = null;

addEventListener('message', (event: MessageEvent<unknown>) => {
  // reduceSession lit la requête sans confiance et ne lève jamais d'exception.
  const reduction = reduceSession(session, event.data as EngineRequest);
  ({ session } = reduction);
  postMessage(reduction.response);
});
