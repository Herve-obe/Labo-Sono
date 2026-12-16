// Création du Worker du moteur, version PWA : script séparé, servi par le site.
// En construction locale (vite build --mode singlefile), ce module est remplacé par spawnWorker.local.ts.
export function spawnEngineWorker(): Worker {
  // L'adresse du script est calculée par Vite : elle suit le sous-dossier de déploiement.
  return new Worker(new URL('../worker/engine.worker.ts', import.meta.url), {
    type: 'module',
    name: 'labo-sono-engine',
  });
}
