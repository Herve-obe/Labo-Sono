// Passage d'un cas de référence par le moteur (banc d'essai provisoire du lot L1, D-025).
//
// Le cas est envoyé au moteur, dans le Worker : une installation par la requête « evaluate », une
// suite de conversions par le message provisoire du banc. L'interface ne calcule aucun niveau :
// elle lit les sondes dans l'état rendu, puis retranche la valeur attendue de la valeur calculée.
import { engineSettings } from '@labo-sono/content';
import type { ReferenceCase } from '@labo-sono/content';
import type { EngineClient } from '../engine/client';
import { EngineResponseError } from '../engine/engineResponseError';
import { checkConversionUnit } from './conversionUnit';
import type { BenchUnit } from './format';
import { readProbe, unitFits } from './probes';

// Marge de la comparaison à la tolérance, en dB (contrat, partie 8, point 45). En nombres
// flottants, un écart de 0,1 dB ne vaut pas toujours 0,1 : -17,9 - (-18) donne 0,10000000000000142.
const ROUNDING_MARGIN_DB = 1e-9;

// Un résultat du cas : la grandeur du cahier, la valeur attendue, la valeur calculée et leur écart.
export interface BenchValue {
  label: string;
  unit: BenchUnit;
  expected: number;
  computed: number;
  // Valeur calculée moins valeur attendue, en dB.
  delta: number;
}

// Origine d'un cas non calculé (contrat, partie 8, point 47) : « engine » pour une réponse « error »
// du moteur, « bench » pour une faute de lecture du banc (port introuvable, grandeur ou unité qui
// n'est pas celle du cahier, réponse qui n'arrive pas).
export type ErrorOrigin = 'engine' | 'bench';

export interface CaseError {
  origin: ErrorOrigin;
  message: string;
}

// Issue d'un cas : retrouvé, en écart, ou non calculé.
export type CaseOutcome =
  { status: 'pass' | 'fail'; values: BenchValue[] } | { status: 'fail'; error: CaseError };

// Un écart est-il dans la tolérance ? À la tolérance exactement, il l'est (point 45).
function withinTolerance(deltaDb: number, toleranceDb: number): boolean {
  return Math.abs(deltaDb) <= toleranceDb + ROUNDING_MARGIN_DB;
}

// Valeurs calculées par le moteur, une par résultat attendu, dans l'ordre.
async function computeCase(engine: EngineClient, testCase: ReferenceCase): Promise<number[]> {
  if (testCase.kind === 'conversion') {
    // L'unité que rend la suite est contrôlée avant tout envoi : si ce n'est pas celle du cahier,
    // le cas n'est pas calculé (point 46).
    const refusal = checkConversionUnit(testCase.steps, testCase.expected[0].unit);
    if (refusal !== null) {
      throw new Error(refusal);
    }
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

// Fait calculer un cas et le compare au cahier. La promesse n'est jamais rompue : une erreur donne
// un cas en échec, avec son message et son origine.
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
    // Le verdict se rend sur l'écart complet, pas sur l'écart arrondi à l'affichage (point 59).
    const found = values.every((value) => withinTolerance(value.delta, toleranceDb));
    return { status: found ? 'pass' : 'fail', values };
  } catch (error) {
    // Seule une réponse « error » du moteur lui est attribuée. Tout le reste est une lecture que
    // le banc n'a pas pu faire.
    return {
      status: 'fail',
      error: {
        origin: error instanceof EngineResponseError ? 'engine' : 'bench',
        message: error instanceof Error ? error.message : "Le moteur n'a pas répondu.",
      },
    };
  }
}
