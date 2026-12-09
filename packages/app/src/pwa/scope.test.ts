// Portée du service worker (réserve R1 de la relecture du lot L0).
//
// L'état « Disponible hors ligne » ne doit être annoncé que si le service worker en place est celui
// de l'application, c'est-à-dire si sa portée est exactement le dossier de déploiement
// (import.meta.env.BASE_URL, résolue sur l'origine de la page). Cas réel : le site principal
// /Labo-Sono/ est installé, puis on ouvre l'aperçu /Labo-Sono/apercu/lot-L0-socle/ ; la page est
// alors contrôlée par /Labo-Sono/sw.js, qui ne sert rien pour apercu/ (workbox : pas de page de
// repli). Ce service worker n'est pas le sien.
//
// Contrat demandé à l'agent interface : packages/app/src/pwa/scope.ts exporte la fonction pure
//   isOwnScope(registrationScope: string, baseUrl: string, origin: string): boolean
//     registrationScope : ServiceWorkerRegistration.scope, adresse absolue ;
//     baseUrl           : import.meta.env.BASE_URL, chemin absolu sur le site (« /Labo-Sono/ ») ;
//     origin            : window.location.origin, sans barre finale (« https://labo.example »).
// Le module ne touche ni au DOM, ni au magasin, ni à import.meta : il est exécuté ici par Vitest en
// environnement node, et compilé sans la bibliothèque DOM (tsconfig.tests.json).
//
// Les valeurs attendues viennent de la définition d'une portée (norme Service Workers) : une portée
// est une adresse ; deux portées sont la même si elles ont la même origine (protocole, hôte, port)
// et le même chemin, casse comprise.
import { describe, expect, it } from 'vitest';
import { isOwnScope } from './scope';

const ORIGIN = 'https://labo.example';
// Dossiers de déploiement du projet (vite.config.ts, variable LABO_BASE).
const MAIN_BASE = '/Labo-Sono/';
const PREVIEW_BASE = '/Labo-Sono/apercu/lot-L0-socle/';

describe('isOwnScope : portée identique', () => {
  it('reconnaît la portée du site principal', () => {
    expect(isOwnScope('https://labo.example/Labo-Sono/', MAIN_BASE, ORIGIN)).toBe(true);
  });

  it("reconnaît la portée d'un aperçu de branche", () => {
    expect(
      isOwnScope('https://labo.example/Labo-Sono/apercu/lot-L0-socle/', PREVIEW_BASE, ORIGIN),
    ).toBe(true);
  });

  it("reconnaît la portée d'un site servi à la racine du domaine", () => {
    expect(isOwnScope('https://labo.example/', '/', ORIGIN)).toBe(true);
  });

  it('reconnaît la portée du serveur de test local, avec son port', () => {
    expect(isOwnScope('http://localhost:4173/Labo-Sono/', MAIN_BASE, 'http://localhost:4173')).toBe(
      true,
    );
  });
});

describe('isOwnScope : portée parente ou fille', () => {
  it("refuse le service worker du site principal quand l'application est un aperçu (cas de la réserve R1)", () => {
    expect(isOwnScope('https://labo.example/Labo-Sono/', PREVIEW_BASE, ORIGIN)).toBe(false);
  });

  it("refuse un service worker placé à la racine du domaine quand l'application vit dans un sous-dossier", () => {
    expect(isOwnScope('https://labo.example/', MAIN_BASE, ORIGIN)).toBe(false);
    expect(isOwnScope('https://labo.example/', PREVIEW_BASE, ORIGIN)).toBe(false);
  });

  it("refuse un dossier intermédiaire entre le site principal et l'aperçu", () => {
    expect(isOwnScope('https://labo.example/Labo-Sono/apercu/', PREVIEW_BASE, ORIGIN)).toBe(false);
  });

  it("refuse le service worker d'un aperçu quand l'application est le site principal", () => {
    expect(
      isOwnScope('https://labo.example/Labo-Sono/apercu/lot-L0-socle/', MAIN_BASE, ORIGIN),
    ).toBe(false);
  });
});

describe('isOwnScope : portée sœur', () => {
  it("refuse le service worker d'un autre aperçu", () => {
    expect(
      isOwnScope('https://labo.example/Labo-Sono/apercu/lot-L1-moteur/', PREVIEW_BASE, ORIGIN),
    ).toBe(false);
  });

  it('refuse un dossier dont le nom commence comme celui du dossier de déploiement', () => {
    // Une comparaison par préfixe de chaîne accepterait ces deux portées à tort.
    expect(isOwnScope('https://labo.example/Labo-Sono-2/', MAIN_BASE, ORIGIN)).toBe(false);
    expect(
      isOwnScope('https://labo.example/Labo-Sono/apercu/lot-L0-socle-bis/', PREVIEW_BASE, ORIGIN),
    ).toBe(false);
  });

  it('distingue les majuscules des minuscules dans le chemin', () => {
    // Les chemins d'une adresse sont sensibles à la casse (GitHub Pages aussi).
    expect(isOwnScope('https://labo.example/labo-sono/', MAIN_BASE, ORIGIN)).toBe(false);
  });
});

describe('isOwnScope : barre finale', () => {
  it('accepte un dossier de déploiement écrit sans barre finale', () => {
    // « /Labo-Sono » et « /Labo-Sono/ » désignent le même dossier.
    expect(isOwnScope('https://labo.example/Labo-Sono/', '/Labo-Sono', ORIGIN)).toBe(true);
    expect(
      isOwnScope(
        'https://labo.example/Labo-Sono/apercu/lot-L0-socle/',
        '/Labo-Sono/apercu/lot-L0-socle',
        ORIGIN,
      ),
    ).toBe(true);
  });

  it('accepte une portée écrite sans barre finale', () => {
    expect(isOwnScope('https://labo.example/Labo-Sono', MAIN_BASE, ORIGIN)).toBe(true);
  });

  it('la barre finale ne rend pas identiques deux dossiers différents', () => {
    expect(isOwnScope('https://labo.example/Labo-Sono', PREVIEW_BASE, ORIGIN)).toBe(false);
    expect(isOwnScope('https://labo.example/Labo-Sono/', '/Labo-Sono/apercu', ORIGIN)).toBe(false);
    expect(isOwnScope('https://labo.example/Labo-Sono-2', '/Labo-Sono', ORIGIN)).toBe(false);
  });
});

describe('isOwnScope : origine différente', () => {
  it('refuse le même chemin sur un autre hôte', () => {
    expect(isOwnScope('https://autre.example/Labo-Sono/', MAIN_BASE, ORIGIN)).toBe(false);
  });

  it('refuse le même chemin sur un autre port', () => {
    expect(isOwnScope('http://localhost:5173/Labo-Sono/', MAIN_BASE, 'http://localhost:4173')).toBe(
      false,
    );
  });

  it('refuse le même chemin sous un autre protocole', () => {
    expect(isOwnScope('http://labo.example/Labo-Sono/', MAIN_BASE, ORIGIN)).toBe(false);
  });
});

describe('isOwnScope : portée illisible', () => {
  it("répond non, sans lever d'exception, pour une portée vide ou qui n'est pas une adresse", () => {
    expect(isOwnScope('', MAIN_BASE, ORIGIN)).toBe(false);
    expect(isOwnScope('pas une adresse', MAIN_BASE, ORIGIN)).toBe(false);
  });
});
