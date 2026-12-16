// Preuve que la valeur « Calculé » du banc d'essai vient du moteur (contrat du lot L1, partie 8,
// point 44) : « Ils comptent les messages échangés avec le Worker (34 requêtes evaluate et 16
// bench-conversion, autant de réponses), faussent une réponse et attendent un cas "Non retrouvé",
// provoquent une réponse error et attendent le message sans valeur calculée. La preuve vaut pour la
// PWA et pour la version locale. »
//
// Ces parcours sont communs aux deux formes de l'application : chacun reçoit la fonction qui ouvre
// la page (site servi, ou fichier ouvert en file://).
import { expect } from '@playwright/test';
import type { Page } from '@playwright/test';
import { NOTEBOOK_CASES, displayedValues, expectAllCasesPass, openBench, plain } from './bench';
import {
  CONVERSION_CASE_IDS,
  INSTALLATION_CASE_IDS,
  caseIdsOfType,
  countOfType,
  installWire,
  levelProbe,
  readWire,
} from './wire';
import type { TamperRule } from './wire';

export type OpenApp = (page: Page) => Promise<void>;

// Contrat, point 44 : 34 cas sont des installations (requête « evaluate »), 16 des suites de
// conversions (message « bench-conversion »). 34 + 16 = 50.
export const EVALUATE_COUNT = 34;
export const CONVERSION_COUNT = 16;

export const VERDICT_FOUND = 'Retrouvé';
export const VERDICT_NOT_FOUND = 'Non retrouvé';
export const NOT_COMPUTED = 'Non calculé';

const ROWS = '[data-testid^="bench-case-"][data-status]';

// Premier résultat attendu d'un cas, lu dans le cahier validé.
export function notebookValue(caseId: number): number {
  const value = NOTEBOOK_CASES.find((entry) => entry.id === caseId)?.results[0]?.value;
  if (value === undefined) {
    throw new Error(`cas ${caseId} absent du cahier`);
  }
  return value;
}

// Texte d'une cellule du banc, ramené à des caractères simples.
export async function cellText(page: Page, caseId: number, cell: string): Promise<string> {
  const locator = page.getByTestId(`bench-case-${caseId}-${cell}`);
  await expect(locator).toHaveCount(1);
  return plain(await locator.innerText());
}

// État du banc une fois les réponses remises : les cas « failed » sont en échec, les cas
// « pending » restent en attente (réponse perdue), tous les autres sont retrouvés.
export async function expectOutcome(
  page: Page,
  failed: number[],
  pending: number[] = [],
): Promise<void> {
  const passed = 50 - failed.length - pending.length;
  await expect(page.locator(ROWS)).toHaveCount(50);
  for (const id of failed) {
    await expect(page.getByTestId(`bench-case-${id}`)).toHaveAttribute('data-status', 'fail');
  }
  for (const id of pending) {
    await expect(page.getByTestId(`bench-case-${id}`)).toHaveAttribute('data-status', 'pending');
  }
  await expect(page.locator(`${ROWS}[data-status="pass"]`)).toHaveCount(passed);
  await expect(page.locator(`${ROWS}[data-status="fail"]`)).toHaveCount(failed.length);
  await expect(page.locator(`${ROWS}[data-status="pending"]`)).toHaveCount(pending.length);
  await expect(page.getByTestId('bench-summary')).toHaveAttribute('data-passed', String(passed));
}

// Chaque règle a bien touché la réponse du cas visé : le parcours ne passe pas à vide.
export async function expectRulesApplied(page: Page, rules: TamperRule[]): Promise<void> {
  const { applied } = await readWire(page);
  for (const rule of rules) {
    expect(
      applied.filter((entry) => entry.caseId === rule.caseId && entry.done),
      `falsification de la réponse du cas ${rule.caseId}`,
    ).toHaveLength(1);
  }
}

// Ouvre l'application avec l'écoute du Worker, puis le banc.
export async function openBenchWith(page: Page, open: OpenApp, rules: TamperRule[]): Promise<void> {
  await installWire(page, rules);
  await open(page);
  await openBench(page);
}

// Point 44, comptage : à l'ouverture du banc, 34 requêtes « evaluate » et 16 « bench-conversion »
// partent vers le Worker ; 34 réponses « state » et 16 « bench-conversion-result » en reviennent.
export async function expectBenchTalksToWorker(page: Page, open: OpenApp): Promise<void> {
  // Le cahier et le contrat s'accordent : 34 installations et 16 suites de conversions.
  expect(INSTALLATION_CASE_IDS).toHaveLength(EVALUATE_COUNT);
  expect(CONVERSION_CASE_IDS).toHaveLength(CONVERSION_COUNT);

  await installWire(page);
  await open(page);
  await expect(page.getByTestId('engine-status')).toHaveAttribute('data-state', 'ready');
  // Banc fermé : aucun cas n'est encore parti.
  const before = await readWire(page);
  expect(countOfType(before.requests, 'evaluate')).toBe(0);
  expect(countOfType(before.requests, 'bench-conversion')).toBe(0);

  await openBench(page);
  await expectAllCasesPass(page);
  const { requests, responses } = await readWire(page);
  expect(countOfType(requests, 'evaluate'), 'requêtes « evaluate »').toBe(EVALUATE_COUNT);
  expect(countOfType(requests, 'bench-conversion'), 'messages « bench-conversion »').toBe(
    CONVERSION_COUNT,
  );
  expect(countOfType(responses, 'state'), 'réponses « state »').toBe(EVALUATE_COUNT);
  expect(countOfType(responses, 'bench-conversion-result'), 'réponses de conversion').toBe(
    CONVERSION_COUNT,
  );
  expect(countOfType(responses, 'error'), 'réponses « error »').toBe(0);
  // Chaque requête porte un cas du cahier, et chaque cas est parti une fois : les 34 installations
  // par « evaluate », les 16 suites de conversions par « bench-conversion ».
  expect(caseIdsOfType(requests, 'evaluate')).toEqual(INSTALLATION_CASE_IDS);
  expect(caseIdsOfType(requests, 'bench-conversion')).toEqual(CONVERSION_CASE_IDS);
  // Chaque réponse répond à la requête d'un cas.
  expect(caseIdsOfType(responses, 'state')).toEqual(INSTALLATION_CASE_IDS);
  expect(caseIdsOfType(responses, 'bench-conversion-result')).toEqual(CONVERSION_CASE_IDS);
  // Le calcul se fait dans un Worker, qui reste prêt.
  expect(page.workers().length).toBeGreaterThan(0);
  await expect(page.getByTestId('engine-status')).toHaveAttribute('data-state', 'ready');
}

async function expectFalsifiedRow(
  page: Page,
  caseId: number,
  computed: string,
  delta: string,
): Promise<void> {
  await expectOutcome(page, [caseId]);
  expect(await cellText(page, caseId, 'computed'), `cas ${caseId}, valeur calculée`).toBe(computed);
  expect(await cellText(page, caseId, 'delta'), `cas ${caseId}, écart`).toBe(delta);
  expect(await cellText(page, caseId, 'verdict'), `cas ${caseId}, verdict`).toBe(VERDICT_NOT_FOUND);
}

// Point 44, réponse « state » faussée. Cas 29 (sonde : niveau crête du port lu par le cahier).
//   Valeur du cahier : -12,1892 dBu.
//   Niveau remis à la place de celui du moteur : -12,1892 + 0,25 = -11,9392 dBu.
//   Affichage attendu : « -11,94 dBu » ; écart : -11,9392 - (-12,1892) = 0,25 dB, soit « 0,25 dB ».
//   0,25 dB dépasse la tolérance de 0,1 dB : cas non retrouvé, 49 cas retrouvés sur 50.
export async function expectFalsifiedStateIsShown(page: Page, open: OpenApp): Promise<void> {
  const caseId = 29;
  expect(notebookValue(caseId)).toBe(-12.1892);
  const { port, level } = levelProbe(caseId);
  const rules: TamperRule[] = [
    { caseId, tamper: { kind: 'set-level', port, level, value: -12.1892 + 0.25 } },
  ];
  await openBenchWith(page, open, rules);
  await expectFalsifiedRow(page, caseId, '-11,94 dBu', '0,25 dB');
  await expectRulesApplied(page, rules);
}

// Point 44, réponse « bench-conversion-result » faussée. Cas 3.
//   Valeur du cahier : +8,2346 dBu.
//   Valeur remise à la place de celle du moteur : 8,2346 + 0,25 = 8,4846 dBu.
//   Affichage attendu : « +8,48 dBu » ; écart : 8,4846 - 8,2346 = 0,25 dB, soit « 0,25 dB ».
export async function expectFalsifiedConversionIsShown(page: Page, open: OpenApp): Promise<void> {
  const caseId = 3;
  expect(notebookValue(caseId)).toBe(8.2346);
  const rules: TamperRule[] = [{ caseId, tamper: { kind: 'set-value', value: 8.2346 + 0.25 } }];
  await openBenchWith(page, open, rules);
  await expectFalsifiedRow(page, caseId, '+8,48 dBu', '0,25 dB');
  await expectRulesApplied(page, rules);
}

export const ENGINE_ERROR_MESSAGE = 'Calcul refusé pour les besoins du parcours.';

// Une ligne en échec sans valeur calculée : ni la cellule « Calculé » ni la cellule « Écart » ne
// montrent de nombre.
export async function expectNotComputedRow(page: Page, caseId: number): Promise<void> {
  for (const cell of ['computed', 'delta']) {
    const text = await cellText(page, caseId, cell);
    expect(text, `cas ${caseId}, cellule ${cell}`).toBe(NOT_COMPUTED);
    expect(displayedValues(text), `cas ${caseId}, cellule ${cell} : aucune valeur`).toEqual([]);
  }
  expect(await cellText(page, caseId, 'verdict'), `cas ${caseId}, verdict`).toBe(VERDICT_NOT_FOUND);
}

// Point 44, réponse « error » : la ligne est en échec, sans valeur calculée, et le message du
// moteur est affiché. Cas 30 (installation) ou cas 4 (suite de conversions).
export async function expectEngineErrorIsShown(
  page: Page,
  open: OpenApp,
  caseId: number,
): Promise<void> {
  const rules: TamperRule[] = [
    { caseId, tamper: { kind: 'error', message: ENGINE_ERROR_MESSAGE } },
  ];
  await openBenchWith(page, open, rules);
  await expectOutcome(page, [caseId]);
  await expectNotComputedRow(page, caseId);
  await expect(page.getByTestId(`bench-case-${caseId}`)).toContainText(ENGINE_ERROR_MESSAGE);
  await expectRulesApplied(page, rules);
}
