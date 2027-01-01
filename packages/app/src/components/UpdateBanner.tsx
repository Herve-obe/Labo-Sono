// Mise à jour proposée (contrat du lot L2, partie 4.1) : une nouvelle version est prête, rien ne
// se recharge sans un clic. « Plus tard » ferme le bandeau ; la mise à jour est proposée de
// nouveau à la prochaine ouverture.
import { usePlateauStore } from '../plateau/store';
import type { SaveState } from '../plateau/storage';
import { useAppStore } from '../store/appStore';
import './UpdateBanner.css';

// Ce que le bandeau dit du plateau suit l'état de la sauvegarde (contrat du lot L2, partie 9.3,
// point 15) : il n'affirme la sauvegarde que si elle est faite.
const SAVE_TEXT: Record<SaveState, string> = {
  saved: 'Ton plateau est sauvegardé.',
  pending: "L'enregistrement de ton plateau est en cours : exporte-le avant de mettre à jour.",
  failed:
    "Ton plateau n'a pas pu être enregistré dans ce navigateur : exporte-le avant de mettre à jour.",
};

export function UpdateBanner() {
  const update = useAppStore((state) => state.update);
  const applyUpdate = useAppStore((state) => state.applyUpdate);
  const dismissUpdate = useAppStore((state) => state.dismissUpdate);
  const saveState = usePlateauStore((state) => state.saveState);
  // Sans session ouverte, il n'y a pas de plateau : le bandeau n'en dit rien.
  const hasPlateau = usePlateauStore((state) => state.document !== null);

  if (update !== 'available') {
    return null;
  }

  return (
    <div className="update-banner" data-testid="update-available" role="status">
      <p>
        Une nouvelle version de Labo Sono est prête.{hasPlateau ? ` ${SAVE_TEXT[saveState]}` : ''}
      </p>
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
