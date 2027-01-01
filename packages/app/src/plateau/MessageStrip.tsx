// Bandeau sous le plan : le refus du dernier geste, avec son motif, ou à défaut une aide courte.
// Sa place est réservée : un message qui apparaît ne déplace pas le plan et ne le recouvre pas.
import { dismissToast, usePlateauStore } from './store';

export function MessageStrip() {
  const toast = usePlateauStore((state) => state.toast);
  const pending = usePlateauStore((state) => state.pending);
  const saveFailed = usePlateauStore((state) => state.saveState === 'failed');

  if (toast !== null) {
    return (
      <div className="message-strip message-strip-refusal">
        <span className="message-kind" aria-hidden="true">
          Refusé
        </span>
        <p data-testid="toast" data-code={toast.code} role="status">
          {toast.message}
        </p>
        <button type="button" className="button" data-testid="toast-close" onClick={dismissToast}>
          Fermer
        </button>
      </div>
    );
  }

  // La sauvegarde locale a échoué, et son message a été fermé ou remplacé : le bandeau le rappelle
  // tant qu'aucune écriture n'a abouti, pour que l'échec ne passe pas inaperçu.
  if (saveFailed) {
    return (
      <div className="message-strip">
        <p className="quiet" data-testid="save-failed-note">
          Sauvegarde dans ce navigateur impossible : exporte ton plateau pour le garder.
        </p>
      </div>
    );
  }

  return (
    <div className="message-strip">
      <p className="quiet">
        {pending === null
          ? 'Glisse un élément de la palette sur le plan. Clique un port, puis un autre, pour tirer un câble.'
          : "Câble en cours : clique le port d'arrivée. Échap ou un clic dans le vide l'annule."}
      </p>
    </div>
  );
}
