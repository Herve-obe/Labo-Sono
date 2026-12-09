// Disponibilité hors ligne : enregistre le service worker et suit son état pour la barre d'état.
//
// L'application est « disponible hors ligne » quand SON service worker, celui dont la portée est le
// dossier de déploiement, est activé (son cache est alors rempli : l'installation ne se termine
// qu'après la mise en cache) et qu'il contrôle la page. Un contrôleur quelconque ne suffit pas :
// le service worker du site principal contrôle un court instant la page d'un aperçu de branche,
// sans rien mettre en cache pour elle (voir scope.ts).
import { registerSW } from 'virtual:pwa-register';
import { useAppStore } from '../store/appStore';
import { isOwnScope } from './scope';

export function watchOfflineAvailability(): void {
  const { setOfflineState } = useAppStore.getState();

  if (!('serviceWorker' in navigator)) {
    setOfflineState('unsupported');
    return;
  }

  // Sous « pnpm dev », le greffon de la PWA ne produit pas de service worker et son module
  // d'enregistrement ne fait rien : rien ne sera jamais mis en cache. On le dit tout de suite, au
  // lieu de laisser « préparation en cours » sans fin.
  if (import.meta.env.DEV) {
    setOfflineState('error');
    return;
  }

  const container = navigator.serviceWorker;

  // « ready » est définitif : un échec ultérieur (mise à jour qui ne s'installe pas) ne vide pas
  // le cache déjà en place.
  const fail = (): void => {
    if (useAppStore.getState().offline !== 'ready') {
      setOfflineState('error');
    }
  };

  // Suit l'enregistrement de l'application jusqu'à ce que son service worker contrôle la page.
  const follow = (registration: ServiceWorkerRegistration): void => {
    const update = (): void => {
      const workers = [registration.installing, registration.waiting, registration.active];
      const { active } = registration;
      const { controller } = container;
      if (
        active !== null &&
        active.state === 'activated' &&
        controller !== null &&
        controller.scriptURL === active.scriptURL
      ) {
        setOfflineState('ready');
        return;
      }
      // Installation ratée (un fichier à mettre en cache est introuvable, par exemple) : le
      // service worker est mis au rebut et il n'en reste aucun autre.
      if (workers.every((worker) => worker === null || worker.state === 'redundant')) {
        fail();
        return;
      }
      // Le même écouteur n'est jamais ajouté deux fois à un même service worker.
      for (const worker of workers) {
        worker?.addEventListener('statechange', update);
      }
    };
    registration.addEventListener('updatefound', update);
    // Première visite : le service worker prend le contrôle de la page pendant son activation.
    container.addEventListener('controllerchange', update);
    update();
  };

  const followIfOwn = (registration: ServiceWorkerRegistration | undefined): void => {
    if (
      registration !== undefined &&
      isOwnScope(registration.scope, import.meta.env.BASE_URL, location.origin)
    ) {
      follow(registration);
    } else {
      fail();
    }
  };

  // L'enregistrement a échoué (script introuvable, erreur du serveur, réseau coupé). Si un service
  // worker de l'application est déjà en place depuis une visite précédente, il continue de servir
  // le cache ; sinon, l'application ne fonctionne qu'en ligne et la barre d'état le dit.
  // getRegistration peut rendre un enregistrement de portée parente : followIfOwn l'écarte.
  const recoverOrFail = (): void => {
    container
      .getRegistration(import.meta.env.BASE_URL)
      .then(followIfOwn)
      .catch(fail);
  };

  // Enregistrement et mise à jour automatique (module virtuel de vite-plugin-pwa). L'état de
  // départ est « pending ». Les deux issues sont traitées : aucune promesse ne reste sans suite.
  registerSW({
    immediate: true,
    onRegisteredSW: (_scriptUrl, registration) => {
      if (registration === undefined) {
        recoverOrFail();
      } else {
        followIfOwn(registration);
      }
    },
    onRegisterError: recoverOrFail,
  });
}
