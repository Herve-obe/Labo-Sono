// Copie la version locale (un seul fichier HTML) dans le site construit, sous
// telecharger/labo-sono.html, où la PWA la propose en téléchargement (contrat du lot L1, partie 4).
//
// À lancer après « vite build » : le service worker est alors déjà écrit, et le fichier n'entre
// pas dans son cache. Le script le vérifie et échoue si ce n'est pas le cas.
import { copyFileSync, existsSync, mkdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';

const APP_DIR = path.resolve(import.meta.dirname, '..');
const SOURCE = path.join(APP_DIR, 'local/dist/labo-sono.html');
const SITE_DIR = path.join(APP_DIR, 'dist');
const TARGET_PATH = 'telecharger/labo-sono.html';
const TARGET = path.join(SITE_DIR, TARGET_PATH);
const SERVICE_WORKER = path.join(SITE_DIR, 'sw.js');

function fail(message) {
  console.error(message);
  process.exit(1);
}

if (!existsSync(SOURCE)) {
  fail(`Version locale absente : ${SOURCE}. Lance « pnpm build:local » d'abord.`);
}
if (!existsSync(SERVICE_WORKER)) {
  fail(`Site absent : ${SERVICE_WORKER}. Lance « pnpm build:pwa » d'abord.`);
}
// Le manifeste de précache est écrit dans le script du service worker.
const serviceWorker = readFileSync(SERVICE_WORKER, 'utf8');
if (serviceWorker.includes('telecharger') || serviceWorker.includes('labo-sono.html')) {
  fail(
    'La version locale est citée par le service worker : elle ne doit pas entrer dans son cache.',
  );
}

mkdirSync(path.dirname(TARGET), { recursive: true });
copyFileSync(SOURCE, TARGET);
console.log(`Version locale copiée : dist/${TARGET_PATH} (${statSync(TARGET).size} octets)`);
