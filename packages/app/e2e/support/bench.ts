// Outils communs aux parcours du lot L1 : banc d'essai du moteur et captures.
//
// Le banc d'essai (D-025) est décrit par le contrat du lot L1, partie 4 et partie 7 (points 21 et
// 22) : identifiants de test « bench-open », « bench-close », « bench », « bench-summary »,
// « bench-case-<n> » et ses quatre cellules (« -expected », « -computed », « -delta »,
// « -verdict »).
// Les valeurs attendues sont lues dans le cahier validé par Hervé
// (docs/lots/L1-cas-de-reference.json), jamais dans le code de l'application.
import { mkdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { expect } from '@playwright/test';
import type { Page, TestInfo } from '@playwright/test';

// Racine du dépôt : ce fichier est dans packages/app/e2e/support.
const REPO_DIR = path.resolve(import.meta.dirname, '../../../..');
export const CAPTURES_DIR = path.join(REPO_DIR, 'docs/captures/L1');

export const BENCH_BUTTON_NAME = "Banc d'essai du moteur (provisoire)";
export const BENCH_SUMMARY_TEXT = '50 cas sur 50 retrouvés à 0,1 dB près';

// Tolérance du lot L1 (PRD, section 11).
export const TOLERANCE_DB = 0.1;

export interface NotebookResult {
  label: string;
  value: number;
  unit: 'dBu' | 'dBV' | 'dBFS' | 'dB';
}
export interface NotebookCase {
  id: number;
  title: string;
  results: NotebookResult[];
}

// Les 50 cas du cahier : numéro, intitulé, résultats attendus.
export const NOTEBOOK_CASES: NotebookCase[] = (
  JSON.parse(readFileSync(path.join(REPO_DIR, 'docs/lots/L1-cas-de-reference.json'), 'utf8')) as {
    cases: NotebookCase[];
  }
).cases;

export const CASE_IDS = Array.from({ length: 50 }, (_unused, index) => index + 1);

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

// Valeurs écrites à la française dans un texte : « -51,77 dBu », « +4,01 dBu », « 52,59 dB ».
export function displayedValues(text: string): DisplayedValue[] {
  const pattern = /([+-]?)(\d+),(\d+) ?(dBFS|dBu|dBV|dB)(?![A-Za-z])/g;
  return [...plain(text).matchAll(pattern)].map((match) => {
    const sign = (match[1] ?? '') as DisplayedValue['sign'];
    const magnitude = Number(`${match[2] ?? ''}.${match[3] ?? ''}`);
    return {
      sign,
      decimals: (match[3] ?? '').length,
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
// stable pour une capture, et la capture est reproductible à l'octet (partie 8, point 49).
//
// Pourquoi retracer. Le banc change de géométrie pendant qu'il se remplit : la ligne « Calcul en
// cours » du bilan disparaît (le cadre du tableau remonte de 1,16 px) et les colonnes se déplacent
// quand les valeurs remplacent « Calcul en cours ». Chromium garde le tracé des calques composés
// (coin arrondi du cadre défilant, en-têtes collants du tableau) à la position, au sous-pixel près,
// qu'ils avaient à leur premier tracé. L'image finale dépendait donc de l'état intermédiaire tracé
// en premier, qui varie d'un passage à l'autre : 4 pixels dans le coin du cadre, 290 dans le mot
// « Calculé » de l'en-tête. Cacher le corps de la page le temps d'une image, puis le montrer,
// détruit ces calques : ils sont retracés une seule fois, à la géométrie finale.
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

// Capture de la fenêtre, à l'échelle 1, rangée dans docs/captures/L1/.
export async function capture(page: Page, testInfo: TestInfo, name: string): Promise<Buffer> {
  mkdirSync(CAPTURES_DIR, { recursive: true });
  const file = path.join(CAPTURES_DIR, `${name}-${testInfo.project.name}.png`);
  await page.screenshot({ path: file, animations: 'disabled', caret: 'hide', scale: 'css' });
  return readFileSync(file);
}

// Ouvre le banc d'essai depuis la vue Plateau, à la souris.
export async function openBench(page: Page): Promise<void> {
  await expect(page.getByTestId('view-plateau')).toBeVisible();
  await expect(page.getByTestId('engine-status')).toHaveAttribute('data-state', 'ready');
  // Le bouton est attendu avant le clic : s'il manque, l'échec est immédiat et dit pourquoi.
  const button = page.getByTestId('bench-open');
  await expect(button).toBeVisible();
  await button.click();
  await expect(page.getByTestId('bench')).toBeVisible();
}

// Attend que les 50 lignes soient passées à « pass » et que le bilan annonce 50 sur 50.
export async function expectAllCasesPass(page: Page): Promise<void> {
  const rows = page.locator('[data-testid^="bench-case-"][data-status]');
  await expect(rows).toHaveCount(50);
  await expect(page.locator('[data-testid^="bench-case-"][data-status="pass"]')).toHaveCount(50);
  for (const id of CASE_IDS) {
    await expect(page.getByTestId(`bench-case-${id}`)).toHaveAttribute('data-status', 'pass');
  }
  const summary = page.getByTestId('bench-summary');
  await expect(summary).toHaveAttribute('data-passed', '50');
  await expect(summary).toContainText(BENCH_SUMMARY_TEXT);
}
