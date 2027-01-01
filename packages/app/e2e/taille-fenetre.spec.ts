// Résolution minimale de 1280 × 720 pixels CSS (PRD, section 9) et mise en page à cette taille.
// Chaque test fixe lui-même la taille de la fenêtre : ce fichier ne tourne que dans le projet
// 1280x720 (voir playwright.config.ts).
import { readFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import { captureFile } from './support/screen';

// Le lot L0 est validé : sa capture versionnée est une archive, ce parcours écrit la sienne dans
// le dossier de sortie de Playwright (D-046 ; voir support/screen.ts).
const LOT = 'L0';

const VIEW_IDS = ['plateau', 'console', 'racks', 'exercices', 'memo'] as const;

// Tailles sous le minimum : un pixel de moins en largeur, un pixel de moins en hauteur,
// puis une fenêtre nettement trop petite.
const TOO_SMALL = [
  { width: 1279, height: 720 },
  { width: 1280, height: 719 },
  { width: 1024, height: 700 },
] as const;

// Raccourci du plein écran sous macOS : Contrôle + Commande + F. Le test accepte les écritures
// usuelles des deux touches de modification (Ctrl ou Contrôle, Cmd ou Commande, ou leurs symboles),
// avec ou sans signe « + », et refuse « F11 » à la place de la touche F.
const MACOS_FULL_SCREEN_SHORTCUT =
  /(Ctrl|Contrôle|\u2303)\s*\+?\s*(Cmd|Commande|\u2318)\s*\+?\s*F(?![0-9A-Za-zÀ-ÿ])/;

// Largeur et hauteur d'une image PNG, lues dans son en-tête : 8 octets de signature, puis le bloc
// IHDR dont la largeur occupe les octets 16 à 19 et la hauteur les octets 20 à 23 (gros-boutiste).
function pngSize(file: Buffer): { width: number; height: number } {
  expect(file.subarray(0, 8).toString('hex')).toBe('89504e470d0a1a0a');
  return { width: file.readUInt32BE(16), height: file.readUInt32BE(20) };
}

async function expectAppOpen(page: Page): Promise<void> {
  await expect(page.getByTestId('min-resolution')).toHaveCount(0);
  await expect(page.locator('[data-testid^="view-"]')).toHaveCount(1);
  await expect(page.locator('[data-testid^="view-"]')).toBeVisible();
  await expect(page.locator('[data-testid^="nav-"]')).toHaveCount(5);
}

async function expectTooSmall(page: Page, width: number, height: number): Promise<void> {
  const message = page.getByTestId('min-resolution');
  await expect(message).toBeVisible();
  // Taille minimale exigée.
  await expect(message).toContainText('1280 × 720');
  // Taille actuelle de la fenêtre.
  await expect(message).toContainText(new RegExp(`\\b${width}\\b`));
  await expect(message).toContainText(new RegExp(`\\b${height}\\b`));
  // Conseil : plein écran, touche F11.
  await expect(message).toContainText(/plein écran/i);
  await expect(message).toContainText('F11');
  // L'application ne s'ouvre pas en mode travail.
  await expect(page.locator('[data-testid^="view-"]')).toHaveCount(0);
  await expect(page.locator('[data-testid^="nav-"]')).toHaveCount(0);
}

test.describe('résolution minimale', () => {
  test("à 1280 × 720 exactement, l'application s'ouvre normalement", async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 720 });
    await page.goto('./');
    expect(await page.evaluate(() => [window.innerWidth, window.innerHeight])).toEqual([1280, 720]);
    await expectAppOpen(page);
    await expect(page.getByTestId('view-plateau')).toBeVisible();
  });

  for (const size of TOO_SMALL) {
    test(`à ${size.width} × ${size.height}, un message remplace l'application`, async ({
      page,
    }) => {
      await page.setViewportSize(size);
      await page.goto('./');
      await expectTooSmall(page, size.width, size.height);
    });

    test(`à ${size.width} × ${size.height}, la marque reste visible`, async ({ page }) => {
      await page.setViewportSize(size);
      await page.goto('./');
      await expect(page.getByTestId('min-resolution')).toBeVisible();
      await expect(page.getByTestId('app-title')).toBeVisible();
      await expect(page.getByTestId('app-title')).toContainText('Labo Sono');
    });
  }

  test('une fenêtre plus grande que le minimum dans une seule dimension ne suffit pas', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1920, height: 700 });
    await page.goto('./');
    await expectTooSmall(page, 1920, 700);

    await page.setViewportSize({ width: 1200, height: 1080 });
    await expectTooSmall(page, 1200, 1080);
  });

  test("réduire la fenêtre en largeur ferme l'application, l'agrandir la rouvre", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 720 });
    await page.goto('./');
    await expectAppOpen(page);

    await page.setViewportSize({ width: 1279, height: 720 });
    await expectTooSmall(page, 1279, 720);

    await page.setViewportSize({ width: 1280, height: 720 });
    await expectAppOpen(page);
  });

  test("réduire la fenêtre en hauteur ferme l'application, l'agrandir la rouvre", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1366, height: 768 });
    await page.goto('./');
    await expectAppOpen(page);

    await page.setViewportSize({ width: 1366, height: 719 });
    await expectTooSmall(page, 1366, 719);

    await page.setViewportSize({ width: 1366, height: 720 });
    await expectAppOpen(page);
  });

  test("agrandir une fenêtre trop petite ouvre l'application", async ({ page }) => {
    await page.setViewportSize({ width: 1024, height: 700 });
    await page.goto('./');
    await expectTooSmall(page, 1024, 700);

    await page.setViewportSize({ width: 1920, height: 1080 });
    await expectAppOpen(page);
    await expect(page.getByTestId('engine-status')).toHaveAttribute('data-state', 'ready');
  });

  test('le message suit la taille de la fenêtre pendant le redimensionnement', async ({ page }) => {
    await page.setViewportSize({ width: 1100, height: 700 });
    await page.goto('./');
    await expectTooSmall(page, 1100, 700);

    await page.setViewportSize({ width: 1000, height: 650 });
    await expectTooSmall(page, 1000, 650);
    await expect(page.getByTestId('min-resolution')).not.toContainText(/\b1100\b/);
  });

  // Réserve R5 de la relecture du lot L0 : F11 n'est pas le plein écran sous macOS.
  test('le message donne le raccourci du plein écran pour macOS, en plus de la touche F11', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1024, height: 700 });
    await page.goto('./');
    const message = page.getByTestId('min-resolution');
    await expect(message).toBeVisible();
    await expect(message).toContainText(/plein écran/i);
    // Windows et Linux : touche F11, toujours citée.
    await expect(message).toContainText('F11');
    // macOS : le système est nommé et son raccourci est donné (Ctrl + Cmd + F).
    await expect(message).toContainText('macOS');
    await expect(message).toContainText(MACOS_FULL_SCREEN_SHORTCUT);
  });

  test('capture : fenêtre trop petite à 1024 × 700', async ({ page }, testInfo) => {
    await page.setViewportSize({ width: 1024, height: 700 });
    await page.goto('./');
    await expectTooSmall(page, 1024, 700);
    // La barre d'état reste visible sous le message : on attend son état stable
    // (moteur prêt, mise en cache terminée) pour que la capture soit reproductible.
    await expect(page.getByTestId('engine-status')).toHaveAttribute('data-state', 'ready');
    await expect(page.getByTestId('offline-status')).toHaveAttribute('data-state', 'ready', {
      timeout: 30_000,
    });
    await page.evaluate(async () => {
      await document.fonts.ready;
    });

    const file = captureFile(testInfo, LOT, 'fenetre-trop-petite-1024x700.png');
    await page.screenshot({ path: file, animations: 'disabled', caret: 'hide', scale: 'css' });
    expect(pngSize(readFileSync(file))).toEqual({ width: 1024, height: 700 });
  });
});

test.describe('mise en page à 1280 × 720', () => {
  test.use({ viewport: { width: 1280, height: 720 } });

  for (const id of VIEW_IDS) {
    test(`vue ${id} : aucune barre de défilement sur la page`, async ({ page }) => {
      await page.goto('./');
      await page.getByTestId(`nav-${id}`).click();
      await expect(page.getByTestId(`view-${id}`)).toBeVisible();
      await expect(page.getByTestId('engine-status')).toHaveAttribute('data-state', 'ready');
      await page.evaluate(async () => {
        await document.fonts.ready;
      });

      const metrics = await page.evaluate(() => {
        const root = document.documentElement;
        // Tentative de défilement : sans rien à faire défiler, la page ne bouge pas.
        window.scrollTo(10_000, 10_000);
        const scrolled = { x: window.scrollX, y: window.scrollY };
        window.scrollTo(0, 0);
        return {
          innerWidth: window.innerWidth,
          innerHeight: window.innerHeight,
          clientWidth: root.clientWidth,
          clientHeight: root.clientHeight,
          scrollWidth: root.scrollWidth,
          scrollHeight: root.scrollHeight,
          scrolled,
        };
      });
      expect(metrics.innerWidth).toBe(1280);
      expect(metrics.innerHeight).toBe(720);
      // Une barre de défilement prendrait de la place dans la fenêtre.
      expect(metrics.clientWidth).toBe(1280);
      expect(metrics.clientHeight).toBe(720);
      // Le contenu de la page ne dépasse pas de la fenêtre : rien à faire défiler.
      expect(metrics.scrollWidth).toBeLessThanOrEqual(1280);
      expect(metrics.scrollHeight).toBeLessThanOrEqual(720);
      expect(metrics.scrolled).toEqual({ x: 0, y: 0 });
    });
  }

  test('la barre haute tient sur une seule ligne, dans la fenêtre', async ({ page }) => {
    await page.goto('./');
    await expect(page.getByTestId('view-plateau')).toBeVisible();
    await page.evaluate(async () => {
      await document.fonts.ready;
    });

    const ids = ['app-title', ...VIEW_IDS.map((id) => `nav-${id}`), 'theme-select'];
    const boxes: { id: string; top: number; bottom: number; left: number; right: number }[] = [];
    for (const id of ids) {
      const box = await page.getByTestId(id).boundingBox();
      if (box === null) {
        throw new Error(`« ${id} » n'est pas affiché`);
      }
      boxes.push({
        id,
        top: box.y,
        bottom: box.y + box.height,
        left: box.x,
        right: box.x + box.width,
      });
    }

    // Aucun élément n'est coupé par le bord de la fenêtre.
    for (const box of boxes) {
      expect(box.left, box.id).toBeGreaterThanOrEqual(0);
      expect(box.right, box.id).toBeLessThanOrEqual(1280);
      expect(box.top, box.id).toBeGreaterThanOrEqual(0);
    }
    // Une seule ligne : tous les éléments se recouvrent verticalement. Un élément passé à la ligne
    // commencerait sous le bas d'un autre.
    const lowestTop = Math.max(...boxes.map((box) => box.top));
    const highestBottom = Math.min(...boxes.map((box) => box.bottom));
    expect(lowestTop).toBeLessThan(highestBottom);
    // Rangés de gauche à droite, les éléments ne se chevauchent pas.
    boxes.sort((a, b) => a.left - b.left);
    for (let index = 1; index < boxes.length; index += 1) {
      const previous = boxes[index - 1];
      const current = boxes[index];
      if (previous === undefined || current === undefined) {
        throw new Error('élément de la barre haute manquant');
      }
      expect(current.left, `${previous.id} puis ${current.id}`).toBeGreaterThanOrEqual(
        previous.right - 0.5,
      );
    }
  });

  test('aucun libellé de bouton de navigation ne passe à la ligne', async ({ page }) => {
    await page.goto('./');
    await expect(page.getByTestId('view-plateau')).toBeVisible();
    await page.evaluate(async () => {
      await document.fonts.ready;
    });

    for (const id of VIEW_IDS.map((view) => `nav-${view}`)) {
      // Nombre de lignes de texte : positions verticales distinctes des fragments de texte.
      const lineCount = await page.getByTestId(id).evaluate((element) => {
        const range = document.createRange();
        range.selectNodeContents(element);
        const rects = Array.from(range.getClientRects()).filter(
          (rect) => rect.width > 0 && rect.height > 0,
        );
        const lines: { top: number; bottom: number }[] = [];
        for (const rect of rects) {
          const sameLine = lines.some((line) => rect.top < line.bottom && rect.bottom > line.top);
          if (!sameLine) {
            lines.push({ top: rect.top, bottom: rect.bottom });
          }
        }
        return lines.length;
      });
      expect(lineCount, id).toBe(1);
    }
  });

  test("la barre d'état est visible en bas de la fenêtre", async ({ page }) => {
    await page.goto('./');
    await expect(page.getByTestId('view-plateau')).toBeVisible();
    for (const id of ['engine-status', 'offline-status']) {
      const status = page.getByTestId(id);
      await expect(status).toBeVisible();
      await expect(status).toBeInViewport({ ratio: 1 });
    }
    // « En bas » : dans la moitié basse de la fenêtre, sous la barre haute.
    for (const id of ['engine-status', 'offline-status']) {
      const status = await page.getByTestId(id).boundingBox();
      const title = await page.getByTestId('app-title').boundingBox();
      if (status === null || title === null) {
        throw new Error(`« ${id} » ou la marque n'est pas affiché`);
      }
      expect(status.y, id).toBeGreaterThan(360);
      expect(status.y, id).toBeGreaterThan(title.y + title.height);
      expect(status.y + status.height, id).toBeLessThanOrEqual(720);
    }
  });
});
