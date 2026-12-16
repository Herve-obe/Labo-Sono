// Banc d'essai provisoire du moteur (contrat du lot L1, partie 4 ; D-025 ; PRD, section 11, lot
// L1 : « 50 cas calculés à la main, retrouvés à 0,1 dB près »).
//
// « Il s'ouvre depuis la vue Plateau [...] par un bouton "Banc d'essai du moteur (provisoire)".
// Il envoie les 50 cas au moteur, dans le Worker, et affiche pour chacun : numéro, intitulé,
// valeur attendue, valeur calculée, écart, verdict. Le verdict n'est jamais porté par la seule
// couleur. » Affichage : « nombres à la française (virgule décimale, deux décimales), signe
// explicite pour les niveaux ».
//
// Précisions de la partie 7 du contrat (14/12/2026) : cellule « bench-case-<n>-verdict », bouton
// « Fermer le banc d'essai » (« bench-close ») qui revient à la vue Plateau, banc non modal
// (point 21) ; règles de signe (point 22).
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
import { expectBenchTalksToWorker } from './support/proof';

// Le contrat écrit le libellé avec une apostrophe droite ; l'apostrophe typographique est admise.
const BUTTON_NAME = /^Banc d['’]essai du moteur \(provisoire\)$/;
const CLOSE_NAME = /^Fermer le banc d['’]essai$/;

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
async function tabTo(page: Page, testId: string, maxPresses = 40): Promise<void> {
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

// Règles de signe (partie 7, point 22) :
//   « + » devant un niveau positif en dBu, dBV ou dBFS ;
//   pas de « + » devant un écart ou un gain en dB ;
//   « - » devant tout négatif ;
//   zéro écrit « 0,00 », sans signe.
// « shown.value » est la valeur affichée, déjà arrondie à deux décimales : elle vaut exactement 0
// quand le texte est « 0,00 ».
function expectSignRule(shown: DisplayedValue, what: string): void {
  if (shown.value === 0) {
    expect(shown.sign, `${what} : zéro écrit sans signe`).toBe('');
  } else if (shown.value < 0) {
    expect(shown.sign, `${what} : signe moins`).toBe('-');
  } else if (shown.unit === 'dB') {
    expect(shown.sign, `${what} : pas de signe plus devant un écart ou un gain`).toBe('');
  } else {
    expect(shown.sign, `${what} : signe plus explicite pour un niveau`).toBe('+');
  }
}

// Contrôle de l'écriture d'une valeur : deux décimales, bonne unité, signe conforme.
function expectWellWritten(shown: DisplayedValue, unit: string, what: string): void {
  expect(shown.decimals, `${what} : deux décimales`).toBe(2);
  expect(shown.unit, `${what} : unité`).toBe(unit);
  expectSignRule(shown, what);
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

  // Partie 8, point 44 : la présence d'un Worker ne prouve pas que le banc s'en sert. Le parcours
  // compte les messages : 34 requêtes « evaluate » et 16 « bench-conversion » partent à l'ouverture
  // du banc, autant de réponses reviennent. Les réponses faussées sont dans
  // banc-essai-preuve.spec.ts.
  test('les 50 cas partent vers le Worker : 34 « evaluate », 16 « bench-conversion », autant de réponses, et le moteur reste prêt', async ({
    page,
  }) => {
    await expectBenchTalksToWorker(page, openApp);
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
        // Un écart est en dB : jamais de « + » ; un écart nul s'écrit « 0,00 dB ».
        expectSignRule(delta, what);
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

  // Partie 7, point 21 : cellule « bench-case-<n>-verdict », verdict écrit en toutes lettres.
  test('verdict : écrit en toutes lettres dans sa cellule, pas porté par la seule couleur', async ({
    page,
  }) => {
    await openApp(page);
    await openBench(page);
    await expectAllCasesPass(page);
    const verdicts: string[] = [];
    for (const testCase of NOTEBOOK_CASES) {
      const row = page.getByTestId(`bench-case-${testCase.id}`);
      await expect(page.getByTestId(`bench-case-${testCase.id}-verdict`)).toBeVisible();
      const text = await cellText(row, page, testCase.id, 'verdict');
      const words = text.match(/\p{L}{2,}/gu) ?? [];
      expect(
        words.length,
        `cas ${testCase.id} : verdict en toutes lettres (« ${text} »)`,
      ).toBeGreaterThan(0);
      // Interface en français : le verdict n'est pas la valeur technique de « data-status ».
      expect(text, `cas ${testCase.id} : verdict en français`).not.toMatch(
        /^(pass|passed|fail|failed|pending)$/i,
      );
      verdicts.push(text);
    }
    // Les 50 cas sont retrouvés : le même verdict partout.
    expect(new Set(verdicts).size).toBe(1);
  });

  // Partie 7, point 22, sur des cas choisis dans le cahier :
  //   cas 1  : +4,0121 dBu  s'écrit « +4,01 dBu » (niveau positif, signe plus) ;
  //   cas 28 : 52,5933 dB   s'écrit « 52,59 dB » (gain en dB, pas de signe plus) ;
  //   cas 45 : 0 dBFS       s'écrit « 0,00 dBFS » (zéro, sans signe).
  test('signes : « +4,01 dBu », « 52,59 dB » et « 0,00 dBFS » pour les cas 1, 28 et 45', async ({
    page,
  }) => {
    const notebookValue = (id: number): number | undefined =>
      NOTEBOOK_CASES.find((entry) => entry.id === id)?.results[0]?.value;
    // Les trois cas portent bien ces valeurs dans le cahier.
    expect(notebookValue(1)).toBeCloseTo(4.0121, 4);
    expect(notebookValue(28)).toBeCloseTo(52.5933, 4);
    expect(notebookValue(45)).toBe(0);

    await openApp(page);
    await openBench(page);
    await expectAllCasesPass(page);
    const expectedCell = async (id: number): Promise<string> =>
      cellText(page.getByTestId(`bench-case-${id}`), page, id, 'expected');
    expect(await expectedCell(1)).toMatch(/(^|[^0-9,+-])\+4,01 ?dBu/);
    expect(await expectedCell(28)).toMatch(/(^|[^0-9,+-])52,59 ?dB(?![A-Za-z])/);
    expect(await expectedCell(45)).toMatch(/(^|[^0-9,+-])0,00 ?dBFS/);
  });

  test('signes : aucun zéro signé (« -0,00 », « +0,00 ») dans le banc', async ({ page }) => {
    await openApp(page);
    await openBench(page);
    await expectAllCasesPass(page);
    const text = plain(await page.getByTestId('bench').innerText());
    expect(text).not.toMatch(/[+-]0,00(?!\d)/);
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

// Partie 7, point 21 : « bouton "Fermer le banc d'essai" (bench-close) qui revient à la vue
// Plateau ; le banc remplace le contenu de la vue, il n'est pas modal ».
test.describe('fermeture du banc', () => {
  test('le banc ouvert propose le bouton « Fermer le banc d’essai »', async ({ page }) => {
    await openApp(page);
    await expect(page.getByTestId('engine-status')).toHaveAttribute('data-state', 'ready');
    // Avant l'ouverture, le bouton de fermeture n'est pas affiché.
    await expect(page.getByTestId('bench-close')).toBeHidden();
    await openBench(page);
    const close = page.getByTestId('bench-close');
    await expect(close).toBeVisible();
    await expect(close).toBeEnabled();
    await expect(page.getByRole('button', { name: CLOSE_NAME })).toHaveCount(1);
    await expect(page.getByRole('button', { name: CLOSE_NAME })).toHaveAttribute(
      'data-testid',
      'bench-close',
    );
  });

  test('un clic sur « Fermer le banc d’essai » revient à la vue Plateau', async ({ page }) => {
    await openApp(page);
    await openBench(page);
    await expectAllCasesPass(page);
    await page.getByTestId('bench-close').click();
    await expect(page.getByTestId('bench')).toBeHidden();
    await expect(page.locator('[data-testid^="bench-case-"]')).toHaveCount(0);
    await expect(page.getByTestId('view-plateau')).toBeVisible();
    await expect(page.getByTestId('bench-open')).toBeVisible();
    await expect(page.getByTestId('nav-plateau')).toHaveAttribute('aria-current', 'page');
    await expect(page.getByTestId('engine-status')).toHaveAttribute('data-state', 'ready');
  });

  test('au clavier : Tab jusqu’au bouton de fermeture, puis Entrée', async ({ page }) => {
    await openApp(page);
    await openBench(page);
    await expectAllCasesPass(page);
    // Le tableau peut offrir des arrêts de tabulation : la marge est large.
    await tabTo(page, 'bench-close', 200);
    await page.keyboard.press('Enter');
    await expect(page.getByTestId('bench')).toBeHidden();
    await expect(page.getByTestId('view-plateau')).toBeVisible();
    await expect(page.getByTestId('bench-open')).toBeVisible();
  });

  test('le banc se rouvre après une fermeture et retrouve ses 50 cas', async ({ page }) => {
    await openApp(page);
    await openBench(page);
    await expectAllCasesPass(page);
    await page.getByTestId('bench-close').click();
    await expect(page.getByTestId('bench')).toBeHidden();
    await openBench(page);
    await expectAllCasesPass(page);
  });

  test('le banc n’est pas modal : ce n’est pas une boîte de dialogue', async ({ page }) => {
    await openApp(page);
    await openBench(page);
    const bench = page.getByTestId('bench');
    await expect(bench).not.toHaveAttribute('aria-modal', 'true');
    await expect(bench).not.toHaveRole('dialog');
    await expect(bench).not.toHaveRole('alertdialog');
    expect(await bench.evaluate((element) => element.tagName)).not.toBe('DIALOG');
    await expect(page.locator('dialog[open], [aria-modal="true"]')).toHaveCount(0);
  });

  test('le banc n’est pas modal : la navigation reste utilisable, banc ouvert', async ({
    page,
  }) => {
    await openApp(page);
    await openBench(page);
    await expectAllCasesPass(page);
    // Les cinq boutons de navigation restent affichés et actifs.
    await expect(page.locator('[data-testid^="nav-"]')).toHaveCount(5);
    await page.getByTestId('nav-console').click();
    await expect(page.getByTestId('view-console')).toBeVisible();
    await expect(page.getByTestId('bench')).toBeHidden();
    // Retour à la vue Plateau : la navigation répond dans les deux sens.
    await page.getByTestId('nav-plateau').click();
    await expect(page.getByTestId('view-plateau')).toBeVisible();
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

  // Partie 8, point 49 : « une capture est reproductible à l'octet d'un passage à l'autre ». Le banc
  // se remplit au fil des réponses du moteur ; deux pages neuves n'affichent pas les mêmes états
  // intermédiaires, et doivent pourtant donner la même image.
  test("deux captures du banc d'essai, prises dans deux pages neuves, sont identiques à l'octet", async ({
    page,
    context,
  }) => {
    const shoot = async (target: Page): Promise<Buffer> => {
      await openApp(target);
      await target.getByTestId('theme-select').selectOption('light');
      await expect(target.locator('html')).toHaveAttribute('data-theme', 'light');
      await openBench(target);
      await expectAllCasesPass(target);
      await expect(target.getByTestId('offline-status')).toHaveAttribute('data-state', 'ready', {
        timeout: 30_000,
      });
      await settle(target);
      return target.screenshot({ animations: 'disabled', caret: 'hide', scale: 'css' });
    };
    const first = await shoot(page);
    const second = await shoot(await context.newPage());
    expect(first.equals(second)).toBe(true);
  });
});
