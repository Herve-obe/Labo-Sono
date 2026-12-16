// Banc d'essai du moteur : preuve du calcul et comportement en cas d'écart ou d'erreur (contrat du
// lot L1, partie 8, « Interface (deuxième passe du relecteur) », points 44 à 48).
//
// Les 50 cas du cahier sont tous retrouvés par le moteur : sans intervention, aucun parcours ne voit
// une ligne en échec. Ces parcours faussent donc les réponses du Worker avant qu'elles n'arrivent à
// l'application (voir support/wire.ts), sans toucher à l'application elle-même.
//
// Cas choisis : jamais 35 ni 36 (sondes « difference », où un décalage commun s'annule), jamais 27,
// 28, 46 ni 47 (deux cas qui envoient la même installation ne se distinguent pas sur le fil).
//
// Le point 44 est aussi prouvé dans la version locale (version-locale.spec.ts). Le point 46 (unité
// rendue par une suite de conversions) ne se provoque pas par les messages : la suite et l'unité
// attendue sont toutes deux dans les données embarquées par l'application.
import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import { expectAllCasesPass, plain } from './support/bench';
import {
  ENGINE_ERROR_MESSAGE,
  VERDICT_FOUND,
  VERDICT_NOT_FOUND,
  cellText,
  expectEngineErrorIsShown,
  expectFalsifiedConversionIsShown,
  expectFalsifiedStateIsShown,
  expectNotComputedRow,
  expectOutcome,
  expectRulesApplied,
  notebookValue,
  openBenchWith,
} from './support/proof';
import { levelProbe, readWire } from './support/wire';
import type { TamperRule } from './support/wire';

async function openPwa(page: Page): Promise<void> {
  await page.goto('./');
  await expect(page.getByTestId('view-plateau')).toBeVisible();
}

// Point 44 : « Les parcours prouvent que la valeur "Calculé" vient du moteur. [...] faussent une
// réponse et attendent un cas "Non retrouvé", provoquent une réponse error et attendent le message
// sans valeur calculée. » Le comptage des messages est dans banc-essai.spec.ts.
test.describe('point 44 : la valeur calculée vient de la réponse du Worker', () => {
  test('une réponse « state » décalée de +0,25 dB : cas 29 non retrouvé, valeur faussée affichée', async ({
    page,
  }) => {
    await expectFalsifiedStateIsShown(page, openPwa);
  });

  test('une réponse de conversion décalée de +0,25 dB : cas 3 non retrouvé, valeur faussée affichée', async ({
    page,
  }) => {
    await expectFalsifiedConversionIsShown(page, openPwa);
  });

  test('une réponse « error » à la place d’un état : cas 30 en échec, non calculé, message affiché', async ({
    page,
  }) => {
    await expectEngineErrorIsShown(page, openPwa, 30);
  });

  test('une réponse « error » à la place d’une conversion : cas 4 en échec, non calculé, message affiché', async ({
    page,
  }) => {
    await expectEngineErrorIsShown(page, openPwa, 4);
  });
});

// Point 45 : « un cas est retrouvé quand la valeur absolue de l'écart ne dépasse pas la tolérance ;
// à 0,1 dB exactement, il est retrouvé. La comparaison absorbe l'erreur d'arrondi des nombres
// flottants (marge de 1e-9 dB). »
//
// En nombres flottants, un écart de 0,1 dB ne vaut pas toujours 0,1 :
//   -17,9 - (-18)  = 0,10000000000000142   (au-dessus de 0,1)
//   12,1 - 12      = 0,09999999999999964   (au-dessous)
//   -14,1 - (-14)  = -0,09999999999999964  (au-dessous, en valeur absolue)
// Les trois cas sont à la tolérance : ils sont retrouvés.
interface EdgeCase {
  caseId: number;
  // Valeur du cahier, puis valeur remise à la place de celle du moteur.
  expected: number;
  answer: number;
  // Affichage attendu de la valeur remise et de l'écart.
  computed: string;
  delta: string;
}

// Suites de conversions : la réponse porte la valeur.
//   cas 5 : attendu -18 dBFS, réponse -17,9  : écart +0,1 dB
//   cas 8 : attendu +12 dBu,  réponse 12,1   : écart +0,1 dB
//   cas 6 : attendu -14 dBFS, réponse -14,1  : écart -0,1 dB
const CONVERSIONS_AT_TOLERANCE: EdgeCase[] = [
  { caseId: 5, expected: -18, answer: -17.9, computed: '-17,90 dBFS', delta: '0,10 dB' },
  { caseId: 8, expected: 12, answer: 12.1, computed: '+12,10 dBu', delta: '0,10 dB' },
  { caseId: 6, expected: -14, answer: -14.1, computed: '-14,10 dBFS', delta: '-0,10 dB' },
];

// Installations : le niveau lu par la sonde est remis à la valeur voulue.
//   cas 32 : attendu -25,5933 dBFS, niveau -25,5933 + 0,1 = -25,4933 : écart +0,1 dB
//            (en flottants : 0,10000000000000142)
//   cas 9  : attendu -51,7654 dBu,  niveau -51,7654 - 0,1 = -51,8654 : écart -0,1 dB
//            (en flottants : -0,10000000000000142)
const INSTALLATIONS_AT_TOLERANCE: EdgeCase[] = [
  {
    caseId: 32,
    expected: -25.5933,
    answer: -25.5933 + 0.1,
    computed: '-25,49 dBFS',
    delta: '0,10 dB',
  },
  {
    caseId: 9,
    expected: -51.7654,
    answer: -51.7654 - 0.1,
    computed: '-51,87 dBu',
    delta: '-0,10 dB',
  },
];

// Au-delà de la tolérance : non retrouvé.
//   cas 5 : réponse -17,89     : écart +0,11 dB
//   cas 6 : réponse -14,11     : écart -0,11 dB
//   cas 8 : réponse 12,100001  : écart +0,100001 dB, soit 1e-6 dB de trop, mille fois la marge de
//           1e-9 dB. L'écart s'affiche « 0,10 dB » : le verdict se décide sur la valeur exacte, pas
//           sur la valeur arrondie à l'affichage.
const CONVERSIONS_BEYOND_TOLERANCE: EdgeCase[] = [
  { caseId: 5, expected: -18, answer: -17.89, computed: '-17,89 dBFS', delta: '0,11 dB' },
  { caseId: 6, expected: -14, answer: -14.11, computed: '-14,11 dBFS', delta: '-0,11 dB' },
  { caseId: 8, expected: 12, answer: 12.100001, computed: '+12,10 dBu', delta: '0,10 dB' },
];

function conversionRule(edge: EdgeCase): TamperRule {
  return { caseId: edge.caseId, tamper: { kind: 'set-value', value: edge.answer } };
}

function installationRule(edge: EdgeCase): TamperRule {
  const { port, level } = levelProbe(edge.caseId);
  return { caseId: edge.caseId, tamper: { kind: 'set-level', port, level, value: edge.answer } };
}

async function expectFoundAtTolerance(page: Page, edge: EdgeCase, rule: TamperRule): Promise<void> {
  expect(notebookValue(edge.caseId)).toBe(edge.expected);
  await openBenchWith(page, openPwa, [rule]);
  await expect(page.locator('[data-testid^="bench-case-"][data-status="pending"]')).toHaveCount(0);
  await expectRulesApplied(page, [rule]);
  // La valeur affichée est bien celle de la réponse faussée, à 0,1 dB de la valeur du cahier.
  expect(await cellText(page, edge.caseId, 'computed')).toBe(edge.computed);
  expect(await cellText(page, edge.caseId, 'delta')).toBe(edge.delta);
  expect(await cellText(page, edge.caseId, 'verdict')).toBe(VERDICT_FOUND);
  await expect(page.getByTestId(`bench-case-${edge.caseId}`)).toHaveAttribute(
    'data-status',
    'pass',
  );
  await expectAllCasesPass(page);
}

test.describe('point 45 : un écart égal à la tolérance est retrouvé', () => {
  for (const edge of CONVERSIONS_AT_TOLERANCE) {
    test(`cas ${edge.caseId} : réponse à ${edge.delta} de la valeur attendue, « Retrouvé »`, async ({
      page,
    }) => {
      await expectFoundAtTolerance(page, edge, conversionRule(edge));
    });
  }

  for (const edge of INSTALLATIONS_AT_TOLERANCE) {
    test(`cas ${edge.caseId} (installation) : niveau à ${edge.delta} de la valeur attendue, « Retrouvé »`, async ({
      page,
    }) => {
      await expectFoundAtTolerance(page, edge, installationRule(edge));
    });
  }

  for (const edge of CONVERSIONS_BEYOND_TOLERANCE) {
    test(`cas ${edge.caseId} : réponse ${String(edge.answer).replace('.', ',')}, au-delà de la tolérance, « Non retrouvé »`, async ({
      page,
    }) => {
      expect(notebookValue(edge.caseId)).toBe(edge.expected);
      const rule = conversionRule(edge);
      await openBenchWith(page, openPwa, [rule]);
      await expectOutcome(page, [edge.caseId]);
      await expectRulesApplied(page, [rule]);
      expect(await cellText(page, edge.caseId, 'computed')).toBe(edge.computed);
      expect(await cellText(page, edge.caseId, 'delta')).toBe(edge.delta);
      expect(await cellText(page, edge.caseId, 'verdict')).toBe(VERDICT_NOT_FOUND);
    });
  }
});

// Point 47 : « "Erreur du moteur :" est réservé aux réponses error du moteur. Une faute de lecture
// du banc (port introuvable, grandeur ou unité qui n'est pas celle du cahier) s'affiche sous
// "Lecture impossible :". Élément du message : bench-case-<n>-error, attribut data-origin : engine
// ou bench. »
const ENGINE_PREFIX = 'Erreur du moteur : ';
const BENCH_PREFIX = 'Lecture impossible : ';

async function errorText(page: Page, caseId: number, origin: 'engine' | 'bench'): Promise<string> {
  const message = page.getByTestId(`bench-case-${caseId}-error`);
  await expect(message).toHaveCount(1);
  await expect(message).toBeVisible();
  await expect(message).toHaveAttribute('data-origin', origin);
  // Le message fait partie de la ligne du cas.
  await expect(
    page.getByTestId(`bench-case-${caseId}`).getByTestId(`bench-case-${caseId}-error`),
  ).toHaveCount(1);
  return plain(await message.innerText());
}

async function expectBenchReadingFault(page: Page, rule: TamperRule): Promise<void> {
  const { caseId } = rule;
  await openBenchWith(page, openPwa, [rule]);
  await expectOutcome(page, [caseId]);
  await expectRulesApplied(page, [rule]);
  await expectNotComputedRow(page, caseId);
  const text = await errorText(page, caseId, 'bench');
  expect(text.startsWith(BENCH_PREFIX), `message « ${text} »`).toBe(true);
  // Le préfixe est suivi d'une explication.
  expect(text.length).toBeGreaterThan(BENCH_PREFIX.length);
  // Le moteur a répondu un état valide : rien ne lui est reproché.
  const row = plain(await page.getByTestId(`bench-case-${caseId}`).innerText());
  expect(row).not.toContain('Erreur du moteur');
}

test.describe('point 47 : origine d’une erreur', () => {
  for (const caseId of [30, 4]) {
    test(`réponse « error » du moteur (cas ${caseId}) : « Erreur du moteur : », origine « engine »`, async ({
      page,
    }) => {
      const rules: TamperRule[] = [
        { caseId, tamper: { kind: 'error', message: ENGINE_ERROR_MESSAGE } },
      ];
      await openBenchWith(page, openPwa, rules);
      await expectOutcome(page, [caseId]);
      await expectRulesApplied(page, rules);
      expect(await errorText(page, caseId, 'engine')).toBe(
        `${ENGINE_PREFIX}${ENGINE_ERROR_MESSAGE}`,
      );
      const row = plain(await page.getByTestId(`bench-case-${caseId}`).innerText());
      expect(row).not.toContain('Lecture impossible');
    });
  }

  test('port lu absent de l’état rendu (cas 30) : « Lecture impossible : », origine « bench »', async ({
    page,
  }) => {
    const { port } = levelProbe(30);
    await expectBenchReadingFault(page, { caseId: 30, tamper: { kind: 'remove-port', port } });
  });

  // Cas 31 : le cahier attend des dBu ; le port lu est rendu en dBFS.
  test('unité du port lu différente de celle du cahier (cas 31) : « Lecture impossible : », origine « bench »', async ({
    page,
  }) => {
    const { port } = levelProbe(31);
    await expectBenchReadingFault(page, {
      caseId: 31,
      tamper: { kind: 'set-unit', port, unit: 'dBFS' },
    });
  });

  test('aucun message d’erreur quand les 50 cas sont retrouvés', async ({ page }) => {
    await openBenchWith(page, openPwa, []);
    await expectAllCasesPass(page);
    await expect(page.locator('[data-testid$="-error"]')).toHaveCount(0);
    const text = plain(await page.getByTestId('bench').innerText());
    expect(text).not.toContain('Erreur du moteur');
    expect(text).not.toContain('Lecture impossible');
  });
});

// Point 48 : « dès le premier cas non retrouvé, sans attendre la fin des calculs, le bilan donne le
// nombre et les numéros des cas non retrouvés. Élément bench-failed, attribut data-failed (nombre),
// texte de la forme "2 cas non retrouvés : 27, 41." ; absent quand aucun cas n'a échoué. »
//
// Les réponses des cas 9 et 41 sont décalées de +0,25 dB : le moteur retrouve ces cas à 0,1 dB
// près, l'écart affiché est donc d'au moins 0,25 - 0,1 = 0,15 dB, au-delà de la tolérance.
const SHIFT_DB = 0.25;

async function expectFailedSummary(page: Page, count: number, text: string): Promise<void> {
  const failed = page.getByTestId('bench-failed');
  await expect(failed).toBeVisible();
  await expect(failed).toHaveAttribute('data-failed', String(count));
  await expect.poll(async () => plain(await failed.innerText())).toBe(text);
  // Le bilan reste dans la fenêtre, comme « bench-summary » (partie 7, point 21).
  await expect(failed).toBeInViewport();
  await expect(page.getByTestId('bench-summary')).toBeInViewport();
}

test.describe('point 48 : bilan en cas d’échec', () => {
  // La réponse du cas 9 est retenue jusqu'à celle du cas 41 : les échecs arrivent dans l'ordre 41,
  // puis 9. Le bilan les cite dans l'ordre des numéros (et non « 41, 9 », ordre d'arrivée ou ordre
  // alphabétique).
  test('deux cas faussés : « 2 cas non retrouvés : 9, 41. », dans l’ordre des numéros', async ({
    page,
  }) => {
    const rules: TamperRule[] = [
      { caseId: 9, tamper: { kind: 'shift', db: SHIFT_DB }, deliverAfterCase: 41 },
      { caseId: 41, tamper: { kind: 'shift', db: SHIFT_DB } },
    ];
    await openBenchWith(page, openPwa, rules);
    await expectOutcome(page, [9, 41]);
    await expectRulesApplied(page, rules);
    const { delivered } = await readWire(page);
    expect(delivered.indexOf(41)).toBeLessThan(delivered.indexOf(9));
    await expectFailedSummary(page, 2, '2 cas non retrouvés : 9, 41.');
  });

  // La réponse du cas 50 est perdue : le calcul ne finit jamais, le bilan des échecs est là.
  test('le bilan des échecs n’attend pas la fin des calculs (réponse du cas 50 perdue)', async ({
    page,
  }) => {
    const rules: TamperRule[] = [
      { caseId: 9, tamper: { kind: 'shift', db: SHIFT_DB } },
      { caseId: 41, tamper: { kind: 'shift', db: SHIFT_DB } },
      { caseId: 50, tamper: { kind: 'drop' } },
    ];
    await openBenchWith(page, openPwa, rules);
    await expectOutcome(page, [9, 41], [50]);
    await expectRulesApplied(page, rules);
    await expectFailedSummary(page, 2, '2 cas non retrouvés : 9, 41.');
    await expect(page.getByTestId('bench-case-50')).toHaveAttribute('data-status', 'pending');
  });

  test('un seul cas faussé : « 1 cas non retrouvé : 9. », au singulier', async ({ page }) => {
    const rules: TamperRule[] = [{ caseId: 9, tamper: { kind: 'shift', db: SHIFT_DB } }];
    await openBenchWith(page, openPwa, rules);
    await expectOutcome(page, [9]);
    await expectRulesApplied(page, rules);
    await expectFailedSummary(page, 1, '1 cas non retrouvé : 9.');
  });

  // Un cas non calculé a pour verdict « Non retrouvé » : il compte parmi les cas non retrouvés.
  test('un cas en erreur et un cas faussé : « 2 cas non retrouvés : 4, 41. »', async ({ page }) => {
    const rules: TamperRule[] = [
      { caseId: 4, tamper: { kind: 'error', message: ENGINE_ERROR_MESSAGE } },
      { caseId: 41, tamper: { kind: 'shift', db: SHIFT_DB } },
    ];
    await openBenchWith(page, openPwa, rules);
    await expectOutcome(page, [4, 41]);
    await expectRulesApplied(page, rules);
    await expectFailedSummary(page, 2, '2 cas non retrouvés : 4, 41.');
  });

  test('« bench-failed » est absent quand les 50 cas sont retrouvés', async ({ page }) => {
    await openBenchWith(page, openPwa, []);
    await expectAllCasesPass(page);
    await expect(page.getByTestId('bench-failed')).toHaveCount(0);
  });
});
