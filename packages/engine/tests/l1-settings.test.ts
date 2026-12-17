// Tests d'acceptation du lot L1 : le moteur lit chacun de ses réglages (contrat du lot L1,
// partie 2.2, type EngineSettings, et partie 8, point 40).
//
// « Chaque réglage de EngineSettings a au moins un test avec une valeur différente de celle du
// contenu, pour prouver que le moteur lit le réglage. »
//
// Chaque test calcule la même installation deux fois : avec les réglages du contrat (SETTINGS), puis
// avec un seul réglage changé. Le résultat attendu avec la valeur changée est posé à la main ; il
// diffère de celui des réglages du contrat. Un moteur qui écrirait la valeur en dur échoue donc.
//
// Repères de calcul :
//   source de 1 kΩ sur une entrée de 10 kΩ : 20 log(10000 / 11000) = -0,8279 dB
//   micro de 2 mV/Pa à 94 dB SPL (1 Pa)    : 20 log(0,002 / 0,775) = -51,7654 dBu
import { describe, expect, it } from 'vitest';
import { evaluate } from '@labo-sono/engine';
import type { Catalog, EngineSettings, Installation } from '@labo-sono/engine';
import {
  BNC,
  SETTINGS,
  XLR,
  XLR_UNBALANCED,
  acousticProfile,
  acousticSource,
  activeStage,
  adConverter,
  catalogOf,
  daConverter,
  device,
  electricProfile,
  electricSource,
  expectLevel,
  installationOf,
  link,
  microphone,
  placement,
  portOf,
  withSettings,
} from './support/l1-fixtures';

// Source ligne : +4 dBu à vide à l'effort moyen, -6 dBu au faible, +14 dBu au fort ; 1 kΩ.
const CATALOG: Catalog = catalogOf(
  [
    electricSource({ id: 'line-source', profile: 'tone' }),
    activeStage({ id: 'line-stage' }),
    activeStage({ id: 'stage-8k', impedanceOhm: 8000 }),
    activeStage({ id: 'stage-4k', impedanceOhm: 4000 }),
    adConverter('adc'),
    daConverter('dac'),
    microphone({ id: 'mic' }),
  ],
  [electricProfile('tone', 4), acousticProfile('voice', 94)],
);

function changed(overrides: Partial<EngineSettings>): Catalog {
  return withSettings(CATALOG, overrides);
}

// Source, convertisseur A/N (10 kΩ), liaison numérique, convertisseur N/A.
//   entrée du convertisseur : 4 - 0,8279 = +3,1721 dBu (effort moyen)
function digitalChain(effort: 'low' | 'medium' | 'high' = 'medium'): Installation {
  return installationOf({
    devices: [device('src', 'line-source', { effort }), device('ad', 'adc'), device('da', 'dac')],
    cables: [link('c1', XLR, 'src.out', 'ad.in'), link('c2', BNC, 'ad.out', 'da.in')],
  });
}

// Source sur un étage ligne, par un câble de longueur donnée.
function lineChain(
  stage = 'line-stage',
  effort: 'low' | 'medium' | 'high' = 'medium',
  cable = XLR,
  lengthM = 3,
): Installation {
  return installationOf({
    devices: [device('src', 'line-source', { effort }), device('stage', stage)],
    cables: [link('c1', cable, 'src.out', 'stage.in', lengthM)],
  });
}

function micAt(distanceM: number): Installation {
  return installationOf({
    devices: [device('mic-1', 'mic')],
    acousticSources: [acousticSource('voice-1', 'voice')],
    placements: [placement('voice-1', 'mic-1', distanceM)],
  });
}

describe('les réglages de test sont ceux du contrat', () => {
  // Lot L2 (contrat du lot L2, parties 2.2 et 7.4) : trois réglages s'ajoutent aux sept du lot L1.
  it('SETTINGS porte les sept réglages de la partie 2.2 et les trois réglages du lot L2', () => {
    expect(SETTINGS).toEqual({
      alignmentDbuAt0Dbfs: 18,
      targetPeakDbfs: { min: -18, max: -6 },
      targetPeakDbu: { min: 0, max: 9 },
      lowPeakBelowDbfs: -18,
      unbalancedMaxLengthM: 6,
      minLoadToSourceRatio: 5,
      minDistanceM: 0.05,
      impedanceFaultRatio: 1,
      maxAimDistanceM: 10,
      gridM: 0.25,
    });
  });

  it('withSettings ne modifie pas le catalogue de départ', () => {
    const before = JSON.stringify(CATALOG);
    expect(changed({ alignmentDbuAt0Dbfs: 24 }).settings.alignmentDbuAt0Dbfs).toBe(24);
    expect(JSON.stringify(CATALOG)).toBe(before);
  });
});

describe('réglage « alignmentDbuAt0Dbfs »', () => {
  // Entrée du convertisseur : +3,1721 dBu.
  //   alignement de 18 dB : 3,1721 - 18 = -14,8279 dBFS
  //   alignement de 24 dB : 3,1721 - 24 = -20,8279 dBFS
  it('alignement de 24 dB : +3,1721 dBu correspond à -20,8279 dBFS', () => {
    const base = evaluate(CATALOG, digitalChain());
    const other = evaluate(changed({ alignmentDbuAt0Dbfs: 24 }), digitalChain());
    expectLevel(portOf(base, 'ad.out').peak, -14.8279, 'alignement de 18 dB');
    expectLevel(portOf(other, 'ad.out').peak, -20.8279, 'alignement de 24 dB');
    expectLevel(portOf(other, 'da.in').peak, -20.8279, 'liaison numérique');
  });

  // Conversion inverse avec le même alignement : -20,8279 + 24 = +3,1721 dBu, à vide.
  it('la conversion vers l’analogique lit le même réglage : la sortie retrouve +3,1721 dBu', () => {
    const other = evaluate(changed({ alignmentDbuAt0Dbfs: 24 }), digitalChain());
    expectLevel(portOf(other, 'da.out').peak, 3.1721, 'sortie analogique');
  });

  // Le seuil « trop faible » s'exprime en dBFS par l'alignement (contrat, partie 2.5).
  //   port ligne à +3,1721 dBu ; seuil : -18 dBFS
  //   alignement de 18 dB : -14,8279 dBFS, au-dessus du seuil : « ok »
  //   alignement de 24 dB : -20,8279 dBFS, sous le seuil : « low »
  it("l'état « low » d'un port analogique suit l'alignement", () => {
    const base = evaluate(CATALOG, digitalChain());
    const other = evaluate(changed({ alignmentDbuAt0Dbfs: 24 }), digitalChain());
    expect(portOf(base, 'ad.in').status).toBe('ok');
    expect(portOf(base, 'ad.out').status).toBe('ok');
    // Lot L2 (D-041, contrat du lot L2, partie 2.7) : l'entrée alimentée par la source n'a traversé
    // aucun chemin actif, elle n'est plus « low » ; la sortie du convertisseur le reste.
    expect(portOf(other, 'ad.in').status).toBe('ok');
    expect(portOf(other, 'ad.out').status).toBe('low');
  });

  // Source à +24 dBu à vide (profil « hot », donnée de test) : entrée du convertisseur à
  // 24 - 0,8279 = +23,1721 dBu.
  //   alignement de 18 dB : 23,1721 - 18 = +5,1721 dBFS, borné à 0 dBFS : saturation
  //   alignement de 24 dB : 23,1721 - 24 = -0,8279 dBFS : pas de saturation
  it('la pleine échelle suit l’alignement : +23,17 dBu sature à 18 dB, pas à 24 dB', () => {
    const catalog = catalogOf(
      [electricSource({ id: 'line-source', profile: 'hot' }), adConverter('adc')],
      [electricProfile('hot', 24)],
    );
    const installation = installationOf({
      devices: [device('src', 'line-source'), device('ad', 'adc')],
      cables: [link('c1', XLR, 'src.out', 'ad.in')],
    });
    const base = portOf(evaluate(catalog, installation), 'ad.out');
    expectLevel(base.peak, 0, 'alignement de 18 dB : borné à la pleine échelle');
    expect(base.status).toBe('clipping');
    const other = portOf(
      evaluate(withSettings(catalog, { alignmentDbuAt0Dbfs: 24 }), installation),
      'ad.out',
    );
    expectLevel(other.peak, -0.8279, 'alignement de 24 dB');
    expect(other.status).toBe('ok');
  });
});

describe('réglage « minLoadToSourceRatio »', () => {
  // Source de 1 kΩ sur une entrée de 8 kΩ : la charge vaut 8 fois l'impédance de la source.
  //   rapport minimal de 5  : 8 n'est pas inférieur à 5, rien n'est signalé
  //   rapport minimal de 10 : 8 est inférieur à 10, avertissement « loaded-source »
  // Lot L2 (D-041, contrat du lot L2, partie 2.7) : ce réglage est le seuil de l'avertissement
  // « source chargée » ; le défaut « impedance » n'est levé que sous impedanceFaultRatio (1).
  it('rapport minimal de 10 : une charge de 8 fois la source lève l’avertissement « loaded-source »', () => {
    const base = evaluate(CATALOG, lineChain('stage-8k'));
    const other = evaluate(changed({ minLoadToSourceRatio: 10 }), lineChain('stage-8k'));
    expect(portOf(base, 'src.out').warnings).not.toContain('loaded-source');
    expect(portOf(base, 'src.out').faults).not.toContain('impedance');
    expect(portOf(other, 'src.out').warnings).toContain('loaded-source');
    expect(portOf(other, 'stage.in').warnings).toContain('loaded-source');
    expect(other.faults.map((fault) => fault.code)).not.toContain('impedance');
  });

  // Source de 1 kΩ sur une entrée de 4 kΩ : la charge vaut 4 fois l'impédance de la source.
  //   rapport minimal de 5 : avertissement ; rapport minimal de 2 : rien
  // Lot L2 (D-041) : avertissement « loaded-source » au lieu du défaut « impedance ».
  it('rapport minimal de 2 : une charge de 4 fois la source n’est plus signalée', () => {
    const base = evaluate(CATALOG, lineChain('stage-4k'));
    const other = evaluate(changed({ minLoadToSourceRatio: 2 }), lineChain('stage-4k'));
    expect(portOf(base, 'src.out').warnings).toContain('loaded-source');
    expect(portOf(base, 'src.out').faults).not.toContain('impedance');
    expect(portOf(other, 'src.out').warnings).not.toContain('loaded-source');
    expect(other.faults.map((fault) => fault.code)).not.toContain('impedance');
  });

  // Le réglage ne touche pas au calcul du niveau : source de 1 kΩ sur 8 kΩ.
  //   20 log(8000 / 9000) = 20 × log10(0,888889) = -1,0231 dB ; 4 - 1,0231 = +2,9769 dBu
  it('le niveau du réseau ne dépend pas de ce réglage', () => {
    const other = evaluate(changed({ minLoadToSourceRatio: 10 }), lineChain('stage-8k'));
    expectLevel(portOf(other, 'stage.in').peak, 2.9769, 'entrée de 8 kΩ');
  });
});

describe('réglage « unbalancedMaxLengthM »', () => {
  // Câble XLR asymétrique de 5 m : pas de défaut au-delà de 6 m, défaut au-delà de 3 m.
  it('longueur maximale de 3 m : une liaison asymétrique de 5 m devient un défaut', () => {
    const installation = lineChain('line-stage', 'medium', XLR_UNBALANCED, 5);
    const base = evaluate(CATALOG, installation);
    const other = evaluate(changed({ unbalancedMaxLengthM: 3 }), installation);
    expect(base.faults.map((fault) => fault.code)).not.toContain('unbalanced-long');
    expect(portOf(other, 'src.out').faults).toContain('unbalanced-long');
    expect(portOf(other, 'stage.in').faults).toContain('unbalanced-long');
  });

  // Câble XLR asymétrique de 10 m : défaut au-delà de 6 m, pas de défaut au-delà de 20 m.
  it('longueur maximale de 20 m : une liaison asymétrique de 10 m n’est plus un défaut', () => {
    const installation = lineChain('line-stage', 'medium', XLR_UNBALANCED, 10);
    const base = evaluate(CATALOG, installation);
    const other = evaluate(changed({ unbalancedMaxLengthM: 20 }), installation);
    expect(portOf(base, 'stage.in').faults).toContain('unbalanced-long');
    expect(other.faults.map((fault) => fault.code)).not.toContain('unbalanced-long');
  });

  it('le seuil reste strict avec la nouvelle valeur : pas de défaut à 3 m exactement', () => {
    const installation = lineChain('line-stage', 'medium', XLR_UNBALANCED, 3);
    const other = evaluate(changed({ unbalancedMaxLengthM: 3 }), installation);
    expect(other.faults.map((fault) => fault.code)).not.toContain('unbalanced-long');
  });
});

describe('réglage « minDistanceM »', () => {
  // Micro de 2 mV/Pa, voix de 94 dB SPL à 1 m : -51,7654 dBu à 1 m.
  //   plancher de 0,05 m : à 0,05 m, +20 log(1 / 0,05) = +26,0206 dB, soit -25,7448 dBu
  //                        à 0,10 m, +20,0000 dB, soit -31,7654 dBu
  //   plancher de 0,20 m : à 0,05 m et à 0,10 m, le calcul se fait à 0,20 m :
  //                        +20 log(1 / 0,20) = +13,9794 dB, soit -51,7654 + 13,9794 = -37,7860 dBu
  it('plancher de 0,20 m : à 0,05 m et à 0,10 m, le micro sort -37,79 dBu', () => {
    const other = changed({ minDistanceM: 0.2 });
    expectLevel(portOf(evaluate(CATALOG, micAt(0.05)), 'mic-1.out').peak, -25.7448, 'contrat');
    expectLevel(portOf(evaluate(CATALOG, micAt(0.1)), 'mic-1.out').peak, -31.7654, 'contrat');
    expectLevel(portOf(evaluate(other, micAt(0.05)), 'mic-1.out').peak, -37.786, 'à 0,05 m');
    expectLevel(portOf(evaluate(other, micAt(0.1)), 'mic-1.out').peak, -37.786, 'à 0,10 m');
    expectLevel(portOf(evaluate(other, micAt(0.2)), 'mic-1.out').peak, -37.786, 'à 0,20 m');
  });

  // Au-delà du plancher, la loi en 1/r ne change pas : à 0,50 m, +20 log(2) = +6,0206 dB,
  // soit -51,7654 + 6,0206 = -45,7448 dBu.
  it('au-delà du plancher, la distance réelle est utilisée', () => {
    const other = changed({ minDistanceM: 0.2 });
    expectLevel(portOf(evaluate(other, micAt(0.5)), 'mic-1.out').peak, -45.7448, 'à 0,50 m');
  });
});

describe('réglage « lowPeakBelowDbfs »', () => {
  // Ligne à +3,1721 dBu, ce qui correspond à -14,8279 dBFS (alignement de 18 dB).
  //   seuil de -18 dBFS : au-dessus, « ok » ; seuil de -10 dBFS : dessous, « low »
  it('seuil de -10 dBFS : une ligne à -14,83 dBFS devient « trop faible »', () => {
    const base = evaluate(CATALOG, digitalChain());
    const other = evaluate(changed({ lowPeakBelowDbfs: -10 }), digitalChain());
    // Lot L2 (D-041, contrat du lot L2, partie 2.7) : seuls les ports atteints après un chemin actif
    // (ici la conversion) deviennent « low » ; la sortie de la source et l'entrée qu'elle alimente
    // restent « ok ».
    for (const text of ['src.out', 'ad.in', 'ad.out', 'da.in']) {
      expect(portOf(base, text).status, text).toBe('ok');
    }
    for (const text of ['src.out', 'ad.in']) {
      expect(portOf(other, text).status, text).toBe('ok');
    }
    for (const text of ['ad.out', 'da.in']) {
      expect(portOf(other, text).status, text).toBe('low');
    }
  });

  // Effort faible : -6 dBu à vide ; sur 10 kΩ : -6 - 0,8279 = -6,8279 dBu, soit -24,8279 dBFS.
  //   seuil de -18 dBFS : dessous, « low » ; seuil de -30 dBFS : au-dessus, « ok »
  it('seuil de -30 dBFS : une ligne à -24,83 dBFS n’est plus « trop faible »', () => {
    const base = evaluate(CATALOG, digitalChain('low'));
    const other = evaluate(changed({ lowPeakBelowDbfs: -30 }), digitalChain('low'));
    // Lot L2 (D-041, contrat du lot L2, partie 2.7) : l'entrée alimentée par la source n'est jamais
    // « low » ; le seuil se lit sur la sortie du convertisseur.
    expect(portOf(base, 'ad.in').status).toBe('ok');
    expect(portOf(base, 'ad.out').status).toBe('low');
    for (const text of ['ad.in', 'ad.out']) {
      expect(portOf(other, text).status, text).toBe('ok');
    }
  });
});

describe('réglage « targetPeakDbfs »', () => {
  // Port numérique à -14,8279 dBFS.
  //   haut de la fenêtre à -6 dBFS  : pas d'avertissement
  //   haut de la fenêtre à -16 dBFS : la crête le dépasse, avertissement « reduced-headroom »
  it('haut de la fenêtre à -16 dBFS : un port à -14,83 dBFS porte l’avertissement', () => {
    const base = evaluate(CATALOG, digitalChain());
    const other = evaluate(changed({ targetPeakDbfs: { min: -18, max: -16 } }), digitalChain());
    expect(portOf(base, 'ad.out').warnings).toEqual([]);
    expect(portOf(other, 'ad.out').status).toBe('ok');
    expect(portOf(other, 'ad.out').warnings).toEqual(['reduced-headroom']);
    expect(portOf(other, 'da.in').warnings).toEqual(['reduced-headroom']);
  });

  // Les deux fenêtres sont distinctes (réponse A) : l'entrée analogique du convertisseur, à
  // +3,1721 dBu, reste sous +9 dBu et ne porte pas d'avertissement.
  it('ce réglage ne touche pas les ports analogiques', () => {
    const other = evaluate(changed({ targetPeakDbfs: { min: -18, max: -16 } }), digitalChain());
    expect(portOf(other, 'ad.in').warnings).toEqual([]);
    expect(portOf(other, 'src.out').warnings).toEqual([]);
  });

  // Effort fort : entrée à 14 - 0,8279 = +13,1721 dBu, soit 13,1721 - 18 = -4,8279 dBFS.
  //   haut de la fenêtre à -6 dBFS : avertissement ; à -2 dBFS : aucun
  it('haut de la fenêtre à -2 dBFS : un port à -4,83 dBFS ne porte plus l’avertissement', () => {
    const base = evaluate(CATALOG, digitalChain('high'));
    const other = evaluate(
      changed({ targetPeakDbfs: { min: -18, max: -2 } }),
      digitalChain('high'),
    );
    expectLevel(portOf(base, 'ad.out').peak, -4.8279, 'sortie numérique');
    expect(portOf(base, 'ad.out').warnings).toEqual(['reduced-headroom']);
    expect(portOf(other, 'ad.out').warnings).toEqual([]);
  });
});

describe('réglage « targetPeakDbu »', () => {
  // Port ligne à +3,1721 dBu.
  //   haut de la fenêtre à +9 dBu : pas d'avertissement
  //   haut de la fenêtre à +2 dBu : la crête le dépasse, avertissement « reduced-headroom »
  it('haut de la fenêtre à +2 dBu : une ligne à +3,17 dBu porte l’avertissement', () => {
    const base = evaluate(CATALOG, digitalChain());
    const other = evaluate(changed({ targetPeakDbu: { min: 0, max: 2 } }), digitalChain());
    expect(portOf(base, 'ad.in').warnings).toEqual([]);
    expect(portOf(other, 'ad.in').status).toBe('ok');
    expect(portOf(other, 'ad.in').warnings).toEqual(['reduced-headroom']);
    expect(portOf(other, 'src.out').warnings).toEqual(['reduced-headroom']);
  });

  // Le port numérique, à -14,8279 dBFS, reste sous -6 dBFS : pas d'avertissement.
  it('ce réglage ne touche pas les ports numériques', () => {
    const other = evaluate(changed({ targetPeakDbu: { min: 0, max: 2 } }), digitalChain());
    expect(portOf(other, 'ad.out').warnings).toEqual([]);
  });

  // Effort fort : ligne à +13,1721 dBu.
  //   haut de la fenêtre à +9 dBu : avertissement ; à +15 dBu : aucun
  it('haut de la fenêtre à +15 dBu : une ligne à +13,17 dBu ne porte plus l’avertissement', () => {
    const base = evaluate(CATALOG, lineChain('line-stage', 'high'));
    const other = evaluate(
      changed({ targetPeakDbu: { min: 0, max: 15 } }),
      lineChain('line-stage', 'high'),
    );
    expectLevel(portOf(base, 'stage.in').peak, 13.1721, 'entrée ligne');
    expect(portOf(base, 'stage.in').warnings).toEqual(['reduced-headroom']);
    expect(portOf(other, 'stage.in').warnings).toEqual([]);
  });
});

describe('bas des fenêtres cibles', () => {
  // Contrat, partie 2.5 : l'état « low » dépend du seul réglage lowPeakBelowDbfs, et aucun état ni
  // avertissement ne dépend du bas des fenêtres cibles. Changer ces deux bornes ne change donc
  // rien à l'état calculé.
  //   effort faible : ligne à -6,8279 dBu, soit -24,8279 dBFS : « low » (seuil de -18 dBFS)
  //   effort moyen  : ligne à +3,1721 dBu, soit -14,8279 dBFS : « ok »
  it('abaisser le bas des fenêtres ne retire pas l’état « low »', () => {
    const lowered = changed({
      targetPeakDbfs: { min: -40, max: -6 },
      targetPeakDbu: { min: -22, max: 9 },
    });
    const state = evaluate(lowered, digitalChain('low'));
    // Lot L2 (D-041, contrat du lot L2, partie 2.7) : l'entrée alimentée par la source n'est plus
    // « low » ; l'état « low » se lit sur la sortie du convertisseur, après un chemin actif.
    expect(portOf(state, 'ad.in').status).toBe('ok');
    expect(portOf(state, 'ad.out').status).toBe('low');
  });

  it('relever le bas des fenêtres ne crée ni état « low » ni avertissement', () => {
    const raised = changed({
      targetPeakDbfs: { min: -10, max: -6 },
      targetPeakDbu: { min: 8, max: 9 },
    });
    const state = evaluate(raised, digitalChain());
    for (const text of ['src.out', 'ad.in', 'ad.out', 'da.in']) {
      expect(portOf(state, text).status, text).toBe('ok');
      expect(portOf(state, text).warnings, text).toEqual([]);
    }
  });
});
