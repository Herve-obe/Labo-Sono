// Captures du lot L0, à 1280 × 720 et à 1920 × 1080 (PRD, section 11 : une fusion exige une capture
// Playwright aux deux tailles).
//
// Le lot L0 est validé : ses captures versionnées, dans docs/captures/L0/, sont une archive que ce
// parcours ne réécrit plus (D-046). La vue Plateau a changé depuis ; le parcours la photographie
// toujours et contrôle l'image, mais l'écrit dans le dossier de sortie de Playwright (voir
// support/screen.ts).
import { readFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';
import type { Page, TestInfo } from '@playwright/test';
import { captureFile } from './support/screen';

const LOT = 'L0';

// Largeur et hauteur d'une image PNG, lues dans son en-tête : 8 octets de signature, puis le bloc
// IHDR dont la largeur occupe les octets 16 à 19 et la hauteur les octets 20 à 23 (gros-boutiste).
function pngSize(file: Buffer): { width: number; height: number } {
  expect(file.subarray(0, 8).toString('hex')).toBe('89504e470d0a1a0a');
  return { width: file.readUInt32BE(16), height: file.readUInt32BE(20) };
}

// Taille attendue des captures : celle que porte le nom du projet (« 1280x720 », « 1920x1080 »).
function projectSize(testInfo: TestInfo): { width: number; height: number } {
  const match = /^(\d+)x(\d+)$/.exec(testInfo.project.name);
  if (match === null) {
    throw new Error(`nom de projet inattendu : ${testInfo.project.name}`);
  }
  return { width: Number(match[1]), height: Number(match[2]) };
}

// Ouvre la vue Plateau dans le thème voulu et attend que l'écran soit stable : moteur prêt,
// application disponible hors ligne, polices chargées.
async function showPlateau(page: Page, theme: 'light' | 'dark'): Promise<void> {
  await page.goto('./');
  await expect(page.getByTestId('view-plateau')).toBeVisible();
  await page.getByTestId('theme-select').selectOption(theme);
  await expect(page.locator('html')).toHaveAttribute('data-theme', theme);
  await expect(page.getByTestId('engine-status')).toHaveAttribute('data-state', 'ready');
  await expect(page.getByTestId('offline-status')).toHaveAttribute('data-state', 'ready', {
    timeout: 30_000,
  });
  // Pas de contour de focus ni de survol sur la capture.
  await page.evaluate(() => {
    if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
  });
  await page.mouse.move(0, 0);
  await page.evaluate(async () => {
    await document.fonts.ready;
  });
}

async function capture(page: Page, testInfo: TestInfo, name: string): Promise<Buffer> {
  const file = captureFile(testInfo, LOT, `${name}-${testInfo.project.name}.png`);
  await page.screenshot({ path: file, animations: 'disabled', caret: 'hide', scale: 'css' });
  return readFileSync(file);
}

test.describe('captures du lot L0', () => {
  test("la fenêtre a la taille annoncée par le projet, à l'échelle 1", async ({
    page,
  }, testInfo) => {
    await page.goto('./');
    const size = projectSize(testInfo);
    expect([
      { width: 1280, height: 720 },
      { width: 1920, height: 1080 },
    ]).toContainEqual(size);
    expect(page.viewportSize()).toEqual(size);
    expect(
      await page.evaluate(() => ({
        width: window.innerWidth,
        height: window.innerHeight,
        scale: window.devicePixelRatio,
      })),
    ).toEqual({ ...size, scale: 1 });
  });

  test('vue Plateau, thème clair', async ({ page }, testInfo) => {
    await showPlateau(page, 'light');
    const image = await capture(page, testInfo, 'plateau-clair');
    expect(pngSize(image)).toEqual(projectSize(testInfo));
  });

  test('vue Plateau, thème sombre', async ({ page }, testInfo) => {
    await showPlateau(page, 'dark');
    const image = await capture(page, testInfo, 'plateau-sombre');
    expect(pngSize(image)).toEqual(projectSize(testInfo));
  });

  test('les thèmes clair et sombre donnent deux images différentes', async ({ page }) => {
    await showPlateau(page, 'light');
    const light = await page.screenshot({ animations: 'disabled', caret: 'hide', scale: 'css' });
    await page.getByTestId('theme-select').selectOption('dark');
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
    await page.evaluate(() => {
      if (document.activeElement instanceof HTMLElement) {
        document.activeElement.blur();
      }
    });
    const dark = await page.screenshot({ animations: 'disabled', caret: 'hide', scale: 'css' });
    expect(light.equals(dark)).toBe(false);
  });
});
