// Erreur portée par une réponse « error » du moteur (contrat du lot L1, partie 2.9).
//
// Le client du Worker rompt ses promesses pour deux raisons : le moteur a répondu « error », ou la
// réponse n'est pas arrivée (Worker arrêté, réponse illisible ou inattendue). Cette classe marque
// la première. L'interface s'en sert pour dire d'où vient une erreur (partie 8, point 47).
export class EngineResponseError extends Error {
  override name = 'EngineResponseError';
}
