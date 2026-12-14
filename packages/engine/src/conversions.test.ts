// Tests unitaires des conversions : cas limites que les tests d'acceptation
// (tests/l1-conversions.test.ts) ne couvrent pas. Écrits par l'agent moteur avec son code, relus
// et adoptés par le testeur (contrat du lot L1, partie 8, point 42).
//
// Formules du contrat (partie 2.8) : perte = 20 log(Zc / (Zs + Zc)) ; charges en parallèle :
// 1 / Z = somme des 1 / Zi. Les valeurs attendues sont les limites de ces formules.
import { describe, expect, it } from 'vitest';
import { dividerLossDb, parallelOhm } from './conversions';

describe('pont diviseur : cas limites', () => {
  // Zc infinie : Zc / (Zs + Zc) tend vers 1, et 20 log(1) = 0 dB.
  it('une charge infinie (rien de branché) ne fait rien perdre', () => {
    expect(dividerLossDb(200, Number.POSITIVE_INFINITY)).toBe(0);
  });

  // CHOIX HORS CONTRAT : 0 / (0 + 0) n'a pas de valeur. Le moteur rend 0 dB (une source parfaite
  // impose sa tension) ; le contrat demande seulement qu'aucun NaN n'entre dans l'état.
  it('une source et une charge nulles ne donnent pas NaN', () => {
    expect(dividerLossDb(0, 0)).toBe(0);
  });

  // Zc = 0 Ω sous 200 Ω : 0 / 200 = 0, et 20 log(0) = moins l'infini.
  it('une charge nulle sous une source réelle donne un niveau infiniment bas', () => {
    expect(dividerLossDb(200, 0)).toBe(Number.NEGATIVE_INFINITY);
  });
});

describe('charges en parallèle : cas limites', () => {
  // CHOIX HORS CONTRAT : sans aucune impédance, la somme des 1 / Zi vaut 0, et la formule donne
  // une charge infinie (circuit ouvert). Le contrat ne cite pas ce cas.
  it('sans impédance, la charge est infinie', () => {
    expect(parallelOhm()).toBe(Number.POSITIVE_INFINITY);
  });

  // 1 / 2000 + 1 / infini = 1 / 2000 : la charge reste de 2000 Ω.
  it('une impédance infinie ne compte pas', () => {
    expect(parallelOhm(2000, Number.POSITIVE_INFINITY)).toBeCloseTo(2000, 9);
  });

  // 1 / 0 est infini : la somme est infinie, et la charge vaut 0 Ω.
  it('une impédance nulle court-circuite les autres', () => {
    expect(parallelOhm(2000, 0)).toBe(0);
  });
});
