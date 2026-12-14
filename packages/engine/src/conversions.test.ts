// Tests unitaires des conversions : cas limites que les tests d'acceptation
// (tests/l1-conversions.test.ts) ne couvrent pas.
import { describe, expect, it } from 'vitest';
import { dividerLossDb, parallelOhm } from './conversions';

describe('pont diviseur : cas limites', () => {
  it('une charge infinie (rien de branché) ne fait rien perdre', () => {
    expect(dividerLossDb(200, Number.POSITIVE_INFINITY)).toBe(0);
  });

  it('une source et une charge nulles ne donnent pas NaN', () => {
    expect(dividerLossDb(0, 0)).toBe(0);
  });

  it('une charge nulle sous une source réelle donne un niveau infiniment bas', () => {
    expect(dividerLossDb(200, 0)).toBe(Number.NEGATIVE_INFINITY);
  });
});

describe('charges en parallèle : cas limites', () => {
  it('sans impédance, la charge est infinie', () => {
    expect(parallelOhm()).toBe(Number.POSITIVE_INFINITY);
  });

  it('une impédance infinie ne compte pas', () => {
    expect(parallelOhm(2000, Number.POSITIVE_INFINITY)).toBeCloseTo(2000, 9);
  });

  it('une impédance nulle court-circuite les autres', () => {
    expect(parallelOhm(2000, 0)).toBe(0);
  });
});
