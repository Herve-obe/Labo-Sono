// Passage d'un cas de référence par le moteur (banc d'essai provisoire du lot L1, D-025).
//
// Le cas est envoyé au moteur, dans le Worker : une installation par la requête « evaluate », une
// suite de conversions par le message provisoire du banc. L'interface ne calcule aucun niveau :
// elle lit les sondes dans l'état rendu, puis retranche la valeur attendue de la valeur calculée.
import { engineSettings } from '@labo-sono/content';
import type { ReferenceCase } from '@labo-sono/content';
import type { EngineClient } from '../engine/client';
import type { BenchUnit } from './format';
import { readProbe, unitFits } from './probes';

// Un résultat du cas : la grandeur du cahier, la valeur attendue, la valeur calculée et leur écart.
export interface BenchValue {
  label: string;
  unit: BenchUnit;
  expected: number;
  computed: number;
  // Valeur calculée moins valeur attendue, en dB.
  delta: number;
}

// Issue d'un cas : retrouvé, en écart, ou non calculé (le moteur a répondu par une erreur).
export type CaseOutcome =
  { status: 'pass' | 'fail'; values: BenchValue[] } | { status: 'fail'; error: string };

// Valeurs calculées par le moteur, une par résultat attendu, dans l'ordre.
async function computeCase(engine: EngineClient, testCase: ReferenceCase): Promise<number[]> {
  if (testCase.kind === 'conversion') {
    return [await engine.convert(testCase.steps)];
  }
  // Les appareils d'un cas portent les valeurs du cahier ; les réglages sont ceux du contenu.
  const state = await engine.evaluate(
    {
      equipment: testCase.equipment,
      cables: testCase.cables,
      sourceProfiles: testCase.sourceProfiles,
      settings: engineSettings,
    },
    testCase.installation,
  );
  return testCase.probes.map((probe, index) => {
    const reading = readProbe(state, probe);
    const expected = testCase.expected[index];
    if (expected === undefined || !unitFits(reading.unit, expected.unit)) {
      throw new Error(`La grandeur lue (${reading.unit}) n'est pas celle du cahier.`);
    }
    return reading.value;
  });
}

// Fait calculer un cas et le compare au cahier. La promesse n'est jamais rompue : une erreur du
// moteur donne un cas en échec, avec son message.
export async function runCase(
  engine: EngineClient,
  testCase: ReferenceCase,
  toleranceDb: number,
): Promise<CaseOutcome> {
  try {
    const computed = await computeCase(engine, testCase);
    const values = testCase.expected.map((expected, index): BenchValue => {
      const value = computed[index];
      if (value === undefined || !Number.isFinite(value)) {
        throw new Error("Le moteur n'a pas rendu de valeur pour ce résultat.");
      }
      return {
        label: expected.label,
        unit: expected.unit,
        expected: expected.value,
        computed: value,
        delta: value - expected.value,
      };
    });
    const found = values.every((value) => Math.abs(value.delta) <= toleranceDb);
    return { status: found ? 'pass' : 'fail', values };
  } catch (error) {
    return {
      status: 'fail',
      error: error instanceof Error ? error.message : "Le moteur n'a pas répondu.",
    };
  }
}
