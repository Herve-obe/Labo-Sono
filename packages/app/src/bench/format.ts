// Écriture des nombres du banc d'essai (contrat du lot L1, partie 4 et partie 7, point 22).
//
// Nombres à la française : virgule décimale, deux décimales, unité séparée par une espace
// insécable. Signes : « + » devant un niveau positif (dBu, dBV, dBFS) ; pas de « + » devant un
// écart ou un gain (dB) ; tiret simple devant tout négatif ; zéro écrit « 0,00 », sans signe.
import type { ExpectedResult } from '@labo-sono/content';

export type BenchUnit = ExpectedResult['unit'];

const NO_BREAK_SPACE = '\u00a0';

export function formatValue(value: number, unit: BenchUnit): string {
  const magnitude = Math.abs(value).toFixed(2);
  // Une valeur qui s'arrondit à zéro perd son signe : ni « -0,00 » ni « +0,00 ».
  const isZero = Number(magnitude) === 0;
  let sign = '';
  if (!isZero && value < 0) {
    sign = '-';
  } else if (!isZero && unit !== 'dB') {
    sign = '+';
  }
  return `${sign}${magnitude.replace('.', ',')}${NO_BREAK_SPACE}${unit}`;
}

// Nombre sans unité ni décimales imposées, avec une virgule : la tolérance « 0,1 ».
export function formatPlain(value: number): string {
  return String(value).replace('.', ',');
}
