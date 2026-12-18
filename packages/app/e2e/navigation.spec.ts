// Démarrage de l'application et navigation entre les cinq vues, à la souris et au clavier
// (contrat du lot L0, paragraphe 3 ; PRD, section 9).
import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';

// Les cinq vues, dans l'ordre du PRD (section 9), avec le ou les lots qui les livrent.
// La vue Plateau est livrée (lot L2) : elle n'est plus une page d'attente.
const VIEWS = [
  { id: 'plateau', label: 'Plateau', lots: ['L2'] },
  { id: 'console', label: 'Console', lots: ['L3', 'L4'] },
  { id: 'racks', label: 'Racks', lots: ['L5'] },
  { id: 'exercices', label: 'Exercices et examen', lots: ['L6', 'L7'] },
  { id: 'memo', label: 'Mémo', lots: ['L8'] },
] as const;

async function openApp(page: Page): Promise<void> {
  await page.goto('./');
  await expect(page.getByTestId('view-plateau')).toBeVisible();
}

// Vérifie qu'une vue, et elle seule, est affichée et signalée comme active.
async function expectActiveView(page: Page, id: string): Promise<void> {
  const views = page.locator('[data-testid^="view-"]');
  await expect(views).toHaveCount(1);
  await expect(views).toHaveAttribute('data-testid', `view-${id}`);
  await expect(page.getByTestId(`view-${id}`)).toBeVisible();

  const current = page.locator('[data-testid^="nav-"][aria-current="page"]');
  await expect(current).toHaveCount(1);
  await expect(current).toHaveAttribute('data-testid', `nav-${id}`);
}

async function focusedTestId(page: Page): Promise<string | null> {
  return page.evaluate(() => document.activeElement?.getAttribute('data-testid') ?? null);
}

// Avance au clavier jusqu'à l'élément voulu, sans jamais utiliser la souris :
// touche Tab pour avancer, Maj + Tab pour reculer.
async function tabTo(page: Page, testId: string, key: 'Tab' | 'Shift+Tab' = 'Tab'): Promise<void> {
  const maxPresses = 30;
  for (let count = 0; count < maxPresses; count += 1) {
    await page.keyboard.press(key);
    if ((await focusedTestId(page)) === testId) {
      return;
    }
  }
  throw new Error(`« ${testId} » n'a pas reçu le focus après ${maxPresses} appuis sur ${key}`);
}

test.describe('démarrage', () => {
  test("la page s'ouvre en français, sous le titre Labo Sono", async ({ page }) => {
    await openApp(page);
    await expect(page).toHaveTitle('Labo Sono');
    await expect(page.locator('html')).toHaveAttribute('lang', 'fr');
  });

  test('la barre haute affiche la marque et son sous-titre', async ({ page }) => {
    await openApp(page);
    const title = page.getByTestId('app-title');
    await expect(title).toBeVisible();
    await expect(title).toContainText('Labo Sono');
    await expect(page.getByText('simulateur de sonorisation').first()).toBeVisible();
  });

  test('la vue Plateau est affichée par défaut, et elle seule', async ({ page }) => {
    await openApp(page);
    await expectActiveView(page, 'plateau');
  });

  test("la navigation propose les cinq vues du PRD, dans l'ordre, avec leurs libellés exacts", async ({
    page,
  }) => {
    await openApp(page);
    const buttons = page.locator('[data-testid^="nav-"]');
    await expect(buttons).toHaveCount(5);
    await expect(buttons).toHaveText(VIEWS.map((view) => view.label));
    for (const view of VIEWS) {
      await expect(page.getByTestId(`nav-${view.id}`)).toBeVisible();
      await expect(page.getByTestId(`nav-${view.id}`)).toHaveText(view.label);
    }
  });

  test("la barre d'état annonce le moteur et la disponibilité hors ligne", async ({ page }) => {
    await openApp(page);
    await expect(page.getByTestId('engine-status')).toBeVisible();
    await expect(page.getByTestId('engine-status')).toHaveAttribute(
      'data-state',
      /^(starting|ready|error)$/,
    );
    await expect(page.getByTestId('offline-status')).toBeVisible();
    await expect(page.getByTestId('offline-status')).toHaveAttribute(
      'data-state',
      /^(pending|ready|unsupported|error)$/,
    );
  });
});

test.describe('navigation à la souris', () => {
  for (const view of VIEWS) {
    test(`un clic sur « ${view.label} » affiche cette vue, et elle seule`, async ({ page }) => {
      await openApp(page);
      await page.getByTestId(`nav-${view.id}`).click();
      await expectActiveView(page, view.id);
    });
  }

  // Vues encore à livrer : une page d'attente, avec leur titre et le lot attendu.
  for (const view of VIEWS.filter((candidate) => candidate.id !== 'plateau')) {
    test(`la vue « ${view.label} » affiche son titre et le lot qui la livre`, async ({ page }) => {
      await openApp(page);
      await page.getByTestId(`nav-${view.id}`).click();
      const container = page.getByTestId(`view-${view.id}`);

      const heading = container.locator('h1');
      await expect(heading).toHaveCount(1);
      await expect(heading).toBeVisible();
      await expect(heading).toContainText(view.label);

      // La phrase d'attente cite le ou les lots qui livrent la vue.
      for (const lot of view.lots) {
        await expect(container).toContainText(new RegExp(`\\b${lot}\\b`));
      }
    });
  }

  test('la vue « Plateau » est livrée : palette, plan et inspecteur, sans phrase d’attente', async ({
    page,
  }) => {
    await openApp(page);
    await page.getByTestId('nav-plateau').click();
    const container = page.getByTestId('view-plateau');
    await expect(container).toBeVisible();
    for (const id of ['plateau', 'palette', 'plan', 'inspector']) {
      await expect(page.getByTestId(id)).toBeVisible();
    }
    // La phrase d'attente du lot L0 (« arrive au lot L2 ») a disparu.
    await expect(container).not.toContainText(/\bL2\b/);
  });

  test("on passe d'une vue à l'autre dans les deux sens, sans perdre la barre haute", async ({
    page,
  }) => {
    await openApp(page);
    const order = ['memo', 'console', 'exercices', 'racks', 'plateau', 'racks', 'memo', 'plateau'];
    for (const id of order) {
      await page.getByTestId(`nav-${id}`).click();
      await expectActiveView(page, id);
      await expect(page.getByTestId('app-title')).toBeVisible();
      await expect(page.locator('[data-testid^="nav-"]')).toHaveCount(5);
    }
  });

  test('un clic sur la vue déjà active la laisse affichée', async ({ page }) => {
    await openApp(page);
    await page.getByTestId('nav-plateau').click();
    await expectActiveView(page, 'plateau');
  });
});

test.describe('navigation au clavier', () => {
  for (const view of VIEWS) {
    test(`Tab puis Entrée ouvre la vue « ${view.label} »`, async ({ page }) => {
      await openApp(page);
      await tabTo(page, `nav-${view.id}`);
      await page.keyboard.press('Enter');
      await expectActiveView(page, view.id);
    });
  }

  test("la barre d'espace active aussi un bouton de navigation", async ({ page }) => {
    await openApp(page);
    await tabTo(page, 'nav-racks');
    await page.keyboard.press('Space');
    await expectActiveView(page, 'racks');
  });

  test('un parcours complet au clavier ouvre les cinq vues, en avançant puis en reculant', async ({
    page,
  }) => {
    await openApp(page);
    // Tab pour avancer jusqu'à la dernière vue, puis Maj + Tab pour revenir une à une à la première.
    await tabTo(page, 'nav-memo');
    await page.keyboard.press('Enter');
    await expectActiveView(page, 'memo');

    for (const id of ['exercices', 'racks', 'console', 'plateau']) {
      await tabTo(page, `nav-${id}`, 'Shift+Tab');
      await page.keyboard.press('Enter');
      await expectActiveView(page, id);
    }
  });

  test('le sélecteur de thème est atteignable au clavier', async ({ page }) => {
    await openApp(page);
    await tabTo(page, 'theme-select');
    await expect(page.getByTestId('theme-select')).toBeFocused();
  });
});
