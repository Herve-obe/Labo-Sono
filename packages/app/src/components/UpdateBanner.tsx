// Mise à jour proposée (contrat du lot L2, partie 4.1) : une nouvelle version est prête, rien ne
// se recharge sans un clic. « Plus tard » ferme le bandeau ; la mise à jour est proposée de
// nouveau à la prochaine ouverture.
import { useAppStore } from '../store/appStore';
import './UpdateBanner.css';

export function UpdateBanner() {
  const update = useAppStore((state) => state.update);
  const applyUpdate = useAppStore((state) => state.applyUpdate);
  const dismissUpdate = useAppStore((state) => state.dismissUpdate);

  if (update !== 'available') {
    return null;
  }

  return (
    <div className="update-banner" data-testid="update-available" role="status">
      <p>Une nouvelle version de Labo Sono est prête. Ton plateau est sauvegardé.</p>
      <button
        type="button"
        className="button button-primary"
        data-testid="update-apply"
        onClick={applyUpdate}
      >
        Mettre à jour maintenant
      </button>
      <button type="button" className="button" data-testid="update-dismiss" onClick={dismissUpdate}>
        Plus tard
      </button>
    </div>
  );
}
