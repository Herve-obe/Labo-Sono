// Création du Worker du moteur, version locale (fichier unique ouvert par file://).
// Un Worker ne peut pas être chargé depuis une adresse file:// : son script est intégré au script
// principal par Vite (suffixe ?worker&inline) et démarré depuis un Blob.
import EngineWorker from '../worker/engine.worker.ts?worker&inline';

export function spawnEngineWorker(): Worker {
  return new EngineWorker({ name: 'labo-sono-engine' });
}
