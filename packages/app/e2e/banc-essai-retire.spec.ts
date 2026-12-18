// Le banc d'essai du moteur a disparu (D-025 ; contrat du lot L2, partie 4.1).
//
// « Le banc d'essai du moteur est retiré : src/bench/, src/engine/benchProtocol.ts,
// src/worker/benchConversion.ts, leurs accroches, leurs parcours et leurs captures. Les 50 cas
// restent prouvés par packages/content/tests/reference-cases.test.ts. »
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { expect, test } from '@playwright/test';
import { askEngineWorker, watchEngineWorker } from './support/engine-worker';
import { LOCAL_FILE, openLocalPlateau, openPlateau } from './support/plateau';
import { capturesDir, REPO_DIR } from './support/screen';

const APP_DIR = path.join(REPO_DIR, 'packages/app');
const VIEWS = ['plateau', 'console', 'racks', 'exercices', 'memo'] as const;

// Traces du banc dans un texte : son message au Worker, ses identifiants de test, son titre.
const BENCH_TRACES = [
  /bench-conversion/,
  /bench-case/,
  /bench-open/,
  /EngineBench/,
  /banc d.essai/i,
];

// Fichiers de texte d'un dossier, sous-dossiers compris.
function textFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true, recursive: true })
    .filter((entry) => entry.isFile() && /\.(html|js|css|json|webmanifest)$/.test(entry.name))
    .map((entry) => path.join(entry.parentPath, entry.name));
}

test.describe("le banc d'essai est retiré de l'interface", () => {
  for (const view of VIEWS) {
    test(`la vue « ${view} » n'a plus ni bouton ni tableau du banc`, async ({ page }) => {
      await openPlateau(page);
      await page.getByTestId(`nav-${view}`).click();
      await expect(page.getByTestId(`view-${view}`)).toBeVisible();
      await expect(page.getByTestId('bench-open')).toHaveCount(0);
      await expect(page.locator('[data-testid^="bench-"]')).toHaveCount(0);
      await expect(page.getByText(/banc d.essai/i)).toHaveCount(0);
    });
  }

  test('dans la version locale non plus', async ({ page }) => {
    await openLocalPlateau(page);
    await expect(page.locator('[data-testid^="bench-"]')).toHaveCount(0);
    await expect(page.getByText(/banc d.essai/i)).toHaveCount(0);
  });
});

test.describe("le banc d'essai est retiré du Worker", () => {
  test('le Worker ne calcule plus le message « bench-conversion »', async ({ page }) => {
    await watchEngineWorker(page);
    await openPlateau(page);
    // 0,775 V vaut 0 dBu : au lot L1, le Worker répondait « bench-conversion-result ».
    const answer = await askEngineWorker(page, {
      id: 900_001,
      type: 'bench-conversion',
      steps: [{ fn: 'voltsToDbu', args: [0.775] }],
    });
    // Message inconnu : une réponse « error », ou pas de réponse du tout.
    expect([null, 'error']).toContain(answer);
    // Le moteur n'en est pas troublé.
    await expect(page.getByTestId('engine-status')).toHaveAttribute('data-state', 'ready');
  });
});

test.describe("le banc d'essai est retiré des fichiers", () => {
  test('la PWA construite ne contient plus aucune trace du banc', () => {
    const dist = path.join(APP_DIR, 'dist');
    expect(existsSync(dist), `dossier absent : ${dist}`).toBe(true);
    const files = textFiles(dist);
    expect(files.length).toBeGreaterThan(3);
    // Aucun fichier ne porte le nom du banc.
    expect(files.filter((file) => /bench/i.test(path.basename(file)))).toEqual([]);
    for (const file of files) {
      const text = readFileSync(file, 'utf8');
      for (const trace of BENCH_TRACES) {
        expect(trace.test(text), `${path.relative(APP_DIR, file)} contient ${String(trace)}`).toBe(
          false,
        );
      }
    }
  });

  test('la version locale ne contient plus aucune trace du banc', () => {
    expect(existsSync(LOCAL_FILE), `fichier absent : ${LOCAL_FILE}`).toBe(true);
    const text = readFileSync(LOCAL_FILE, 'utf8');
    for (const trace of BENCH_TRACES) {
      expect(trace.test(text), `labo-sono.html contient ${String(trace)}`).toBe(false);
    }
  });

  test('les sources du banc ont disparu du paquet', () => {
    for (const gone of [
      'src/bench',
      'src/engine/benchProtocol.ts',
      'src/worker/benchConversion.ts',
      'e2e/banc-essai.spec.ts',
      'e2e/banc-essai-preuve.spec.ts',
      'e2e/support/bench.ts',
      'e2e/support/proof.ts',
      'e2e/support/wire.ts',
    ]) {
      expect(existsSync(path.join(APP_DIR, gone)), `${gone} existe encore`).toBe(false);
    }
  });

  test('les captures du banc ont disparu de docs/captures', () => {
    for (const lot of ['L0', 'L1', 'L2']) {
      const dir = capturesDir(lot);
      const files = existsSync(dir) ? readdirSync(dir) : [];
      expect(
        files.filter((file) => /banc/i.test(file)),
        `docs/captures/${lot}`,
      ).toEqual([]);
    }
  });
});
