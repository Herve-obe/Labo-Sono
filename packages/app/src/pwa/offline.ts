// Disponibilité hors ligne : enregistre le service worker et suit son état pour la barre d'état.
//
// L'application est « disponible hors ligne » quand un service worker est actif (son cache est
// alors rempli : l'installation ne se termine qu'après la mise en cache) et qu'il contrôle la page.
import { registerSW } from 'virtual:pwa-register';
import { useAppStore } from '../store/appStore';

export function watchOfflineAvailability(): void {
  const { setOfflineState } = useAppStore.getState();

  if (!('serviceWorker' in navigator)) {
    setOfflineState('unsupported');
    return;
  }

  // Enregistrement et mise à jour automatique (module virtuel de vite-plugin-pwa). L'état de
  // départ est « pending » ; il le reste si l'enregistrement échoue : l'application fonctionne,
  // en ligne.
  registerSW({ immediate: true });

  const container = navigator.serviceWorker;
  const markReadyIfControlled = (): void => {
    if (container.controller !== null) {
      setOfflineState('ready');
    }
  };
  void container.ready.then(() => {
    markReadyIfControlled();
    // Première visite : le service worker prend le contrôle de la page juste après son activation.
    container.addEventListener('controllerchange', markReadyIfControlled);
  });
}
