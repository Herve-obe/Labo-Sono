// Génère les icônes PNG de l'application à partir des deux sources SVG de public/icons/.
//
// Lancement : pnpm icons (à la racine du dépôt). Le rendu est fait par le Chromium de Playwright,
// déjà installé pour les parcours de test. Les PNG produits sont versés au dépôt : ce script ne
// tourne que si le dessin change.
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { chromium } from '@playwright/test';

const ICONS_DIR = path.resolve(import.meta.dirname, '../public/icons');

// icon.svg : coins arrondis sur fond transparent. icon-maskable.svg : fond plein cadre, pour les
// systèmes qui découpent eux-mêmes l'icône (Android, iOS).
const TARGETS = [
  { source: 'icon.svg', file: 'icon-192.png', size: 192 },
  { source: 'icon.svg', file: 'icon-512.png', size: 512 },
  { source: 'icon.svg', file: 'favicon-32.png', size: 32 },
  { source: 'icon-maskable.svg', file: 'icon-maskable-512.png', size: 512 },
  { source: 'icon-maskable.svg', file: 'apple-touch-icon.png', size: 180 },
];

const browser = await chromium.launch();
try {
  const page = await browser.newPage({ deviceScaleFactor: 1 });
  for (const { source, file, size } of TARGETS) {
    const svg = await readFile(path.join(ICONS_DIR, source), 'utf8');
    await page.setViewportSize({ width: size, height: size });
    await page.setContent(
      `<!doctype html><style>html,body{margin:0;background:transparent}` +
        `svg{display:block;width:${size}px;height:${size}px}</style>${svg}`,
    );
    await page.screenshot({
      path: path.join(ICONS_DIR, file),
      omitBackground: true,
      clip: { x: 0, y: 0, width: size, height: size },
    });
    console.log(`${file} : ${size} × ${size}, depuis ${source}`);
  }
} finally {
  await browser.close();
}
