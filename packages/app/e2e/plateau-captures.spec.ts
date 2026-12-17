// Captures du lot L2, à 1280 × 720 et à 1920 × 1080, rangées dans docs/captures/L2/ (contrat du
// lot L2, partie 4.7 et partie 5, point 6 ; D-038).
//
// « Plateau vide ; chaîne du critère câblée, thème clair et thème sombre ; choix du câble ouvert ;
// inspecteur d'un appareil en défaut ; sonde posée ; version locale avec la chaîne câblée. »
// « Captures reproductibles à l'octet. »
import { expect, test } from '@playwright/test';
import type { Page, TestInfo } from '@playwright/test';
import {
  buildCriterionChain,
  buildVoiceLine,
  openLocalPlateau,
  openPlateau,
  reloadPlateau,
  STORAGE_KEY,
  VOICE_LINE_POSITIONS,
} from './support/plateau';
import type { Plateau } from './support/plateau';
import { capture, pngSize, projectSize, settle, snapshot } from './support/screen';

const LOT = 'L2';

// La chaîne du critère compte 33 gestes : ces parcours sont plus longs que les autres.
test.describe.configure({ timeout: 90_000 });

// Ouvre le plateau de la PWA dans le thème voulu, et attend la barre d'état définitive.
async function openIn(page: Page, theme: 'light' | 'dark'): Promise<Plateau> {
  const plateau = await openPlateau(page);
  await page.getByTestId('theme-select').selectOption(theme);
  await expect(page.locator('html')).toHaveAttribute('data-theme', theme);
  await expect(page.getByTestId('offline-status')).toHaveAttribute('data-state', 'ready', {
    timeout: 30_000,
  });
  return plateau;
}

// Écrit la capture, vérifie sa taille, puis vérifie qu'une seconde image du même écran lui est
// identique à l'octet près.
async function captureStable(page: Page, testInfo: TestInfo, name: string): Promise<Buffer> {
  await settle(page);
  const image = await capture(page, testInfo, LOT, name);
  expect(pngSize(image)).toEqual(projectSize(testInfo));
  await settle(page);
  expect((await snapshot(page)).equals(image), `${name} : deux images de suite diffèrent`).toBe(
    true,
  );
  return image;
}

// Scène de la sonde : une voix visée par un micro, une entrée micro, une sonde sur le câble.
async function buildProbeScene(plateau: Plateau): Promise<string> {
  const line = await buildVoiceLine(plateau, { aim: true });
  const probe = await plateau.addProbe(line.cable);
  await plateau.page.keyboard.press('Escape');
  await expect(plateau.inspector).toHaveAttribute('data-kind', 'none');
  await expect(plateau.page.getByTestId(`probe-${probe}-peak`)).toContainText('dBu');
  return probe;
}

// Image du plan seul, écran stabilisé.
async function planImage(plateau: Plateau): Promise<Buffer> {
  await settle(plateau.page);
  const frame = await plateau.plan.boundingBox();
  if (frame === null) {
    throw new Error("le plan n'a pas de rectangle à l'écran");
  }
  return plateau.page.screenshot({
    animations: 'disabled',
    caret: 'hide',
    scale: 'css',
    clip: {
      x: Math.ceil(frame.x),
      y: Math.ceil(frame.y),
      width: Math.floor(frame.width) - 1,
      height: Math.floor(frame.height) - 1,
    },
  });
}

test.describe('captures du lot L2', () => {
  test('plateau vide', async ({ page }, testInfo) => {
    const plateau = await openIn(page, 'light');
    expect(await plateau.objectIds('device')).toEqual([]);
    await captureStable(page, testInfo, 'plateau-vide-clair');
  });

  for (const theme of [
    { id: 'light', name: 'clair' },
    { id: 'dark', name: 'sombre' },
  ] as const) {
    test(`chaîne du critère câblée, thème ${theme.name}`, async ({ page }, testInfo) => {
      const plateau = await openIn(page, theme.id);
      const chain = await buildCriterionChain(plateau);
      await plateau.expectStatus({ device: chain.speakerLeft, port: 'in' }, 'ok');
      await plateau.expectStatus({ device: chain.speakerRight, port: 'in' }, 'ok');
      await page.keyboard.press('Escape');
      await expect(plateau.inspector).toHaveAttribute('data-kind', 'none');
      await captureStable(page, testInfo, `chaine-critere-${theme.name}`);
    });
  }

  test('les captures claire et sombre de la chaîne sont deux images différentes', async ({
    page,
  }) => {
    const plateau = await openIn(page, 'light');
    await buildVoiceLine(plateau, { aim: true });
    await page.keyboard.press('Escape');
    await settle(page);
    const light = await snapshot(page);
    await page.getByTestId('theme-select').selectOption('dark');
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
    await settle(page);
    const dark = await snapshot(page);
    expect(light.equals(dark)).toBe(false);
  });

  test('choix du câble ouvert', async ({ page }, testInfo) => {
    const plateau = await openIn(page, 'light');
    const microphone = await plateau.poseDevice(
      'mic-dynamic-vocal',
      VOICE_LINE_POSITIONS.microphone,
    );
    const input = await plateau.poseDevice('input-mic', VOICE_LINE_POSITIONS.input);
    await plateau.link({ device: microphone, port: 'out' }, { device: input, port: 'in' });
    await expect(plateau.chooser).toBeVisible();
    await expect(page.getByTestId('cable-option-xlr3-mf')).toBeVisible();
    await captureStable(page, testInfo, 'choix-cable');
    // La capture montre bien le choix : il est resté ouvert.
    await expect(plateau.chooser).toBeVisible();
  });

  test("inspecteur d'un appareil en défaut", async ({ page }, testInfo) => {
    const plateau = await openIn(page, 'light');
    // Guitare passive branchée sur une entrée micro par un adaptateur jack vers XLR : niveau et
    // impédance inadaptés (PRD, section 4, « erreur plausible »).
    const guitar = await plateau.poseDevice('electric-guitar-passive', { xM: 6, yM: 3 });
    const input = await plateau.poseDevice('input-mic', { xM: 8.5, yM: 3 });
    await plateau.connect({ device: guitar, port: 'out' }, { device: input, port: 'in' });
    await plateau.selectDevice(input);
    await expect(page.getByTestId('inspector-faults')).toContainText(/niveau inadapté/i);
    await captureStable(page, testInfo, 'inspecteur-defaut');
  });

  test('sonde posée', async ({ page }, testInfo) => {
    const plateau = await openIn(page, 'light');
    const probe = await buildProbeScene(plateau);
    await expect(plateau.probe(probe)).toBeVisible();
    await captureStable(page, testInfo, 'sonde');
  });

  test('version locale avec la chaîne câblée', async ({ page }, testInfo) => {
    const plateau = await openLocalPlateau(page);
    const chain = await buildCriterionChain(plateau);
    await plateau.expectStatus({ device: chain.speakerLeft, port: 'in' }, 'ok');
    await plateau.expectStatus({ device: chain.speakerRight, port: 'in' }, 'ok');
    await page.keyboard.press('Escape');
    await expect(plateau.inspector).toHaveAttribute('data-kind', 'none');
    await captureStable(page, testInfo, 'version-locale-chaine');
  });
});

test.describe("captures reproductibles à l'octet", () => {
  test('la même scène, refaite sur un plateau neuf, donne la même image', async ({ page }) => {
    const first = await openIn(page, 'light');
    await buildProbeScene(first);
    await settle(page);
    const before = await snapshot(page);

    // Plateau neuf : la sauvegarde est retirée, puis la page rechargée.
    await page.evaluate((key) => {
      localStorage.removeItem(key);
    }, STORAGE_KEY);
    const second = await reloadPlateau(first);
    expect(await second.objectIds('device')).toEqual([]);
    await buildProbeScene(second);
    await settle(page);
    const after = await snapshot(page);
    expect(after.equals(before)).toBe(true);
  });

  test('le plan relu depuis la sauvegarde locale est dessiné à l’identique', async ({ page }) => {
    const first = await openIn(page, 'light');
    const probe = await buildProbeScene(first);
    const before = await planImage(first);

    // Après le rechargement, l'historique est vide et la barre d'outils le montre : la comparaison
    // porte sur le plan seul.
    const second = await reloadPlateau(first);
    await expect(second.probe(probe)).toBeVisible();
    await expect(page.getByTestId(`probe-${probe}-peak`)).toContainText('dBu');
    const after = await planImage(second);
    expect(after.equals(before)).toBe(true);
  });
});
