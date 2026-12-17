// Tests d'acceptation du lot L1 : alimentation fantôme (contrat du lot L1, parties 2.2 et 2.6 ;
// PRD, section 4 : « 48 V absent, 48 V dangereux » ; section 7 : « 48 V oublié sur un statique ou
// une DI active », « 48 V sur une source asymétrique ou un ruban ancien »).
//
// Règle de propagation (contrat, partie 2.6) : le 48 V part des ports listés par un PhantomSupply
// actif, suit les câbles symétriques dont les deux extrémités sont des XLR 3 points et les chemins
// passifs transparents, et s'arrête aux transformateurs et aux chemins actifs.
//
// Repère de calcul : micro de 10 mV/Pa à 94 dB SPL (1 Pa) : e = 0,010 V ;
//   20 log(0,010 / 0,775) = 20 × log10(0,012903) = 20 × -1,889302 = -37,7860 dBu à vide ;
//   micro de 200 Ω sur 2 kΩ : -0,8279 dB ; niveau à l'entrée : -38,6139 dBu.
import { describe, expect, it } from 'vitest';
import { evaluate } from '@labo-sono/engine';
import type { Catalog, Installation, InstallationState } from '@labo-sono/engine';
import {
  JACK_TS,
  XLR,
  XLR_TO_TRS,
  XLR_UNBALANCED,
  acousticProfile,
  acousticSource,
  activeStage,
  catalogOf,
  device,
  electricProfile,
  electricSource,
  expectLevel,
  installationOf,
  link,
  microphone,
  passiveHub,
  placement,
  portOf,
  preamp,
  splitter,
} from './support/l1-fixtures';

const CATALOG: Catalog = catalogOf(
  [
    // Statique : 48 V requis. Dynamique : 48 V toléré (valeur par défaut). Ruban : 48 V dangereux.
    microphone({ id: 'condenser', sensitivityMvPa: 10, phantom: 'required' }),
    microphone({ id: 'dynamic', sensitivityMvPa: 10 }),
    microphone({ id: 'dynamic-tolerated', sensitivityMvPa: 10, phantom: 'tolerated' }),
    microphone({ id: 'ribbon', sensitivityMvPa: 10, phantom: 'danger' }),
    preamp({ id: 'preamp' }),
    splitter('splitter'),
    passiveHub('coupler', ['in'], ['out']),
    // Étage actif de nature micro, inséré entre le micro et le préampli.
    activeStage({ id: 'mic-booster', signal: 'mic', impedanceOhm: 2000 }),
    // DI active : entrée instrument de 1 MΩ, sortie micro alimentée par le 48 V.
    activeStage({ id: 'active-di', signal: 'mic', impedanceOhm: 1000000, outPhantom: 'required' }),
    electricSource({ id: 'keyboard', profile: 'keys', impedanceOhm: 100 }),
  ],
  [acousticProfile('voice', 94), electricProfile('keys', 4)],
);

// Micro excité par une voix de 94 dB SPL à 1 m, relié à l'entrée d'un préampli par un câble.
function micOnPreamp(micDef: string, phantom: boolean, cable = XLR): Installation {
  return installationOf({
    devices: [device('mic-1', micDef), device('pre', 'preamp', { phantom })],
    cables: [link('c1', cable, 'mic-1.out', 'pre.in')],
    acousticSources: [acousticSource('voice-1', 'voice')],
    placements: [placement('voice-1', 'mic-1', 1)],
  });
}

function expectSilent(state: InstallationState, text: string): void {
  const port = portOf(state, text);
  expect(port.signals, text).toEqual([]);
  expect(port.peak, text).toBeNull();
  expect(port.status, text).toBe('absent');
}

describe('48 V requis (micro statique)', () => {
  it('absent : le micro ne produit aucun signal et porte le défaut « phantom-missing »', () => {
    const state = evaluate(CATALOG, micOnPreamp('condenser', false));
    expect(portOf(state, 'mic-1.out').faults).toEqual(['phantom-missing']);
    expect(portOf(state, 'mic-1.out').phantom).toBe(false);
    expectSilent(state, 'mic-1.out');
    expectSilent(state, 'pre.in');
    expectSilent(state, 'pre.out');
    expect(state.faults.map((report) => report.code)).toEqual(['phantom-missing']);
  });

  // Avec le 48 V : -37,7860 dBu à vide, -38,6139 dBu sur l'entrée de 2 kΩ.
  it('présent : le micro produit son signal, sans défaut', () => {
    const state = evaluate(CATALOG, micOnPreamp('condenser', true));
    expect(portOf(state, 'mic-1.out').faults).toEqual([]);
    expect(portOf(state, 'mic-1.out').status).toBe('ok');
    expectLevel(portOf(state, 'pre.in').peak, -38.6139, 'entrée micro');
    expect(state.faults).toEqual([]);
  });

  it('présent : le 48 V est signalé sur le port qui le fournit et sur le port du micro', () => {
    const state = evaluate(CATALOG, micOnPreamp('condenser', true));
    expect(portOf(state, 'pre.in').phantom).toBe(true);
    expect(portOf(state, 'mic-1.out').phantom).toBe(true);
    // Le 48 V ne traverse pas le chemin actif du préampli.
    expect(portOf(state, 'pre.out').phantom).toBe(false);
  });

  // Lot L2 (D-041, contrat du lot L2, partie 2.7) : le défaut n'est levé que si le réseau de la
  // sortie contient une entrée d'un autre appareil. Un micro que rien ne relie ne signale plus rien ;
  // il ne produit toujours aucun signal. Avant le lot L2, ce test attendait ['phantom-missing'].
  it('un micro statique que rien ne relie ne signale rien et reste muet', () => {
    const state = evaluate(
      CATALOG,
      installationOf({
        devices: [device('mic-1', 'condenser')],
        acousticSources: [acousticSource('voice-1', 'voice')],
        placements: [placement('voice-1', 'mic-1', 1)],
      }),
    );
    expect(portOf(state, 'mic-1.out').faults).toEqual([]);
    expect(state.faults.map((fault) => fault.code)).not.toContain('phantom-missing');
    expectSilent(state, 'mic-1.out');
  });

  it("le 48 V d'un port ne déborde pas sur un port voisin non alimenté", () => {
    // Deux préamplis : seul le second fournit le 48 V ; le micro est branché sur le premier.
    const state = evaluate(
      CATALOG,
      installationOf({
        devices: [
          device('mic-1', 'condenser'),
          device('pre-a', 'preamp', { phantom: false }),
          device('pre-b', 'preamp', { phantom: true }),
        ],
        cables: [link('c1', XLR, 'mic-1.out', 'pre-a.in')],
        acousticSources: [acousticSource('voice-1', 'voice')],
        placements: [placement('voice-1', 'mic-1', 1)],
      }),
    );
    expect(portOf(state, 'pre-b.in').phantom).toBe(true);
    expect(portOf(state, 'pre-a.in').phantom).toBe(false);
    expect(portOf(state, 'mic-1.out').faults).toEqual(['phantom-missing']);
  });
});

describe('48 V toléré (micro dynamique)', () => {
  it.each(['dynamic', 'dynamic-tolerated'])(
    '%s : avec ou sans 48 V, même signal et aucun défaut (« tolerated » est la valeur par défaut)',
    (micDef) => {
      const without = evaluate(CATALOG, micOnPreamp(micDef, false));
      const withPhantom = evaluate(CATALOG, micOnPreamp(micDef, true));
      for (const state of [without, withPhantom]) {
        expect(portOf(state, 'mic-1.out').faults).toEqual([]);
        expectLevel(portOf(state, 'pre.in').peak, -38.6139, 'entrée micro');
        expect(state.faults).toEqual([]);
      }
      expect(portOf(without, 'mic-1.out').phantom).toBe(false);
      expect(portOf(withPhantom, 'mic-1.out').phantom).toBe(true);
    },
  );
});

describe('48 V dangereux (micro à ruban)', () => {
  it('positif : un ruban qui reçoit le 48 V porte le défaut « phantom-danger »', () => {
    const state = evaluate(CATALOG, micOnPreamp('ribbon', true));
    expect(portOf(state, 'mic-1.out').faults).toEqual(['phantom-danger']);
    expect(portOf(state, 'mic-1.out').phantom).toBe(true);
    expect(state.faults.map((report) => report.code)).toEqual(['phantom-danger']);
  });

  // Le moteur signale le défaut ; il ne simule pas la destruction du micro (L1-hypotheses.md,
  // partie 3) : le signal passe toujours.
  it('le défaut est signalé, le signal passe toujours', () => {
    const state = evaluate(CATALOG, micOnPreamp('ribbon', true));
    expectLevel(portOf(state, 'pre.in').peak, -38.6139, 'entrée micro');
  });

  it('négatif : le même ruban sans 48 V', () => {
    const state = evaluate(CATALOG, micOnPreamp('ribbon', false));
    expect(portOf(state, 'mic-1.out').faults).toEqual([]);
    expect(state.faults).toEqual([]);
  });
});

describe('le 48 V suit les câbles symétriques XLR et les chemins passifs transparents', () => {
  it('il traverse un couplage passif transparent et deux câbles XLR', () => {
    const state = evaluate(
      CATALOG,
      installationOf({
        devices: [
          device('mic-1', 'condenser'),
          device('thru', 'coupler'),
          device('pre', 'preamp', { phantom: true }),
        ],
        cables: [link('c1', XLR, 'mic-1.out', 'thru.in'), link('c2', XLR, 'thru.out', 'pre.in')],
        acousticSources: [acousticSource('voice-1', 'voice')],
        placements: [placement('voice-1', 'mic-1', 1)],
      }),
    );
    for (const text of ['pre.in', 'thru.out', 'thru.in', 'mic-1.out']) {
      expect(portOf(state, text).phantom, text).toBe(true);
    }
    expect(portOf(state, 'mic-1.out').faults).toEqual([]);
    expectLevel(portOf(state, 'pre.in').peak, -38.6139, 'entrée micro');
  });

  it("il ne passe pas par un câble dont une extrémité n'est pas un XLR", () => {
    const state = evaluate(CATALOG, micOnPreamp('condenser', true, XLR_TO_TRS));
    expect(portOf(state, 'pre.in').phantom).toBe(true);
    expect(portOf(state, 'mic-1.out').phantom).toBe(false);
    expect(portOf(state, 'mic-1.out').faults).toEqual(['phantom-missing']);
    expectSilent(state, 'pre.in');
  });

  it('il ne passe pas par un câble XLR asymétrique', () => {
    const state = evaluate(CATALOG, micOnPreamp('condenser', true, XLR_UNBALANCED));
    expect(portOf(state, 'mic-1.out').phantom).toBe(false);
    expect(portOf(state, 'mic-1.out').faults).toEqual(['phantom-missing']);
  });

  it('il ne passe pas par un câble jack asymétrique', () => {
    const state = evaluate(CATALOG, micOnPreamp('condenser', true, JACK_TS));
    expect(portOf(state, 'mic-1.out').phantom).toBe(false);
    expect(portOf(state, 'mic-1.out').faults).toEqual(['phantom-missing']);
  });
});

describe("le 48 V s'arrête aux transformateurs", () => {
  // Splitter : la sortie « direct » est un fil, la sortie « iso » passe par un transformateur 1:1.
  function onSplitter(phantomDirect: boolean, phantomIso: boolean): Installation {
    return installationOf({
      devices: [
        device('mic-1', 'condenser'),
        device('split', 'splitter'),
        device('foh', 'preamp', { phantom: phantomDirect }),
        device('mon', 'preamp', { phantom: phantomIso }),
      ],
      cables: [
        link('c1', XLR, 'mic-1.out', 'split.in'),
        link('c2', XLR, 'split.direct', 'foh.in'),
        link('c3', XLR, 'split.iso', 'mon.in'),
      ],
      acousticSources: [acousticSource('voice-1', 'voice')],
      placements: [placement('voice-1', 'mic-1', 1)],
    });
  }

  it('fourni par la console reliée à la sortie directe, il atteint le micro', () => {
    const state = evaluate(CATALOG, onSplitter(true, false));
    expect(portOf(state, 'mic-1.out').phantom).toBe(true);
    expect(portOf(state, 'mic-1.out').faults).toEqual([]);
    // Il s'arrête au transformateur : la sortie isolée n'est pas sous tension.
    expect(portOf(state, 'split.iso').phantom).toBe(false);
    expect(portOf(state, 'mon.in').phantom).toBe(false);
  });

  // Micro de 200 Ω sur deux entrées de 2 kΩ (cahier, cas 43) : perte de -1,5836 dB.
  //   niveau : -37,7860 - 1,5836 = -39,3696 dBu sur les deux consoles
  it('alimenté par la sortie directe, le micro sert les deux consoles au même niveau', () => {
    const state = evaluate(CATALOG, onSplitter(true, false));
    expectLevel(portOf(state, 'foh.in').peak, -39.3696, 'console de façade');
    expectLevel(portOf(state, 'mon.in').peak, -39.3696, 'console de retours');
  });

  it("fourni par la console reliée à la sortie isolée, il n'atteint pas le micro", () => {
    const state = evaluate(CATALOG, onSplitter(false, true));
    expect(portOf(state, 'mon.in').phantom).toBe(true);
    expect(portOf(state, 'split.iso').phantom).toBe(true);
    expect(portOf(state, 'split.in').phantom).toBe(false);
    expect(portOf(state, 'mic-1.out').phantom).toBe(false);
    expect(portOf(state, 'mic-1.out').faults).toEqual(['phantom-missing']);
    expectSilent(state, 'foh.in');
    expectSilent(state, 'mon.in');
  });
});

describe("le 48 V s'arrête aux chemins actifs", () => {
  // Un étage actif est inséré entre le micro statique et le préampli qui fournit le 48 V.
  const installation = installationOf({
    devices: [
      device('mic-1', 'condenser'),
      device('boost', 'mic-booster'),
      device('pre', 'preamp', { phantom: true }),
    ],
    cables: [link('c1', XLR, 'mic-1.out', 'boost.in'), link('c2', XLR, 'boost.out', 'pre.in')],
    acousticSources: [acousticSource('voice-1', 'voice')],
    placements: [placement('voice-1', 'mic-1', 1)],
  });

  it("il atteint la sortie de l'étage actif, pas son entrée ni le micro", () => {
    const state = evaluate(CATALOG, installation);
    expect(portOf(state, 'pre.in').phantom).toBe(true);
    expect(portOf(state, 'boost.out').phantom).toBe(true);
    expect(portOf(state, 'boost.in').phantom).toBe(false);
    expect(portOf(state, 'mic-1.out').phantom).toBe(false);
  });

  it('le micro statique reste sans alimentation : défaut et aucun signal dans la chaîne', () => {
    const state = evaluate(CATALOG, installation);
    expect(portOf(state, 'mic-1.out').faults).toEqual(['phantom-missing']);
    for (const text of ['mic-1.out', 'boost.in', 'boost.out', 'pre.in', 'pre.out']) {
      expectSilent(state, text);
    }
  });
});

describe('DI active alimentée par le 48 V (sortie « phantom: required »)', () => {
  // Clavier : +4 dBu à vide, 100 Ω ; DI active : entrée de 1 MΩ, gain 0 dB, sortie de 100 Ω ;
  // entrée micro de 2 kΩ (cahier, cas 40, sans l'atténuateur et avec les valeurs de test).
  //   entrée de la DI : 4 + 20 log(1000000 / 1000100) = 4 - 0,0009 = +3,9991 dBu
  //   sortie de la DI sur 2 kΩ : 20 log(2000 / 2100) = -0,4238 dB
  //   entrée micro : 3,9991 - 0,4238 = +3,5753 dBu
  function keyboardOnDi(phantom: boolean): Installation {
    return installationOf({
      devices: [
        device('keys', 'keyboard'),
        device('di', 'active-di'),
        device('pre', 'preamp', { phantom }),
      ],
      cables: [link('c1', XLR, 'keys.out', 'di.in'), link('c2', XLR, 'di.out', 'pre.in')],
    });
  }

  it('sans 48 V : la sortie de la DI ne produit rien et porte le défaut « phantom-missing »', () => {
    const state = evaluate(CATALOG, keyboardOnDi(false));
    expect(portOf(state, 'di.out').faults).toContain('phantom-missing');
    expectSilent(state, 'di.out');
    expectSilent(state, 'pre.in');
    // Le signal arrive bien à l'entrée de la DI.
    expectLevel(portOf(state, 'di.in').peak, 3.9991, 'entrée de la DI');
  });

  it('avec le 48 V : le signal traverse la DI', () => {
    const state = evaluate(CATALOG, keyboardOnDi(true));
    expect(portOf(state, 'di.out').faults).not.toContain('phantom-missing');
    expect(portOf(state, 'di.out').phantom).toBe(true);
    expectLevel(portOf(state, 'pre.in').peak, 3.5753, 'entrée micro');
  });

  it("le 48 V ne remonte pas jusqu'à la source branchée à l'entrée de la DI", () => {
    const state = evaluate(CATALOG, keyboardOnDi(true));
    expect(portOf(state, 'di.in').phantom).toBe(false);
    expect(portOf(state, 'keys.out').phantom).toBe(false);
  });
});
