// Point d'entrée du Web Worker du moteur.
//
// Il ne fait qu'une chose : recevoir un message, le confier au moteur, renvoyer la réponse.
// Le moteur ignore qu'il tourne ici (décision D-007).
import { handleRequest } from '@labo-sono/engine';

addEventListener('message', (event: MessageEvent<unknown>) => {
  postMessage(handleRequest(event.data));
});
