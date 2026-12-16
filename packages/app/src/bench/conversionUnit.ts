// Unité rendue par une suite de conversions (contrat du lot L1, partie 8, points 46 et 56).
//
// Un cas de conversion donne une suite de fonctions du moteur et une valeur attendue, avec son
// unité. Le banc compare l'unité que rend la dernière fonction à l'unité attendue avant d'afficher
// quoi que ce soit : une valeur en volts ne se lit pas comme un niveau en dBu, même quand les
// deux nombres sont proches.
//
// Module pur : ni Worker ni DOM. Il ne calcule rien, il ne lit que le nom des fonctions.
import type { ConversionName } from '@labo-sono/content';

// Unités que rendent les fonctions de conversion du moteur.
export type ConversionUnit = 'dBu' | 'dBV' | 'dBFS' | 'dB' | 'dB SPL' | 'V' | 'Pa' | 'Ω';

// Unité rendue par chaque fonction (contrat, partie 2.8). La table suit le type ConversionName :
// une fonction ajoutée au contenu sans son unité ne compile pas.
const RETURNED_UNIT = {
  voltsToDbu: 'dBu',
  dbuToVolts: 'V',
  voltsToDbv: 'dBV',
  dbvToVolts: 'V',
  dbvToDbu: 'dBu',
  dbuToDbv: 'dBV',
  dbuToDbfs: 'dBFS',
  dbfsToDbu: 'dBu',
  splToPascal: 'Pa',
  pascalToSpl: 'dB SPL',
  dividerLossDb: 'dB',
  parallelOhm: 'Ω',
} satisfies Record<ConversionName, ConversionUnit>;

// La table connaît-elle cette fonction ? Les données viennent d'un fichier : le type ne suffit pas.
function returnedUnit(fn: string): ConversionUnit | null {
  const units: Partial<Record<string, ConversionUnit>> = RETURNED_UNIT;
  return Object.hasOwn(RETURNED_UNIT, fn) ? (units[fn] ?? null) : null;
}

// Rend null quand l'unité rendue par la dernière fonction de la suite est l'unité attendue.
// Sinon, rend la phrase affichée par le banc sous « Lecture impossible : ».
export function checkConversionUnit(
  steps: readonly { fn: ConversionName }[],
  expectedUnit: string,
): string | null {
  const last = steps.at(-1);
  if (last === undefined) {
    return 'La suite de conversions est vide : aucune fonction ne rend de valeur.';
  }
  const unit = returnedUnit(last.fn);
  if (unit === null) {
    return `La fonction « ${last.fn} » n'a pas d'unité connue du banc.`;
  }
  if (unit !== expectedUnit) {
    return `La suite de conversions rend une valeur en ${unit}, le cahier attend une valeur en ${expectedUnit}.`;
  }
  return null;
}
