// Thème clair, sombre ou automatique : sélection, attribut data-theme, couleurs de la référence,
// mémorisation et restauration avant le premier affichage (contrat du lot L0, paragraphe 3).
import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';

const STORAGE_KEY = 'labo-sono-theme';

// Couleurs du Labo Réseau Audio (docs/reference/labo-reseau-audio.html, lignes 15 à 38),
// converties à la main de l'hexadécimal vers rgb().
//   Thème clair : --bg #E7EBF0, --panel #F6F8FA, --fg #17202A, --accent #C9741F
//   Thème sombre : --bg #10141A, --panel #171D25, --fg #E1E6EC, --accent #EE9A47
//   Exemple : #E7EBF0 = (0xE7, 0xEB, 0xF0) = (14 × 16 + 7, 14 × 16 + 11, 15 × 16 + 0) = (231, 235, 240)
const LIGHT_COLORS = {
  '--bg': 'rgb(231, 235, 240)',
  '--panel': 'rgb(246, 248, 250)',
  '--fg': 'rgb(23, 32, 42)',
  '--accent': 'rgb(201, 116, 31)',
};
const DARK_COLORS = {
  '--bg': 'rgb(16, 20, 26)',
  '--panel': 'rgb(23, 29, 37)',
  '--fg': 'rgb(225, 230, 236)',
  '--accent': 'rgb(238, 154, 71)',
};

async function openApp(page: Page): Promise<void> {
  await page.goto('./');
  await expect(page.getByTestId('view-plateau')).toBeVisible();
}

// Couleur réellement calculée par le navigateur pour chaque variable CSS, lue sur un élément témoin.
// Le résultat ne dépend pas de la façon dont la couleur est écrite dans la feuille de style.
async function resolvedColors(page: Page, names: string[]): Promise<Record<string, string>> {
  return page.evaluate((variables) => {
    const probe = document.createElement('span');
    document.body.appendChild(probe);
    const colors: Record<string, string> = {};
    for (const name of variables) {
      probe.style.backgroundColor = `var(${name})`;
      colors[name] = getComputedStyle(probe).backgroundColor;
    }
    probe.remove();
    return colors;
  }, names);
}

async function expectColors(page: Page, expected: Record<string, string>): Promise<void> {
  await expect.poll(() => resolvedColors(page, Object.keys(expected))).toEqual(expected);
}

async function expectTheme(page: Page, value: 'auto' | 'light' | 'dark'): Promise<void> {
  await expect(page.getByTestId('theme-select')).toHaveValue(value);
  if (value === 'auto') {
    await expect(page.locator('html')).not.toHaveAttribute('data-theme', /[\s\S]*/);
  } else {
    await expect(page.locator('html')).toHaveAttribute('data-theme', value);
  }
}

async function storedTheme(page: Page): Promise<string | null> {
  return page.evaluate((key) => window.localStorage.getItem(key), STORAGE_KEY);
}

test.describe('sélecteur de thème', () => {
  test('est une liste déroulante à trois options : auto, clair, sombre', async ({ page }) => {
    await openApp(page);
    const select = page.getByTestId('theme-select');
    await expect(select).toBeVisible();
    expect(await select.evaluate((element) => element.tagName)).toBe('SELECT');

    const options = await select.locator('option').evaluateAll((elements) =>
      elements.map((element) => ({
        value: (element as HTMLOptionElement).value,
        label: (element.textContent ?? '').trim(),
      })),
    );
    expect(options).toEqual([
      { value: 'auto', label: 'Thème auto' },
      { value: 'light', label: 'Thème clair' },
      { value: 'dark', label: 'Thème sombre' },
    ]);
  });

  test("à la première visite, le thème est automatique : pas d'attribut data-theme", async ({
    page,
  }) => {
    await openApp(page);
    await expectTheme(page, 'auto');
  });

  test('« Thème sombre » pose data-theme="dark" et applique les couleurs sombres', async ({
    page,
  }) => {
    await openApp(page);
    await page.getByTestId('theme-select').selectOption('dark');
    await expectTheme(page, 'dark');
    await expectColors(page, DARK_COLORS);
    expect(await storedTheme(page)).toBe('dark');
  });

  test('« Thème clair » pose data-theme="light" et applique les couleurs claires', async ({
    page,
  }) => {
    await openApp(page);
    await page.getByTestId('theme-select').selectOption('light');
    await expectTheme(page, 'light');
    await expectColors(page, LIGHT_COLORS);
    expect(await storedTheme(page)).toBe('light');
  });

  test("« Thème auto » retire l'attribut data-theme", async ({ page }) => {
    await openApp(page);
    await page.getByTestId('theme-select').selectOption('dark');
    await expectTheme(page, 'dark');
    await page.getByTestId('theme-select').selectOption('auto');
    await expectTheme(page, 'auto');
    // Le choix « auto » est mémorisé tel quel, ou la clé est retirée : les deux reviennent au même.
    expect(['auto', null]).toContain(await storedTheme(page));
  });

  test('le thème choisi reste appliqué quand on change de vue', async ({ page }) => {
    await openApp(page);
    await page.getByTestId('theme-select').selectOption('dark');
    await page.getByTestId('nav-memo').click();
    await expect(page.getByTestId('view-memo')).toBeVisible();
    await expectTheme(page, 'dark');
  });
});

test.describe('thème automatique', () => {
  test('suit le réglage sombre du système', async ({ page }) => {
    await page.emulateMedia({ colorScheme: 'dark' });
    await openApp(page);
    await expectTheme(page, 'auto');
    await expectColors(page, DARK_COLORS);
  });

  test('suit le réglage clair du système', async ({ page }) => {
    await page.emulateMedia({ colorScheme: 'light' });
    await openApp(page);
    await expectTheme(page, 'auto');
    await expectColors(page, LIGHT_COLORS);
  });

  test("le choix « Thème clair » l'emporte sur un système réglé en sombre", async ({ page }) => {
    await page.emulateMedia({ colorScheme: 'dark' });
    await openApp(page);
    await page.getByTestId('theme-select').selectOption('light');
    await expectTheme(page, 'light');
    await expectColors(page, LIGHT_COLORS);
  });

  test("le choix « Thème sombre » l'emporte sur un système réglé en clair", async ({ page }) => {
    await page.emulateMedia({ colorScheme: 'light' });
    await openApp(page);
    await page.getByTestId('theme-select').selectOption('dark');
    await expectTheme(page, 'dark');
    await expectColors(page, DARK_COLORS);
  });
});

test.describe('mémorisation du thème', () => {
  for (const theme of ['dark', 'light'] as const) {
    test(`le thème « ${theme} » est restauré après un rechargement`, async ({ page }) => {
      // Le système est réglé à l'opposé du choix : la restauration ne doit rien au hasard.
      await page.emulateMedia({ colorScheme: theme === 'dark' ? 'light' : 'dark' });
      await openApp(page);
      await page.getByTestId('theme-select').selectOption(theme);
      await expectTheme(page, theme);

      await page.reload();
      await expect(page.getByTestId('view-plateau')).toBeVisible();
      await expectTheme(page, theme);
      await expectColors(page, theme === 'dark' ? DARK_COLORS : LIGHT_COLORS);
    });
  }

  test('le retour au thème automatique est restauré après un rechargement', async ({ page }) => {
    await openApp(page);
    await page.getByTestId('theme-select').selectOption('dark');
    await page.getByTestId('theme-select').selectOption('auto');
    await expectTheme(page, 'auto');

    await page.reload();
    await expect(page.getByTestId('view-plateau')).toBeVisible();
    await expectTheme(page, 'auto');
  });

  test('le thème mémorisé vaut aussi pour un nouvel onglet', async ({ page, context }) => {
    await openApp(page);
    await page.getByTestId('theme-select').selectOption('dark');
    await expectTheme(page, 'dark');

    const secondPage = await context.newPage();
    await openApp(secondPage);
    await expectTheme(secondPage, 'dark');
  });

  test('le thème est restauré avant le premier affichage, sans passage par le thème clair', async ({
    page,
  }) => {
    // Système en clair, choix de l'utilisateur en sombre : un affichage sans data-theme serait clair.
    await page.emulateMedia({ colorScheme: 'light' });
    await openApp(page);
    await page.getByTestId('theme-select').selectOption('dark');
    await expectTheme(page, 'dark');

    // Sonde posée avant tout script de la page, pour le rechargement qui suit. Elle relève
    // l'attribut data-theme à deux instants :
    //  - quand <body> entre dans le document : rien ne peut être dessiné avant cet instant, et tout
    //    peut l'être après (un script chargé en différé laisserait voir le thème clair) ;
    //  - quand la marque de la barre haute entre dans le document (premier rendu de l'interface).
    await page.addInitScript(() => {
      const probe: { atBody: (string | null)[]; atFirstRender: (string | null)[] } = {
        atBody: [],
        atFirstRender: [],
      };
      (window as unknown as { themeProbe: typeof probe }).themeProbe = probe;
      const currentTheme = () => document.documentElement.getAttribute('data-theme');

      const observer = new MutationObserver(() => {
        if (probe.atBody.length === 0 && document.body !== null) {
          probe.atBody.push(currentTheme());
        }
        if (document.querySelector('[data-testid="app-title"]') !== null) {
          probe.atFirstRender.push(currentTheme());
          observer.disconnect();
        }
      });
      observer.observe(document, { childList: true, subtree: true });
    });

    await page.reload();
    await expect(page.getByTestId('view-plateau')).toBeVisible();
    await expectTheme(page, 'dark');

    const probe = await page.evaluate(
      () =>
        (window as unknown as { themeProbe: { atBody: unknown[]; atFirstRender: unknown[] } })
          .themeProbe,
    );
    expect(probe.atBody).toEqual(['dark']);
    expect(probe.atFirstRender).toEqual(['dark']);
  });
});
