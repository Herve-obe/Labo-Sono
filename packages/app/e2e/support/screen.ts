// Outils communs aux parcours : lecture d'un texte affiché, taille de la fenêtre, captures.
//
// Repris du support du banc d'essai du lot L1, retiré au lot L2 (D-025) : ces fonctions ne
// dépendaient pas du banc et servent toujours aux captures vivantes (D-038).
import { mkdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { expect } from '@playwright/test';
import type { Page, TestInfo } from '@playwright/test';

// Racine du dépôt : ce fichier est dans packages/app/e2e/support.
export const REPO_DIR = path.resolve(import.meta.dirname, '../../../..');

// Tolérance des niveaux (PRD, section 11, lot L1).
export const TOLERANCE_DB = 0.1;

// Dossier des captures d'un lot : docs/captures/<lot>/.
export function capturesDir(lot: string): string {
  return path.join(REPO_DIR, 'docs/captures', lot);
}

// Lots validés par Hervé : leurs captures versionnées sont une archive, un parcours ne les réécrit
// plus (D-046). Un lot s'ajoute à cette liste quand il est validé.
export const FROZEN_LOTS: readonly string[] = ['L0', 'L1'];

// Fichier où un parcours écrit une capture, dossier créé.
// - Lot en cours : docs/captures/<lot>/, versionné.
// - Lot gelé : captures/<lot>/ dans le dossier de sortie de Playwright (test-results), qui n'est
//   pas versionné. Le parcours garde ses contrôles sur l'image ; l'archive reste telle que validée.
export function captureFile(testInfo: TestInfo, lot: string, fileName: string): string {
  const dir = FROZEN_LOTS.includes(lot)
    ? path.join(testInfo.project.outputDir, 'captures', lot)
    : capturesDir(lot);
  mkdirSync(dir, { recursive: true });
  return path.join(dir, fileName);
}

// Texte affiché, ramené à des caractères simples : le signe moins typographique (U+2212) devient
// un tiret, les espaces insécables (U+00A0, U+202F) deviennent des espaces.
export function plain(text: string): string {
  return text
    .replace(/\u2212/g, '-')
    .replace(/[\u00a0\u202f]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export interface DisplayedValue {
  sign: '+' | '-' | '';
  decimals: number;
  value: number;
  unit: string;
}

// Valeurs écrites à la française dans un texte : « -51,77 dBu », « +4,0 dBu », « -12 dBFS ».
export function displayedValues(text: string): DisplayedValue[] {
  const pattern = /([+-]?)(\d+)(?:,(\d+))? ?(dBFS|dBu|dBV|dB)(?![A-Za-z])/g;
  return [...plain(text).matchAll(pattern)].map((match) => {
    const sign = (match[1] ?? '') as DisplayedValue['sign'];
    const fraction = match[3] ?? '';
    const magnitude = Number(`${match[2] ?? ''}.${fraction === '' ? '0' : fraction}`);
    return {
      sign,
      decimals: fraction.length,
      value: sign === '-' ? -magnitude : magnitude,
      unit: match[4] ?? '',
    };
  });
}

// Taille attendue des captures : celle que porte le nom du projet (« 1280x720 », « 1920x1080 »).
export function projectSize(testInfo: TestInfo): { width: number; height: number } {
  const match = /^(\d+)x(\d+)$/.exec(testInfo.project.name);
  if (match === null) {
    throw new Error(`nom de projet inattendu : ${testInfo.project.name}`);
  }
  return { width: Number(match[1]), height: Number(match[2]) };
}

// Largeur et hauteur d'une image PNG, lues dans son en-tête (bloc IHDR, gros-boutiste).
export function pngSize(file: Buffer): { width: number; height: number } {
  expect(file.subarray(0, 8).toString('hex')).toBe('89504e470d0a1a0a');
  return { width: file.readUInt32BE(16), height: file.readUInt32BE(20) };
}

// Retire le focus et le survol, attend les polices, puis fait retracer la page : l'écran est alors
// stable pour une capture, et la capture est reproductible à l'octet (D-038 ; contrat du lot L2,
// partie 5, point 6).
//
// Cacher puis montrer le corps de la page fait retracer une seule fois, à l'état final, les
// calques composés de Chromium : la capture ne dépend alors d'aucun tracé intermédiaire.
export async function settle(page: Page): Promise<void> {
  await page.evaluate(() => {
    if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
  });
  await page.mouse.move(0, 0);
  await page.evaluate(async () => {
    await document.fonts.ready;
  });
  await page.evaluate(async () => {
    // Deux images : la première prend en compte le changement, la seconde suit son tracé.
    const twoFrames = (): Promise<void> =>
      new Promise((resolve) => {
        requestAnimationFrame(() => {
          requestAnimationFrame(() => {
            resolve();
          });
        });
      });
    const { style } = document.body;
    const previous = style.display;
    style.display = 'none';
    await twoFrames();
    style.display = previous;
    await twoFrames();
  });
}

// Image de la fenêtre, à l'échelle 1, sans l'écrire sur le disque.
export async function snapshot(page: Page): Promise<Buffer> {
  return page.screenshot({ animations: 'disabled', caret: 'hide', scale: 'css' });
}

// Capture de la fenêtre, à l'échelle 1, rangée dans le dossier du lot (voir captureFile) sous le
// nom « <nom>-<projet>.png ».
export async function capture(
  page: Page,
  testInfo: TestInfo,
  lot: string,
  name: string,
): Promise<Buffer> {
  const file = captureFile(testInfo, lot, `${name}-${testInfo.project.name}.png`);
  await page.screenshot({ path: file, animations: 'disabled', caret: 'hide', scale: 'css' });
  return readFileSync(file);
}
