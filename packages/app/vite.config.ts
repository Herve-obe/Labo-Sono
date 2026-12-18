// Construction de l'interface (Vite) et de la PWA (service worker généré par Workbox).
//
// Le site vit sous un sous-dossier : /Labo-Sono/ pour la branche principale,
// /Labo-Sono/apercu/<branche>/ pour l'aperçu d'un lot. Ce sous-dossier est donné par la variable
// d'environnement LABO_BASE ; tous les chemins produits en découlent, aucun n'est écrit en dur.
//
// Deux constructions (contrat du lot L1, partie 4) :
// - « vite build » : la PWA, dans dist/ ;
// - « vite build --mode singlefile » : la version locale en un seul fichier, dans local/dist/
//   (voir vite.local.ts). « pnpm build » enchaîne les deux, puis copie le fichier dans
//   dist/telecharger/ : la copie vient après l'écriture du service worker, pour que le fichier
//   n'entre pas dans son cache.
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';
import { localConfig } from './vite.local.ts';

// Sous-dossier de déploiement, toujours encadré de barres obliques (« / » par défaut).
function deploymentBase(): string {
  const raw = (process.env.LABO_BASE ?? '').trim();
  const path = raw.replace(/^\/+|\/+$/g, '');
  return path === '' ? '/' : `/${path}/`;
}

const pwaConfig = defineConfig({
  base: deploymentBase(),
  plugins: [
    react(),
    VitePWA({
      strategies: 'generateSW',
      // Mise à jour proposée, jamais imposée (contrat du lot L2, partie 4.1) : un nouveau service
      // worker s'installe puis attend le clic sur « Mettre à jour maintenant ». L'enregistrement
      // et le bandeau sont faits par l'application (src/pwa/offline.ts).
      registerType: 'prompt',
      // Les icônes sont déjà couvertes par globPatterns : pas de seconde inscription au cache.
      includeManifestIcons: false,
      manifest: {
        name: 'Labo Sono',
        short_name: 'Labo Sono',
        description:
          "Simulateur pédagogique de sonorisation : installation, câblage, routage et réglages, du micro à l'enceinte.",
        lang: 'fr',
        display: 'standalone',
        // Chemins relatifs à l'adresse du manifeste, donc au sous-dossier de déploiement.
        start_url: './',
        scope: './',
        // Fond sombre de la palette (variable --bg du thème sombre), comme le fond de l'icône.
        theme_color: '#10141A',
        background_color: '#10141A',
        icons: [
          { src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
          { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
          {
            src: 'icons/icon-maskable-512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'maskable',
          },
        ],
      },
      workbox: {
        // Tout ce que l'application charge est mis en cache : page, scripts (dont le Worker du
        // moteur), styles, polices, icônes. Le manifeste est ajouté par le greffon.
        globPatterns: ['**/*.{html,js,css,woff2,svg,png}'],
        // Pas de page de repli : le service worker de la racine ne répond pas pour les adresses
        // des aperçus (apercu/<branche>/), qui ont chacun le leur.
        navigateFallback: null,
        cleanupOutdatedCaches: true,
        // Le service worker prend le contrôle de la page dès sa première activation : la
        // première visite est disponible hors ligne sans rechargement. Une version suivante,
        // elle, attend (skipWaiting reste désactivé).
        clientsClaim: true,
        skipWaiting: false,
      },
    }),
  ],
  // Le Worker du moteur est un module, comme le reste de l'application.
  worker: { format: 'es' },
  build: { target: 'es2022' },
});

// « vite build --mode singlefile » : version locale en un seul fichier (voir vite.local.ts).
export default defineConfig(({ mode }) => (mode === 'singlefile' ? localConfig() : pwaConfig));
