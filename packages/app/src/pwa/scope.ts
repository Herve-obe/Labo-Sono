// Portée du service worker : dit si une portée est exactement le dossier de déploiement de
// l'application.
//
// Cas réel : le site principal /Labo-Sono/ est installé, puis on ouvre l'aperçu
// /Labo-Sono/apercu/<branche>/. À la première visite, la page d'aperçu est contrôlée un court
// instant par le service worker du site principal, qui ne met rien en cache pour elle. Ce service
// worker n'est pas le sien : il ne rend pas l'aperçu disponible hors ligne.
//
// Module pur : ni DOM, ni magasin, ni import.meta. Il est testé par Vitest en environnement node.

// Chemin d'un dossier, toujours terminé par une barre : « /Labo-Sono » vaut « /Labo-Sono/ ».
function directoryPath(pathname: string): string {
  return pathname.endsWith('/') ? pathname : `${pathname}/`;
}

// registrationScope : ServiceWorkerRegistration.scope, adresse absolue ;
// baseUrl : import.meta.env.BASE_URL, chemin absolu sur le site (« /Labo-Sono/ ») ;
// origin : location.origin, sans barre finale (« https://labo.example »).
// Deux portées sont la même si elles ont la même origine (protocole, hôte, port) et le même
// chemin, casse comprise. Une portée vide ou illisible donne « non », sans exception.
export function isOwnScope(registrationScope: string, baseUrl: string, origin: string): boolean {
  let scope: URL;
  let base: URL;
  try {
    scope = new URL(registrationScope);
    base = new URL(baseUrl, `${origin}/`);
  } catch {
    return false;
  }
  return (
    scope.origin === base.origin && directoryPath(scope.pathname) === directoryPath(base.pathname)
  );
}
