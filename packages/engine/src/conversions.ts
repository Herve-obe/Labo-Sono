// Conversions de niveaux et formules de base (PRD, section 6 ; contrat du lot L1, partie 2.8).
//
// Ces fonctions n'arrondissent pas et ne bornent rien : l'arrondi est une affaire d'affichage, le
// bornage (écrêtage) est fait par le calcul de l'installation.
import { SPL_AT_1_PA, V_REF_DBU, V_REF_DBV } from './domain';

// Écart constant entre les deux échelles de tension : 0 dBV (1 V) vaut 20 log(1 / 0,775) dBu.
const DBV_TO_DBU_OFFSET = 20 * Math.log10(V_REF_DBV / V_REF_DBU);

// Niveau en dBu d'une tension efficace : 20 log(U / 0,775 V).
export function voltsToDbu(volts: number): number {
  return 20 * Math.log10(volts / V_REF_DBU);
}

// Tension efficace d'un niveau en dBu : 0,775 V × 10^(L / 20).
export function dbuToVolts(dbu: number): number {
  return V_REF_DBU * 10 ** (dbu / 20);
}

// Niveau en dBV d'une tension efficace : 20 log(U / 1 V).
export function voltsToDbv(volts: number): number {
  return 20 * Math.log10(volts / V_REF_DBV);
}

// Tension efficace d'un niveau en dBV : 1 V × 10^(L / 20).
export function dbvToVolts(dbv: number): number {
  return V_REF_DBV * 10 ** (dbv / 20);
}

// Même tension, exprimée en dBu au lieu de dBV.
export function dbvToDbu(dbv: number): number {
  return dbv + DBV_TO_DBU_OFFSET;
}

// Même tension, exprimée en dBV au lieu de dBu.
export function dbuToDbv(dbu: number): number {
  return dbu - DBV_TO_DBU_OFFSET;
}

// Niveau numérique (dBFS) qui correspond à un niveau analogique (dBu), pour un alignement donné
// (niveau en dBu qui correspond à 0 dBFS). Sans bornage : au-delà de la pleine échelle, le résultat
// est positif.
export function dbuToDbfs(dbu: number, alignmentDbuAt0Dbfs: number): number {
  return dbu - alignmentDbuAt0Dbfs;
}

// Niveau analogique (dBu) qui correspond à un niveau numérique (dBFS), pour un alignement donné.
export function dbfsToDbu(dbfs: number, alignmentDbuAt0Dbfs: number): number {
  return dbfs + alignmentDbuAt0Dbfs;
}

// Pression acoustique d'un niveau en dB SPL : 10^((L - 94) / 20) Pa.
export function splToPascal(splDb: number): number {
  return 10 ** ((splDb - SPL_AT_1_PA) / 20);
}

// Niveau en dB SPL d'une pression acoustique : 94 + 20 log(p / 1 Pa).
export function pascalToSpl(pascal: number): number {
  return SPL_AT_1_PA + 20 * Math.log10(pascal);
}

// Perte d'un pont diviseur (D-023) : 20 log(Zc / (Zs + Zc)), négative ou nulle.
// Une source sans impédance, ou une charge infinie (rien de branché), ne perd rien.
export function dividerLossDb(sourceOhm: number, loadOhm: number): number {
  if (sourceOhm === 0 || loadOhm === Number.POSITIVE_INFINITY) {
    return 0;
  }
  return 20 * Math.log10(loadOhm / (sourceOhm + loadOhm));
}

// Impédances en parallèle : 1 / (1 / Z1 + 1 / Z2 + ...). Sans argument : charge infinie.
export function parallelOhm(...impedances: number[]): number {
  let admittance = 0;
  for (const impedance of impedances) {
    admittance += 1 / impedance;
  }
  return 1 / admittance;
}

// Loi en 1/r (champ libre) : gain par rapport au niveau à 1 m, -20 log(max(d, plancher) / 1 m).
export function distanceGainDb(distanceM: number, minDistanceM: number): number {
  return -20 * Math.log10(Math.max(distanceM, minDistanceM));
}
