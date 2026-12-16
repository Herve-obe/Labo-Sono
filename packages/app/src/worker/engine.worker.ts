// Point d'entrée du Web Worker du moteur.
//
// Il reçoit un message, le confie au moteur et renvoie la réponse. Le moteur ignore qu'il tourne
// ici (décision D-007).
//
// Seule exception, provisoire (lot L1, retirée au lot L2 avec le banc d'essai) : le message
// « bench-conversion », que le protocole du moteur ne connaît pas, est traité à côté par les
// fonctions de conversion du moteur (voir benchConversion.ts).
import { handleRequest } from '@labo-sono/engine';
import { handleBenchConversion, isBenchConversionRequest } from './benchConversion';

addEventListener('message', (event: MessageEvent<unknown>) => {
  const request = event.data;
  postMessage(
    isBenchConversionRequest(request) ? handleBenchConversion(request) : handleRequest(request),
  );
});
