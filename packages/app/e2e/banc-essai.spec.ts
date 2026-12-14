// Banc d'essai provisoire du moteur (contrat du lot L1, partie 4 ; D-025 ; PRD, section 11, lot
// L1 : « 50 cas calculés à la main, retrouvés à 0,1 dB près »).
//
// « Il s'ouvre depuis la vue Plateau [...] par un bouton "Banc d'essai du moteur (provisoire)".
// Il envoie les 50 cas au moteur, dans le Worker, et affiche pour chacun : numéro, intitulé,
// valeur attendue, valeur calculée, écart, verdict. Le verdict n'est jamais porté par la seule
// couleur. » Affichage : « nombres à la française (virgule décimale, deux décimales), signe
// explicite pour les niveaux ».
//
// Les valeurs attendues viennent du cahier validé (docs/lots/L1-cas-de-reference.json).
import { expect, test } from '@playwright/test';
import type { Locator, Page } from '@playwright/test';
import {
  BENCH_SUMMARY_TEXT,
  CASE_IDS,
  NOTEBOOK_CASES,
  TOLERANCE_DB,
  capture,
  displayedValues,
  expectAllCasesPass,
  openBench,
  plain,
  pngSize,
  projectSize,
  settle,
} from './support/bench';
import type { DisplayedValue, NotebookResult } from './support/bench';

// Le contrat écrit le libellé avec une apostrophe droite ; l'apostrophe typographique est admise.
const BUTTON_NAME = /^Banc d['’]essai du moteur \(provisoire\)$/;

// Arrondi d'affichage : deux décimales, soit au plus 0,005 d'écart avec la valeur exacte. Une
// marge de 0,001 couvre les erreurs d'arrondi du calcul flottant.
const ROUNDING = 0.005 + 0.001;

async function openApp(page: Page): Promise<void> {
  await page.goto('./');
  await expect(page.getByTestId('view-plateau')).toBeVisible();
}

async function focusedTestId(page: Page): Promise<string | null> {
  return page.evaluate(() => document.activeElement?.getAttribute('data-testid') ?? null);
}

// Avance au clavier jusqu'à l'élément voulu, sans jamais utiliser la souris.
async function tabTo(page: Page, testId: string): Promise<void> {
  const maxPresses = 40;
  for (let count = 0; count < maxPresses; count += 1) {
    await page.keyboard.press('Tab');
    if ((await focusedTestId(page)) === testId) {
      return;
    }
  }
  throw new Error(`« ${testId} » n'a pas reçu le focus après ${maxPresses} appuis sur Tab`);
}

async function cellText(row: Locator, page: Page, id: number, cell: string): Promise<string> {
  const locator = page.getByTestId(`bench-case-${id}-${cell}`);
  await expect(locator).toHaveCount(1);
  // La cellule fait partie de la ligne du cas.
  await expect(row.getByTestId(`bench-case-${id}-${cell}`)).toHaveCount(1);
  return plain(await locator.innerText());
}

// Contrôle de l'écriture d'une valeur : deux décimales, bonne unité, signe conforme.
function expectWellWritten(shown: DisplayedValue, unit: string, what: string): void {
  expect(shown.decimals, `${what} : deux décimales`).toBe(2);
  expect(shown.unit, `${what} : unité`).toBe(unit);
  if (shown.value < 0) {
    expect(shown.sign, `${what} : signe moins`).toBe('-');
  }
  // Signe explicite pour les niveaux (dBu, dBV, dBFS). Un écart ou un gain en dB peut s'en passer.
  if (unit !== 'dB' && shown.value > 0) {
    expect(shown.sign, `${what} : signe plus explicite pour un niveau`).toBe('+');
  }
}

function expectShown(shown: DisplayedValue[], results: NotebookResult[], what: string): void {
  expect(shown, `${what} : une valeur par résultat attendu`).toHaveLength(results.length);
  results.forEach((result, index) => {
    const value = shown[index];
    if (value === undefined) {
      throw new Error(`${what} : valeur ${index + 1} absente`);
    }
    expectWellWritten(value, result.unit, what);
  });
}

test.describe("ouverture du banc d'essai", () => {
  test('la vue Plateau propose le bouton « Banc d’essai du moteur (provisoire) »', async ({
    page,
  }) => {
    await openApp(page);
    const button = page.getByTestId('bench-open');
    await expect(button).toBeVisible();
    await expect(button).toBeEnabled();
    await expect(page.getByTestId('view-plateau').getByTestId('bench-open')).toHaveCount(1);
    await expect(page.getByRole('button', { name: BUTTON_NAME })).toHaveCount(1);
    await expect(page.getByRole('button', { name: BUTTON_NAME })).toHaveAttribute(
      'data-testid',
      'bench-open',
    );
  });

  test("le banc n'est pas affiché tant qu'on ne l'a pas ouvert", async ({ page }) => {
    await openApp(page);
    await expect(page.getByTestId('engine-status')).toHaveAttribute('data-state', 'ready');
    await expect(page.getByTestId('bench')).toBeHidden();
    await expect(page.locator('[data-testid^="bench-case-"]')).toHaveCount(0);
  });

  test('un clic sur le bouton ouvre le banc', async ({ page }) => {
    await openApp(page);
    await openBench(page);
    await expect(page.getByTestId('bench')).toBeVisible();
    await expect(page.getByTestId('bench-summary')).toBeVisible();
  });

  test('au clavier : Tab jusqu’au bouton, puis Entrée', async ({ page }) => {
    await openApp(page);
    await expect(page.getByTestId('engine-status')).toHaveAttribute('data-state', 'ready');
    await tabTo(page, 'bench-open');
    await page.keyboard.press('Enter');
    await expect(page.getByTestId('bench')).toBeVisible();
    await expectAllCasesPass(page);
  });

  test('au clavier : Tab jusqu’au bouton, puis Espace', async ({ page }) => {
    await openApp(page);
    await expect(page.getByTestId('engine-status')).toHaveAttribute('data-state', 'ready');
    await tabTo(page, 'bench-open');
    await page.keyboard.press('Space');
    await expect(page.getByTestId('bench')).toBeVisible();
  });
});

test.describe('les 50 cas dans l’application servie', () => {
  test('le banc affiche exactement 50 lignes, numérotées de 1 à 50', async ({ page }) => {
    await openApp(page);
    await openBench(page);
    const rows = page.locator('[data-testid^="bench-case-"][data-status]');
    await expect(rows).toHaveCount(50);
    const ids = await rows.evaluateAll((elements) =>
      elements.map((element) => element.getAttribute('data-testid')),
    );
    expect(ids).toEqual(CASE_IDS.map((id) => `bench-case-${id}`));
  });

  test('chaque ligne porte un état connu, puis les 50 lignes passent à « pass »', async ({
    page,
  }) => {
    await openApp(page);
    await openBench(page);
    const statuses = await page
      .locator('[data-testid^="bench-case-"][data-status]')
      .evaluateAll((elements) => elements.map((element) => element.getAttribute('data-status')));
    for (const status of statuses) {
      expect(['pass', 'fail', 'pending']).toContain(status);
    }
    await expectAllCasesPass(page);
    await expect(page.locator('[data-testid^="bench-case-"][data-status="fail"]')).toHaveCount(0);
    await expect(page.locator('[data-testid^="bench-case-"][data-status="pending"]')).toHaveCount(
      0,
    );
  });

  test('le bilan annonce « 50 cas sur 50 retrouvés à 0,1 dB près »', async ({ page }) => {
    await openApp(page);
    await openBench(page);
    const summary = page.getByTestId('bench-summary');
    await expect(summary).toHaveAttribute('data-passed', '50');
    await expect(summary).toContainText(BENCH_SUMMARY_TEXT);
    // Nombre à la française : la tolérance s'écrit avec une virgule.
    expect(plain(await summary.innerText())).not.toContain('0.1');
  });

  test('le moteur calcule dans le Worker et reste prêt après le passage des 50 cas', async ({
    page,
  }) => {
    await openApp(page);
    await openBench(page);
    await expectAllCasesPass(page);
    expect(page.workers().length).toBeGreaterThan(0);
    await expect(page.getByTestId('engine-status')).toHaveAttribute('data-state', 'ready');
  });

  test('le passage des 50 cas ne produit aucune erreur dans la console', async ({ page }) => {
    const errors: string[] = [];
    page.on('console', (message) => {
      if (message.type() === 'error') {
        errors.push(message.text());
      }
    });
    page.on('pageerror', (error) => errors.push(error.message));
    await openApp(page);
    await openBench(page);
    await expectAllCasesPass(page);
    expect(errors).toEqual([]);
  });
});

test.describe('contenu de chaque ligne', () => {
  test('numéro et intitulé du cahier', async ({ page }) => {
    await openApp(page);
    await openBench(page);
    await expectAllCasesPass(page);
    for (const testCase of NOTEBOOK_CASES) {
      const row = page.getByTestId(`bench-case-${testCase.id}`);
      const text = plain(await row.innerText());
      expect(text, `cas ${testCase.id} : intitulé`).toContain(plain(testCase.title));
      expect(text, `cas ${testCase.id} : numéro`).toMatch(
        new RegExp(`(^|[^0-9,])${testCase.id}([^0-9,]|$)`),
      );
    }
  });

  test('valeur attendue : celle du cahier, à la française, avec son unité', async ({ page }) => {
    await openApp(page);
    await openBench(page);
    await expectAllCasesPass(page);
    for (const testCase of NOTEBOOK_CASES) {
      const row = page.getByTestId(`bench-case-${testCase.id}`);
      const text = await cellText(row, page, testCase.id, 'expected');
      const what = `cas ${testCase.id}, valeur attendue « ${text} »`;
      // Pas de point décimal : « -51.77 » serait une écriture anglaise.
      expect(text, what).not.toMatch(/\d\.\d/);
      const shown = displayedValues(text);
      expectShown(shown, testCase.results, what);
      testCase.results.forEach((result, index) => {
        // Valeur du cahier (4 décimales) arrondie à deux décimales.
        expect(
          Math.abs((shown[index]?.value ?? Number.NaN) - result.value),
          what,
        ).toBeLessThanOrEqual(ROUNDING);
      });
    }
  });

  test('valeur calculée : à 0,1 dB de la valeur du cahier, à la française, avec son unité', async ({
    page,
  }) => {
    await openApp(page);
    await openBench(page);
    await expectAllCasesPass(page);
    for (const testCase of NOTEBOOK_CASES) {
      const row = page.getByTestId(`bench-case-${testCase.id}`);
      const text = await cellText(row, page, testCase.id, 'computed');
      const what = `cas ${testCase.id}, valeur calculée « ${text} »`;
      expect(text, what).not.toMatch(/\d\.\d/);
      const shown = displayedValues(text);
      expectShown(shown, testCase.results, what);
      testCase.results.forEach((result, index) => {
        expect(
          Math.abs((shown[index]?.value ?? Number.NaN) - result.value),
          what,
        ).toBeLessThanOrEqual(TOLERANCE_DB + ROUNDING);
      });
    }
  });

  test('écart : en dB, à la française, au plus 0,10 dB, cohérent avec les deux valeurs', async ({
    page,
  }) => {
    await openApp(page);
    await openBench(page);
    await expectAllCasesPass(page);
    for (const testCase of NOTEBOOK_CASES) {
      const row = page.getByTestId(`bench-case-${testCase.id}`);
      const text = await cellText(row, page, testCase.id, 'delta');
      const what = `cas ${testCase.id}, écart « ${text} »`;
      expect(text, what).not.toMatch(/\d\.\d/);
      const deltas = displayedValues(text);
      expect(deltas.length, what).toBeGreaterThan(0);
      for (const delta of deltas) {
        expect(delta.decimals, `${what} : deux décimales`).toBe(2);
        expect(delta.unit, `${what} : unité`).toBe('dB');
        expect(Math.abs(delta.value), what).toBeLessThanOrEqual(TOLERANCE_DB + 0.001);
      }
      // Quand la cellule donne un écart par résultat, il vaut la différence des deux valeurs
      // affichées, à l'arrondi près (trois arrondis à 0,005 : 0,015).
      const expected = displayedValues(await cellText(row, page, testCase.id, 'expected'));
      const computed = displayedValues(await cellText(row, page, testCase.id, 'computed'));
      if (deltas.length === testCase.results.length) {
        deltas.forEach((delta, index) => {
          const difference = (computed[index]?.value ?? Number.NaN) - (expected[index]?.value ?? 0);
          expect(
            Math.abs(Math.abs(delta.value) - Math.abs(difference)),
            `${what} : cohérence avec les valeurs affichées`,
          ).toBeLessThanOrEqual(0.016);
        });
      }
    }
  });

  test('verdict : écrit en toutes lettres dans la ligne, pas porté par la seule couleur', async ({
    page,
  }) => {
    await openApp(page);
    await openBench(page);
    await expectAllCasesPass(page);
    const verdicts: string[] = [];
    for (const testCase of NOTEBOOK_CASES) {
      const row = page.getByTestId(`bench-case-${testCase.id}`);
      // Texte de la ligne, une fois retirés l'intitulé et les trois cellules chiffrées : il reste
      // le numéro et le verdict.
      let rest = plain(await row.innerText()).replace(plain(testCase.title), ' ');
      for (const cell of ['expected', 'computed', 'delta']) {
        rest = rest.replace(await cellText(row, page, testCase.id, cell), ' ');
      }
      const words = rest.match(/\p{L}{2,}/gu) ?? [];
      expect(
        words.length,
        `cas ${testCase.id} : verdict en toutes lettres (« ${rest} »)`,
      ).toBeGreaterThan(0);
      verdicts.push(words.join(' '));
    }
    // Les 50 cas sont retrouvés : le même verdict partout.
    expect(new Set(verdicts).size).toBe(1);
  });

  test('aucun texte du banc n’assimile un niveau numérique à un niveau analogique (D-029)', async ({
    page,
  }) => {
    await openApp(page);
    await openBench(page);
    await expectAllCasesPass(page);
    const text = plain(await page.getByTestId('bench').innerText());
    expect(text).not.toMatch(/dBFS ?=/);
    expect(text).not.toMatch(/= ?[+-]?\d+(?:,\d+)? ?dBFS/);
  });
});

test.describe('mise en page du banc', () => {
  test('la page ne déborde pas en largeur et la dernière ligne peut être amenée à l’écran', async ({
    page,
  }) => {
    await openApp(page);
    await openBench(page);
    await expectAllCasesPass(page);
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(overflow).toBeLessThanOrEqual(0);
    const last = page.getByTestId('bench-case-50');
    await last.scrollIntoViewIfNeeded();
    await expect(last).toBeInViewport();
    await expect(page.getByTestId('bench-case-50-computed')).toBeVisible();
  });

  test('le bilan reste lisible : il est dans la fenêtre à l’ouverture du banc', async ({
    page,
  }) => {
    await openApp(page);
    await openBench(page);
    await expectAllCasesPass(page);
    await expect(page.getByTestId('bench-summary')).toBeInViewport();
  });

  test('la barre d’état reste affichée quand le banc est ouvert', async ({ page }) => {
    await openApp(page);
    await openBench(page);
    await expectAllCasesPass(page);
    await expect(page.getByTestId('engine-status')).toBeVisible();
    await expect(page.getByTestId('offline-status')).toBeVisible();
  });
});

test.describe('captures du lot L1 : banc d’essai', () => {
  for (const theme of [
    { value: 'light', name: 'clair' },
    { value: 'dark', name: 'sombre' },
  ] as const) {
    test(`banc d'essai, thème ${theme.name}`, async ({ page }, testInfo) => {
      await openApp(page);
      await page.getByTestId('theme-select').selectOption(theme.value);
      await expect(page.locator('html')).toHaveAttribute('data-theme', theme.value);
      await openBench(page);
      // États stables avant la capture : 50 cas passés, moteur prêt, application hors ligne.
      await expectAllCasesPass(page);
      await expect(page.getByTestId('engine-status')).toHaveAttribute('data-state', 'ready');
      await expect(page.getByTestId('offline-status')).toHaveAttribute('data-state', 'ready', {
        timeout: 30_000,
      });
      await settle(page);
      const image = await capture(page, testInfo, `banc-essai-${theme.name}`);
      expect(pngSize(image)).toEqual(projectSize(testInfo));
    });
  }

  test('vue Plateau avec le bouton du banc, thème clair', async ({ page }, testInfo) => {
    await openApp(page);
    await page.getByTestId('theme-select').selectOption('light');
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
    await expect(page.getByTestId('bench-open')).toBeVisible();
    await expect(page.getByTestId('engine-status')).toHaveAttribute('data-state', 'ready');
    await expect(page.getByTestId('offline-status')).toHaveAttribute('data-state', 'ready', {
      timeout: 30_000,
    });
    await settle(page);
    const image = await capture(page, testInfo, 'plateau-bouton-banc-clair');
    expect(pngSize(image)).toEqual(projectSize(testInfo));
  });
});
