// Unité rendue par une suite de conversions (contrat du lot L1, partie 8, points 46 et 56).
//
// Point 46 : « L'unité rendue par la dernière fonction d'une suite de conversions est comparée à
// l'unité attendue. Si elles diffèrent, le cas n'est pas calculé et un message le dit. »
//
// Point 56 : module pur packages/app/src/bench/conversionUnit.ts, sans dépendance au Worker ni au
// DOM, qui exporte
//   checkConversionUnit(steps: readonly { fn: ConversionName }[], expectedUnit: string): string | null
// Il rend null quand l'unité rendue par la dernière fonction de la suite est l'unité attendue,
// sinon le message affiché sous « Lecture impossible : ».
//
// Ce contrôle ne se provoque pas par un parcours : la suite et l'unité attendue sont toutes deux
// dans les données embarquées par l'application. Il est donc testé ici, par Vitest, en
// environnement node (tsconfig.tests.json : pas de bibliothèque DOM).
//
// L'unité rendue par une fonction se lit dans son nom (contrat, partie 3, type ConversionName) :
//   voltsToDbu, dbvToDbu, dbfsToDbu : dBu        voltsToDbv, dbuToDbv : dBV
//   dbuToDbfs : dBFS                             dividerLossDb : dB
import { describe, expect, it } from 'vitest';
import { referenceCases } from '@labo-sono/content';
import type { ConversionName, ReferenceCase } from '@labo-sono/content';
import { checkConversionUnit } from './conversionUnit';

type Steps = readonly { fn: ConversionName }[];

type ConversionCase = Extract<ReferenceCase, { kind: 'conversion' }>;

const CONVERSION_CASES = referenceCases.cases.filter(
  (entry): entry is ConversionCase => entry.kind === 'conversion',
);

// Le message de refus est une phrase française, affichée après « Lecture impossible : ».
function expectRefusal(message: string | null): void {
  expect(typeof message).toBe('string');
  const text = (message ?? '').trim();
  expect(text.length).toBeGreaterThan(0);
  // Une phrase : au moins trois mots.
  expect((text.match(/\p{L}{2,}/gu) ?? []).length).toBeGreaterThanOrEqual(3);
  // Interface en français : aucun de ces mots anglais, pris comme mots entiers.
  expect(text).not.toMatch(
    /(?<!\p{L})(the|unit|units|expected|returned|invalid|error|empty|steps?)(?!\p{L})/iu,
  );
  // Pas de tiret cadratin dans l'interface (CLAUDE.md).
  expect(text).not.toContain('\u2014');
}

describe('checkConversionUnit : les suites de conversions du cahier', () => {
  it('le cahier compte 16 suites de conversions (contrat, point 44)', () => {
    expect(CONVERSION_CASES).toHaveLength(16);
  });

  for (const entry of CONVERSION_CASES) {
    const expected = entry.expected[0];
    const last = entry.steps.at(-1)?.fn ?? 'aucune';
    it(`cas ${entry.id} : ${last} rend des ${expected.unit}, unité attendue par le cahier`, () => {
      expect(checkConversionUnit(entry.steps, expected.unit)).toBeNull();
    });
  }
});

describe("checkConversionUnit : l'unité rendue n'est pas l'unité attendue", () => {
  it('dbuToDbv rend des dBV : refusé quand le cahier attend des dBu', () => {
    const steps: Steps = [{ fn: 'dbuToDbv' }];
    expectRefusal(checkConversionUnit(steps, 'dBu'));
    // La même suite convient quand le cahier attend des dBV (cas 4 du cahier).
    expect(checkConversionUnit(steps, 'dBV')).toBeNull();
  });

  it('dbvToDbu puis dbuToDbfs rend des dBFS : refusé en dBu, la dernière fonction décide', () => {
    const steps: Steps = [{ fn: 'dbvToDbu' }, { fn: 'dbuToDbfs' }];
    // La première fonction rend des dBu, mais ce n'est pas elle qui donne le résultat.
    expectRefusal(checkConversionUnit(steps, 'dBu'));
    // La même suite convient en dBFS (cas 7 du cahier).
    expect(checkConversionUnit(steps, 'dBFS')).toBeNull();
  });

  it('dbuToDbfs puis dbfsToDbu rend des dBu : admis en dBu, refusé en dBFS', () => {
    const steps: Steps = [{ fn: 'dbuToDbfs' }, { fn: 'dbfsToDbu' }];
    expect(checkConversionUnit(steps, 'dBu')).toBeNull();
    expectRefusal(checkConversionUnit(steps, 'dBFS'));
  });

  it('dividerLossDb rend une perte en dB : refusé quand le cahier attend un niveau en dBFS', () => {
    const steps: Steps = [{ fn: 'dividerLossDb' }];
    expect(checkConversionUnit(steps, 'dB')).toBeNull();
    expectRefusal(checkConversionUnit(steps, 'dBFS'));
  });
});

describe('checkConversionUnit : suite vide', () => {
  it('une suite sans étape ne rend aucune unité : refusée', () => {
    expectRefusal(checkConversionUnit([], 'dBu'));
    expectRefusal(checkConversionUnit([], 'dB'));
  });
});

describe('checkConversionUnit : fonction pure', () => {
  it('ne modifie pas la suite reçue et rend le même résultat à chaque appel', () => {
    const steps = Object.freeze([
      Object.freeze({ fn: 'dbvToDbu' as const }),
      Object.freeze({ fn: 'dbuToDbfs' as const }),
    ]);
    expect(checkConversionUnit(steps, 'dBFS')).toBeNull();
    expect(checkConversionUnit(steps, 'dBu')).toBe(checkConversionUnit(steps, 'dBu'));
    expect(steps).toEqual([{ fn: 'dbvToDbu' }, { fn: 'dbuToDbfs' }]);
  });
});
