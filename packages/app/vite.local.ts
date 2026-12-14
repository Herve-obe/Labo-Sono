// Construction « locale » : un seul fichier labo-sono.html, ouvert par double-clic (file://), sans
// serveur ni Internet (contrat du lot L1, partie 4 ; D-020, D-026). Lancée par
// « vite build --mode singlefile » (Vite refuse le nom de mode « local »).
//
// Différences avec la construction PWA :
// - pas de vite-plugin-pwa (ni service worker, ni manifeste) ;
// - deux modules remplacés par leur variante .local.ts (Worker intégré, état « version locale ») ;
// - polices intégrées à la feuille de style en base64 ; style, script et icône intégrés à la page.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import react from '@vitejs/plugin-react';
import type { Plugin, UserConfig } from 'vite';

const LOCAL_FILE_NAME = 'labo-sono.html';

// Modules remplacés en construction locale : chemin d'import tel qu'écrit dans le code, variante.
const LOCAL_VARIANTS: { find: RegExp; replacement: string }[] = [
  { find: /^\.\/spawnWorker$/, replacement: './spawnWorker.local' },
  { find: /^\.\/pwa\/offline$/, replacement: './pwa/offline.local' },
];

// Rassemble la page, le script, la feuille de style et l'icône en un seul fichier.
function singleFile(): Plugin {
  return {
    name: 'labo-sono:single-file',
    apply: 'build',
    enforce: 'post',
    generateBundle: {
      // Après les greffons de Vite : ils finissent d'écrire le script pendant cette même étape
      // (appels des imports dynamiques), et il doit être complet avant d'entrer dans la page.
      order: 'post',
      handler(_options, bundle) {
        const html = Object.values(bundle).find(
          (file) => file.type === 'asset' && file.fileName.endsWith('.html'),
        );
        if (html === undefined || html.type !== 'asset') {
          throw new Error('Page HTML absente de la construction.');
        }
        let page = String(html.source);

        for (const [key, file] of Object.entries(bundle)) {
          if (file === html) {
            continue;
          }
          const name = file.fileName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
          if (file.type === 'chunk') {
            // Marqueur que Vite remplace en fin de construction : s'il est encore là, un import
            // dynamique du script ne fonctionnerait pas.
            if (file.code.includes('__VITE_PRELOAD__')) {
              throw new Error(`Script incomplet (import dynamique) : ${file.fileName}`);
            }
            // « </script » ne doit jamais apparaître dans un script intégré à la page.
            const code = file.code.replace(/<\/script/gi, '<\\/script').replace(/<!--/g, '<\\!--');
            const tag = new RegExp(`<script\\b[^>]*\\bsrc="[^"]*${name}"[^>]*></script>`);
            if (!tag.test(page)) {
              throw new Error(`Script non référencé par la page : ${file.fileName}`);
            }
            page = page.replace(tag, () => `<script type="module">\n${code}\n</script>`);
          } else if (file.fileName.endsWith('.css')) {
            const css = String(file.source).replace(/<\/style/gi, '<\\/style');
            const tag = new RegExp(`<link\\b[^>]*\\bhref="[^"]*${name}"[^>]*>`);
            if (!tag.test(page)) {
              throw new Error(`Feuille de style non référencée par la page : ${file.fileName}`);
            }
            page = page.replace(tag, () => `<style>\n${css}\n</style>`);
          } else {
            throw new Error(`Fichier non intégré à la page : ${file.fileName}`);
          }
          delete bundle[key];
        }

        // Icône de l'onglet : le SVG est intégré ; les icônes PNG (installation) n'ont plus
        // d'usage.
        const icon = readFileSync(
          fileURLToPath(new URL('./public/icons/icon.svg', import.meta.url)),
        );
        page = page
          .replace(
            /<link rel="icon" href="[^"]*icon\.svg"[^>]*>/,
            () =>
              `<link rel="icon" type="image/svg+xml" href="data:image/svg+xml;base64,${icon.toString('base64')}" />`,
          )
          .replace(/\s*<link rel="(?:icon|apple-touch-icon)" href="\.[^"]*\.png"[^>]*>/g, '');

        // Garde-fou : plus aucune adresse de fichier voisin dans la page.
        const leftovers = page.match(/(?:src|href)="\.{0,2}\/[^"]*"/g);
        if (leftovers !== null) {
          throw new Error(`Références restantes vers des fichiers : ${leftovers.join(', ')}`);
        }

        html.fileName = LOCAL_FILE_NAME;
        html.source = page;
      },
    },
  };
}

export function localConfig(): UserConfig {
  return {
    base: './',
    plugins: [react(), singleFile()],
    resolve: { alias: LOCAL_VARIANTS },
    // Worker classique, démarré depuis un Blob par l'import « ?worker&inline ».
    worker: { format: 'iife' },
    build: {
      target: 'es2022',
      // Sous un dossier « dist » : déjà ignoré par Git, ESLint et Prettier.
      outDir: 'local/dist',
      // Tout fichier importé (polices) est intégré en base64, quelle que soit sa taille.
      assetsInlineLimit: () => true,
      cssCodeSplit: false,
      modulePreload: false,
      // Le dossier public (icônes, robots.txt) n'est pas copié : un seul fichier en sortie.
      copyPublicDir: false,
      // Un seul script : les imports dynamiques (banc d'essai) y sont intégrés.
      rolldownOptions: { output: { codeSplitting: false } },
    },
  };
}
