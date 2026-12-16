// Version locale (fichier unique) : pas de service worker, pas d'installation. Le fichier est déjà
// sur le poste : il fonctionne sans Internet par nature.
import { useAppStore } from '../store/appStore';

export function watchOfflineAvailability(): void {
  useAppStore.getState().setOfflineState('local');
}
