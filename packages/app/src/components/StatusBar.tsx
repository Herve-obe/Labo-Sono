// Barre d'état, en bas : liaison avec le moteur et disponibilité hors ligne.
// Chaque état est écrit en toutes lettres ; la pastille ne fait que le doubler.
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
};

export function StatusBar() {
  const engine = useAppStore((state) => state.engine);
  const offline = useAppStore((state) => state.offline);

  return (
    <footer className="status-bar">
      <p className="status" role="status" data-testid="engine-status" data-state={engine.state}>
        {engineText(engine)}
      </p>
      <p className="status" role="status" data-testid="offline-status" data-state={offline}>
        {OFFLINE_TEXT[offline]}
      </p>
    </footer>
  );
}
