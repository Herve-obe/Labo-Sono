// Barre d'état, en bas : liaison avec le moteur et disponibilité hors ligne.
// Chaque état est écrit en toutes lettres ; la pastille ne fait que le doubler.
// La PWA y propose aussi le téléchargement de la version locale (un seul fichier HTML).
import { useAppStore } from '../store/appStore';
import type { EngineStatus, OfflineState } from '../store/appStore';
import './StatusBar.css';

function engineText(engine: EngineStatus): string {
  switch (engine.state) {
    case 'starting':
      return 'Moteur : démarrage en cours';
    case 'ready':
      return `Moteur ${engine.engineVersion} : prêt`;
    case 'error':
      return `Moteur : erreur. ${engine.message}`;
  }
}

const OFFLINE_TEXT: Record<OfflineState, string> = {
  pending: 'Hors ligne : préparation en cours',
  ready: 'Disponible hors ligne',
  unsupported: 'Hors ligne : impossible avec ce navigateur',
  error: "Hors ligne : indisponible. L'application a besoin du réseau pour s'ouvrir.",
  local: 'Version locale : fonctionne sans Internet',
};

// Adresse relative : elle suit le dossier de déploiement (site principal ou aperçu de branche).
const LOCAL_VERSION_PATH = 'telecharger/labo-sono.html';

export function StatusBar() {
  const engine = useAppStore((state) => state.engine);
  const offline = useAppStore((state) => state.offline);
  // Pas de lien dans la version locale (elle est déjà sur le poste), ni sous « pnpm dev », où le
  // fichier n'est pas construit.
  const offersLocalVersion = offline !== 'local' && !import.meta.env.DEV;

  return (
    <footer className="status-bar">
      <p className="status" role="status" data-testid="engine-status" data-state={engine.state}>
        {engineText(engine)}
      </p>
      <p className="status" role="status" data-testid="offline-status" data-state={offline}>
        {OFFLINE_TEXT[offline]}
      </p>
      {offersLocalVersion ? (
        <a
          className="status-link"
          href={LOCAL_VERSION_PATH}
          download="labo-sono.html"
          data-testid="download-local"
        >
          Télécharger la version locale
        </a>
      ) : null}
    </footer>
  );
}
