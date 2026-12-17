// Tests d'acceptation du lot L1 : listes de constantes et fonctions de conversion du moteur
// (contrat du lot L1, parties 2.1 et 2.8 ; PRD, section 6).
//
// Toutes les valeurs attendues viennent des définitions du PRD ou d'un calcul posé à la main dans
// le commentaire qui précède chaque test. Aucune n'est recopiée d'une sortie du moteur.
//
// Tolérances : une définition exacte (0 dBu = 0,775 V) est contrôlée à 1e-9 près ; une valeur
// posée à la main avec quatre décimales est contrôlée à 0,001 près, bien en dessous de la
// tolérance du lot (0,1 dB).
import { describe, expect, it } from 'vitest';
import {
  CONNECTION_REFUSALS,
  CONNECTORS,
  COUPLINGS,
  EFFORTS,
  FAULT_CODES,
  PHANTOM_NEEDS,
  PORT_STATUSES,
  SOURCE_KINDS,
  SPL_AT_1_PA,
  V_REF_DBU,
  V_REF_DBV,
  WARNING_CODES,
  dbfsToDbu,
  dbuToDbfs,
  dbuToDbv,
  dbuToVolts,
  dbvToDbu,
  dbvToVolts,
  distanceGainDb,
  dividerLossDb,
  parallelOhm,
  pascalToSpl,
  splToPascal,
  voltsToDbu,
  voltsToDbv,
} from '@labo-sono/engine';
import type {
  ConnectionRefusal,
  Coupling,
  Effort,
  FaultCode,
  PhantomNeed,
  PortStatus,
  SourceKind,
  WarningCode,
} from '@labo-sono/engine';

const EXACT = 1e-9;
const HAND = 1e-3;

function near(actual: number, expected: number, tolerance: number): void {
  expect(typeof actual).toBe('number');
  expect(Math.abs(actual - expected), `${actual} calculé, ${expected} attendu`).toBeLessThanOrEqual(
    tolerance,
  );
}

describe('listes de constantes du lot L1 (contrat, partie 2.1)', () => {
  it('CONNECTORS garde les 11 connecteurs du lot L0 et ajoute les trois USB à la fin (D-024)', () => {
    expect(CONNECTORS).toEqual([
      'xlr3',
      'jack635-trs',
      'jack635-ts',
      'minijack35',
      'rca',
      'speakon-nl2',
      'speakon-nl4',
      'rj45',
      'ethercon',
      'bnc',
      'multipin',
      'usb-a',
      'usb-b',
      'usb-c',
    ]);
  });

  it('PORT_STATUSES reprend les cinq états du PRD (section 6)', () => {
    // PRD, section 6 : absent, correct, trop faible, saturation, coupure.
    expect(PORT_STATUSES).toEqual(['absent', 'ok', 'low', 'clipping', 'cut']);
  });

  it("FAULT_CODES reprend les sept défauts électriques, dans l'ordre du contrat", () => {
    expect(FAULT_CODES).toEqual([
      'level-mismatch',
      'impedance',
      'phantom-missing',
      'phantom-danger',
      'unbalanced-long',
      'polarity-inverted',
      'outputs-in-parallel',
    ]);
  });

  // Lot L2 (contrat du lot L2, partie 2.1) : « loaded-source » s'ajoute à la fin de la liste.
  it('WARNING_CODES : « marge réduite » (réponse B), puis « source chargée » (lot L2)', () => {
    expect(WARNING_CODES).toEqual(['reduced-headroom', 'loaded-source']);
  });

  it('EFFORTS, PHANTOM_NEEDS, SOURCE_KINDS et COUPLINGS ont les valeurs du contrat', () => {
    expect(EFFORTS).toEqual(['low', 'medium', 'high']);
    expect(PHANTOM_NEEDS).toEqual(['required', 'tolerated', 'danger']);
    expect(SOURCE_KINDS).toEqual(['acoustic', 'electric']);
    expect(COUPLINGS).toEqual(['passive', 'active']);
  });

  it('CONNECTION_REFUSALS liste les quatre motifs de refus (contrat, partie 2.8)', () => {
    expect(CONNECTION_REFUSALS).toEqual([
      'unknown-reference',
      'port-occupied',
      'connector-mismatch',
      'gender-mismatch',
    ]);
  });

  it('aucune liste ne contient de doublon', () => {
    const lists: readonly (readonly string[])[] = [
      CONNECTORS,
      PORT_STATUSES,
      FAULT_CODES,
      WARNING_CODES,
      EFFORTS,
      PHANTOM_NEEDS,
      SOURCE_KINDS,
      COUPLINGS,
      CONNECTION_REFUSALS,
    ];
    for (const list of lists) {
      expect(Array.isArray(list)).toBe(true);
      expect(new Set(list).size).toBe(list.length);
    }
  });

  it('chaque liste a son type dérivé', () => {
    // Affectations contrôlées à la compilation (pnpm typecheck).
    const status: PortStatus = 'clipping';
    const fault: FaultCode = 'outputs-in-parallel';
    const warning: WarningCode = 'reduced-headroom';
    const effort: Effort = 'medium';
    const need: PhantomNeed = 'danger';
    const kind: SourceKind = 'acoustic';
    const coupling: Coupling = 'passive';
    const refusal: ConnectionRefusal = 'port-occupied';
    expect(PORT_STATUSES).toContain(status);
    expect(FAULT_CODES).toContain(fault);
    expect(WARNING_CODES).toContain(warning);
    expect(EFFORTS).toContain(effort);
    expect(PHANTOM_NEEDS).toContain(need);
    expect(SOURCE_KINDS).toContain(kind);
    expect(COUPLINGS).toContain(coupling);
    expect(CONNECTION_REFUSALS).toContain(refusal);
  });
});

describe('constantes de définition (PRD, section 6)', () => {
  it('0 dBu = 0,775 V eff.', () => {
    expect(V_REF_DBU).toBe(0.775);
  });

  it('0 dBV = 1 V eff.', () => {
    expect(V_REF_DBV).toBe(1);
  });

  it('94 dB SPL = 1 Pa', () => {
    expect(SPL_AT_1_PA).toBe(94);
  });
});

describe('tension et dBu', () => {
  // Définition : L = 20 log(U / 0,775 V).
  //   U = 0,775 V  : 20 log(1) = 0 dBu
  //   U = 7,75 V   : 20 log(10) = +20 dBu
  //   U = 0,0775 V : 20 log(0,1) = -20 dBu
  it('voltsToDbu applique la définition : 0,775 V donne 0 dBu, dix fois plus donne +20 dBu', () => {
    near(voltsToDbu(0.775), 0, EXACT);
    near(voltsToDbu(7.75), 20, EXACT);
    near(voltsToDbu(0.0775), -20, EXACT);
  });

  // Calcul à la main (cahier, cas 3) : U = 2 V.
  //   2 / 0,775 = 2,580645
  //   log10(2,580645) = 0,411728
  //   20 × 0,411728 = +8,2346 dBu
  it('voltsToDbu(2 V) = +8,23 dBu', () => {
    near(voltsToDbu(2), 8.2346, HAND);
  });

  // Définition inverse : U = 0,775 V × 10^(L / 20).
  //   L = 0 dBu   : 0,775 V
  //   L = +20 dBu : 7,75 V
  //   L = -20 dBu : 0,0775 V
  // PRD, conventions : « ligne pro à +4 dBu (1,228 V eff.) ».
  //   10^(4 / 20) = 10^0,2 = 1,584893 ; 0,775 V × 1,584893 = 1,228292 V
  it('dbuToVolts applique la définition inverse ; +4 dBu donne 1,228 V', () => {
    near(dbuToVolts(0), 0.775, EXACT);
    near(dbuToVolts(20), 7.75, EXACT);
    near(dbuToVolts(-20), 0.0775, EXACT);
    near(dbuToVolts(4), 1.228292, 1e-5);
    near(dbuToVolts(4), 1.228, HAND); // valeur annoncée par le PRD
  });

  it('aller et retour : dbuToVolts(voltsToDbu(U)) rend U, et inversement', () => {
    for (const volts of [0.001, 0.002, 0.775, 1, 1.23, 2, 10]) {
      near(dbuToVolts(voltsToDbu(volts)), volts, volts * 1e-9);
    }
    for (const dbu of [-60, -51.77, -18, 0, 4, 18, 22]) {
      near(voltsToDbu(dbuToVolts(dbu)), dbu, EXACT);
    }
  });
});

describe('tension et dBV', () => {
  // Définition : L = 20 log(U / 1 V).
  //   U = 1 V : 0 dBV ; U = 10 V : +20 dBV ; U = 0,1 V : -20 dBV.
  it('voltsToDbv applique la définition : 1 V donne 0 dBV', () => {
    near(voltsToDbv(1), 0, EXACT);
    near(voltsToDbv(10), 20, EXACT);
    near(voltsToDbv(0.1), -20, EXACT);
  });

  // PRD, conventions : « ligne grand public à -10 dBV (0,316 V eff.) ».
  //   10^(-10 / 20) = 10^-0,5 = 0,316228 ; 1 V × 0,316228 = 0,316228 V
  it('dbvToVolts applique la définition inverse ; -10 dBV donne 0,316 V', () => {
    near(dbvToVolts(0), 1, EXACT);
    near(dbvToVolts(20), 10, EXACT);
    near(dbvToVolts(-10), 0.316228, 1e-5);
    near(dbvToVolts(-10), 0.316, HAND); // valeur annoncée par le PRD
  });

  it('aller et retour : dbvToVolts(voltsToDbv(U)) rend U, et inversement', () => {
    for (const volts of [0.01, 0.316, 1, 1.228, 5]) {
      near(dbvToVolts(voltsToDbv(volts)), volts, volts * 1e-9);
    }
    for (const dbv of [-40, -10, 0, 1.79, 12]) {
      near(voltsToDbv(dbvToVolts(dbv)), dbv, EXACT);
    }
  });
});

describe('dBV et dBu', () => {
  // Écart entre les deux échelles : 0 dBV = 1 V, et 1 V en dBu vaut 20 log(1 / 0,775).
  //   1 / 0,775 = 1,290323 ; log10(1,290323) = 0,110698 ; 20 × 0,110698 = 2,2140 dB
  // Donc L(dBu) = L(dBV) + 2,2140 dB.
  //   0 dBV   : +2,2140 dBu
  //   -10 dBV : -10 + 2,2140 = -7,7860 dBu (cahier, cas 2)
  it('dbvToDbu ajoute 2,21 dB : 0 dBV donne +2,21 dBu, -10 dBV donne -7,79 dBu', () => {
    near(dbvToDbu(0), 2.214, HAND);
    near(dbvToDbu(-10), -7.786, HAND);
  });

  //   0 dBu  : -2,2140 dBV
  //   +4 dBu : 4 - 2,2140 = +1,7860 dBV (cahier, cas 4)
  it('dbuToDbv retranche 2,21 dB : 0 dBu donne -2,21 dBV, +4 dBu donne +1,79 dBV', () => {
    near(dbuToDbv(0), -2.214, HAND);
    near(dbuToDbv(4), 1.786, HAND);
  });

  it('aller et retour : dbuToDbv(dbvToDbu(L)) rend L, et inversement', () => {
    for (const level of [-30, -10, 0, 4, 20]) {
      near(dbuToDbv(dbvToDbu(level)), level, EXACT);
      near(dbvToDbu(dbuToDbv(level)), level, EXACT);
    }
  });

  it('les deux chemins vers la tension concordent : dbuToVolts(dbvToDbu(L)) = dbvToVolts(L)', () => {
    for (const dbv of [-20, -10, 0, 6]) {
      near(dbuToVolts(dbvToDbu(dbv)), dbvToVolts(dbv), 1e-9);
    }
  });
});

describe('alignement numérique (PRD, section 6 : -18 dBFS correspond à 0 dBu)', () => {
  // Le niveau numérique correspondant s'obtient en retranchant l'alignement (18 dB).
  //   0 dBu   : 0 - 18 = -18 dBFS (cahier, cas 5)
  //   +4 dBu  : 4 - 18 = -14 dBFS (cahier, cas 6)
  //   +18 dBu : 18 - 18 = 0 dBFS
  it('dbuToDbfs retranche 18 dB', () => {
    near(dbuToDbfs(0, 18), -18, EXACT);
    near(dbuToDbfs(4, 18), -14, EXACT);
    near(dbuToDbfs(18, 18), 0, EXACT);
  });

  // Contrat, partie 2.8 : « sans bornage ». +20 dBu donne +2 dBFS : c'est evaluate qui borne.
  it('dbuToDbfs ne borne pas : +20 dBu donne +2 dBFS', () => {
    near(dbuToDbfs(20, 18), 2, EXACT);
  });

  //   -6 dBFS  : -6 + 18 = +12 dBu (cahier, cas 8)
  //   -18 dBFS : 0 dBu
  //   -20 dBFS : -2 dBu (cahier, cas 48)
  it('dbfsToDbu ajoute 18 dB', () => {
    near(dbfsToDbu(-6, 18), 12, EXACT);
    near(dbfsToDbu(-18, 18), 0, EXACT);
    near(dbfsToDbu(-20, 18), -2, EXACT);
  });

  // L'alignement est un argument : avec 24 dB, +4 dBu correspond à 4 - 24 = -20 dBFS.
  it("l'alignement est celui qu'on lui donne, pas une constante cachée", () => {
    near(dbuToDbfs(4, 24), -20, EXACT);
    near(dbfsToDbu(-20, 24), 4, EXACT);
  });

  it('aller et retour : dbfsToDbu(dbuToDbfs(L)) rend L', () => {
    for (const dbu of [-40, -7.79, 0, 4, 22]) {
      near(dbfsToDbu(dbuToDbfs(dbu, 18), 18), dbu, EXACT);
    }
  });
});

describe('niveau acoustique et pression (PRD, section 6 : 94 dB SPL = 1 Pa)', () => {
  // p = 10^((L - 94) / 20) Pa.
  //   94 dB SPL  : 10^0 = 1 Pa
  //   114 dB SPL : 10^1 = 10 Pa
  //   74 dB SPL  : 10^-1 = 0,1 Pa
  it('splToPascal : 94 dB SPL donne 1 Pa, 20 dB de plus donnent dix fois plus', () => {
    near(splToPascal(94), 1, EXACT);
    near(splToPascal(114), 10, 1e-9);
    near(splToPascal(74), 0.1, 1e-9);
  });

  // L = 94 + 20 log(p / 1 Pa).
  //   1 Pa : 94 dB SPL
  //   2 Pa : 94 + 20 × 0,30103 = 94 + 6,0206 = 100,0206 dB SPL
  it('pascalToSpl : 1 Pa donne 94 dB SPL, 2 Pa donnent 100,02 dB SPL', () => {
    near(pascalToSpl(1), 94, EXACT);
    near(pascalToSpl(2), 100.0206, HAND);
  });

  // PRD, section 6 : « 0 dB SPL = 20 µPa ».
  //   20 µPa = 0,00002 Pa ; log10(0,00002) = -4,69897 ; 20 × -4,69897 = -93,9794
  //   94 - 93,9794 = 0,0206 dB SPL, soit 0 dB SPL à 0,1 dB près.
  it('pascalToSpl(20 µPa) vaut 0 dB SPL à 0,1 dB près', () => {
    near(pascalToSpl(20e-6), 0.0206, HAND);
    near(pascalToSpl(20e-6), 0, 0.1);
  });

  it('aller et retour : pascalToSpl(splToPascal(L)) rend L', () => {
    for (const spl of [54, 60, 94, 108, 130, 146.02]) {
      near(pascalToSpl(splToPascal(spl)), spl, EXACT);
    }
  });

  // Exemple du PRD (section 6) : un micro de 2 mV/Pa donne environ -51,8 dBu à 94 dB SPL.
  //   p = 1 Pa ; U = 2 mV/Pa × 1 Pa = 0,002 V
  //   0,002 / 0,775 = 0,0025806 ; log10 = -2,58827 ; 20 × -2,58827 = -51,7654 dBu
  it("les conversions retrouvent l'exemple du PRD : 2 mV/Pa à 94 dB SPL donne -51,77 dBu", () => {
    const volts = 0.002 * splToPascal(94);
    near(voltsToDbu(volts), -51.7654, HAND);
    near(voltsToDbu(volts), -51.8, 0.1); // valeur annoncée par le PRD
  });
});

describe('pont diviseur (D-023) : perte = 20 log(Zc / (Zs + Zc))', () => {
  // Calculs à la main :
  //   Zs = 200 Ω, Zc = 1 kΩ   : 1000 / 1200 = 0,833333 ; log10 = -0,079181 ; × 20 = -1,5836 dB
  //   Zs = 100 Ω, Zc = 10 kΩ  : 10000 / 10100 = 0,990099 ; log10 = -0,004321 ; × 20 = -0,0864 dB
  //   Zs = 600 Ω, Zc = 600 Ω  : 600 / 1200 = 0,5 ; log10 = -0,301030 ; × 20 = -6,0206 dB
  //   Zs = 10 kΩ, Zc = 2 kΩ   : 2000 / 12000 = 0,166667 ; log10 = -0,778151 ; × 20 = -15,5630 dB
  it.each([
    { sourceOhm: 200, loadOhm: 1000, loss: -1.5836, what: 'cas 17 du cahier' },
    { sourceOhm: 100, loadOhm: 10000, loss: -0.0864, what: 'cas 20 du cahier' },
    { sourceOhm: 600, loadOhm: 600, loss: -6.0206, what: 'cas 26 du cahier' },
    { sourceOhm: 10000, loadOhm: 2000, loss: -15.563, what: 'cas 23 du cahier' },
  ])('source de $sourceOhm Ω sur $loadOhm Ω : $loss dB ($what)', ({ sourceOhm, loadOhm, loss }) => {
    near(dividerLossDb(sourceOhm, loadOhm), loss, HAND);
  });

  // Une source sans impédance ne perd rien : Zc / (0 + Zc) = 1, soit 0 dB.
  it("une source d'impédance nulle ne perd rien", () => {
    near(dividerLossDb(0, 2000), 0, EXACT);
  });

  it('la perte est toujours négative ou nulle, et diminue quand la charge monte', () => {
    const loads = [100, 500, 1000, 5000, 100000];
    const losses = loads.map((load) => dividerLossDb(200, load));
    for (const loss of losses) {
      expect(loss).toBeLessThanOrEqual(0);
    }
    for (let index = 1; index < losses.length; index += 1) {
      expect(losses[index]).toBeGreaterThan(losses[index - 1] ?? Number.NaN);
    }
  });
});

describe('charges en parallèle : Zc = 1 / (1 / Z1 + 1 / Z2 + ...)', () => {
  // Calculs à la main :
  //   2 kΩ // 2 kΩ             : 1 / (2 / 2000) = 1000 Ω (cahier, cas 24)
  //   1,5 kΩ // 1,5 kΩ // 1,5 kΩ : 1 / (3 / 1500) = 500 Ω (cahier, cas 25)
  //   100 Ω // 10 kΩ           : 1 / (0,01 + 0,0001) = 1 / 0,0101 = 99,0099 Ω (cahier, cas 41)
  //   1 kΩ // 10 kΩ            : 1 / (0,001 + 0,0001) = 1 / 0,0011 = 909,0909 Ω (cahier, cas 42)
  it('deux, puis trois impédances', () => {
    near(parallelOhm(2000, 2000), 1000, 1e-6);
    near(parallelOhm(1500, 1500, 1500), 500, 1e-6);
    near(parallelOhm(100, 10000), 99.0099, HAND);
    near(parallelOhm(1000, 10000), 909.0909, HAND);
  });

  it('une seule impédance est rendue telle quelle', () => {
    near(parallelOhm(600), 600, 1e-9);
  });

  it("l'ordre des impédances ne change pas le résultat à plus de 1e-9 près", () => {
    near(parallelOhm(150, 2000, 10000), parallelOhm(10000, 150, 2000), 1e-9);
  });

  // Cas 24 du cahier, enchaîné : micro de 200 Ω sur deux entrées de 2 kΩ.
  //   charge : 1000 Ω ; perte : 20 log(1000 / 1200) = -1,5836 dB
  it('enchaîné avec le pont diviseur : 200 Ω sur deux entrées de 2 kΩ perd 1,58 dB', () => {
    near(dividerLossDb(200, parallelOhm(2000, 2000)), -1.5836, HAND);
  });
});

describe('loi de distance : gain = -20 log(max(d, plancher) / 1 m) (réponse G)', () => {
  // Calculs à la main, plancher de 0,05 m :
  //   d = 1 m    : -20 log(1) = 0 dB
  //   d = 0,10 m : -20 log(0,1) = +20 dB (cahier, cas 16)
  //   d = 2 m    : -20 log(2) = -6,0206 dB
  //   d = 10 m   : -20 log(10) = -20 dB
  it('à 1 m le gain est nul ; plus près il monte, plus loin il baisse', () => {
    near(distanceGainDb(1, 0.05), 0, EXACT);
    near(distanceGainDb(0.1, 0.05), 20, 1e-9);
    near(distanceGainDb(2, 0.05), -6.0206, HAND);
    near(distanceGainDb(10, 0.05), -20, 1e-9);
  });

  //   d = 0,05 m : -20 log(0,05) = -20 × -1,30103 = +26,0206 dB (cahier, cas 49)
  it('au plancher de 0,05 m, le gain vaut +26,02 dB', () => {
    near(distanceGainDb(0.05, 0.05), 26.0206, HAND);
  });

  // En dessous du plancher, le moteur calcule comme au plancher : même gain qu'à 0,05 m.
  it('en dessous du plancher, le gain reste celui du plancher', () => {
    near(distanceGainDb(0.01, 0.05), 26.0206, HAND);
    near(distanceGainDb(0.049, 0.05), 26.0206, HAND);
    near(distanceGainDb(0, 0.05), 26.0206, HAND);
    expect(distanceGainDb(0.01, 0.05)).toBe(distanceGainDb(0.05, 0.05));
  });

  // Le plancher est un argument : avec 0,30 m, une distance de 0,10 m est calculée à 0,30 m.
  //   -20 log(0,3) = -20 × -0,522879 = +10,4576 dB
  it("le plancher est celui qu'on lui donne", () => {
    near(distanceGainDb(0.1, 0.3), 10.4576, HAND);
    near(distanceGainDb(0.5, 0.3), 6.0206, HAND); // -20 log(0,5) : au-dessus du plancher
  });

  it('le résultat est toujours un nombre fini', () => {
    for (const distance of [0, 0.001, 0.05, 1, 100]) {
      expect(Number.isFinite(distanceGainDb(distance, 0.05))).toBe(true);
    }
  });
});
