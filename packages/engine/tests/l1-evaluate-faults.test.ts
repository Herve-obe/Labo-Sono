// Tests d'acceptation du lot L1 : défauts électriques (contrat du lot L1, partie 2.6 ; PRD,
// section 4, « Défauts électriques simulés »). Un cas positif et un cas négatif par code.
//
// L'alimentation fantôme a son propre fichier (l1-evaluate-phantom.test.ts).
//
// Repères de calcul :
//   source de 100 Ω sur une entrée de 2 kΩ : rapport 20, pas de défaut d'impédance
//   seuils d'impédance (réponse F, revue par D-041) : avertissement « loaded-source » si la charge
//   est inférieure à 5 fois l'impédance de la source (minLoadToSourceRatio), défaut « impedance »
//   si elle est inférieure à 1 fois cette impédance (impedanceFaultRatio)
//   seuil de longueur (réponse E) : défaut au-delà de 6 m
import { describe, expect, it } from 'vitest';
import { FAULT_CODES, evaluate } from '@labo-sono/engine';
import type { Catalog, FaultCode, Installation, InstallationState } from '@labo-sono/engine';
import {
  BNC,
  ENGLISH_WORDS,
  EQUALS_BETWEEN_DOMAINS,
  JACK_TS,
  RJ45,
  SPEAKER_CABLE,
  XLR,
  XLR_CROSSED,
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
  loadOnly,
  messyRig,
  microphone,
  networkBox,
  passiveDi,
  passiveHub,
  placement,
  portOf,
  powerAmp,
  preamp,
  signalOf,
  splitter,
  withoutBalanced,
} from './support/l1-fixtures';

const CATALOG: Catalog = catalogOf(
  [
    // Sources électriques : +4 dBu à vide (profil « tone »), ou 0 dBu (profil « zero »).
    electricSource({ id: 'line-100', profile: 'tone', impedanceOhm: 100 }),
    electricSource({ id: 'line-1k', profile: 'tone', impedanceOhm: 1000 }),
    electricSource({ id: 'line-10k', profile: 'tone', impedanceOhm: 10000 }),
    electricSource({
      id: 'line-100-unbalanced',
      profile: 'tone',
      impedanceOhm: 100,
      balanced: false,
    }),
    electricSource({ id: 'zero-100', profile: 'zero', impedanceOhm: 100 }),
    electricSource({ id: 'zero-1k', profile: 'zero', impedanceOhm: 1000 }),
    electricSource({
      id: 'guitar',
      profile: 'tone',
      signal: 'instrument',
      impedanceOhm: 10000,
      balanced: false,
    }),
    // Micros : 2 mV/Pa ; 200 Ω ou 150 Ω.
    microphone({ id: 'mic-200' }),
    microphone({ id: 'mic-150', impedanceOhm: 150 }),
    // Entrées.
    activeStage({ id: 'line-stage' }),
    activeStage({ id: 'line-stage-unbalanced', balanced: false }),
    activeStage({ id: 'inverter', stages: [{ kind: 'polarity' }] }),
    preamp({ id: 'preamp' }),
    preamp({ id: 'preamp-1k', inImpedanceOhm: 1000 }),
    preamp({ id: 'preamp-1k5', inImpedanceOhm: 1500 }),
    preamp({ id: 'line-preamp', inSignal: 'line', inImpedanceOhm: 10000 }),
    // Appareils passifs.
    passiveDi('di-12', 12),
    passiveDi('di-2', 2),
    splitter('splitter'),
    passiveHub('y-split', ['in'], ['out-1', 'out-2']),
    passiveHub('y-split-3', ['in'], ['out-1', 'out-2', 'out-3']),
    passiveHub('y-join', ['a', 'b'], ['out']),
    passiveHub('coupler', ['in'], ['out']),
    adConverter('adc'),
    daConverter('dac'),
    networkBox('network-box'),
    passiveDi('di-10', 10),
    // Ports sans champ « balanced » (partie 7, point 7).
    withoutBalanced(
      electricSource({ id: 'unused', profile: 'tone', impedanceOhm: 100 }),
      'out',
      'line-100-no-flag',
    ),
    withoutBalanced(activeStage({ id: 'unused' }), 'in', 'line-stage-no-flag'),
    // Chaîne d'enceinte : amplificateur (sortie « speaker » de 0,1 Ω) et enceinte passive de 8 Ω.
    powerAmp('amp'),
    loadOnly({ id: 'speaker-box', signal: 'speaker', impedanceOhm: 8 }),
  ],
  [electricProfile('tone', 4), electricProfile('zero', 0), acousticProfile('voice', 94)],
);

function faultsOf(state: InstallationState, text: string): FaultCode[] {
  return portOf(state, text).faults;
}

// Source reliée à un appareil par un câble : « src.out » alimente « dut.in ».
function pair(
  sourceDef: string,
  dutDef: string,
  cable = XLR,
  lengthM = 3,
  dutParams: Record<string, boolean | number> = {},
): Installation {
  return installationOf({
    devices: [device('src', sourceDef), device('dut', dutDef, dutParams)],
    cables: [link('c1', cable, 'src.out', 'dut.in', lengthM)],
  });
}

// Micro excité par une voix de 94 dB SPL à 1 m, relié à un appareil.
function micInto(micDef: string, cables: Installation['cables'], devices: Installation['devices']) {
  return installationOf({
    devices: [device('mic-1', micDef), ...devices],
    cables,
    acousticSources: [acousticSource('voice-1', 'voice')],
    placements: [placement('voice-1', 'mic-1', 1)],
  });
}

describe('installation sans défaut', () => {
  it('une chaîne saine ne porte aucun défaut, ni sur les ports ni dans la liste', () => {
    const state = evaluate(CATALOG, pair('line-1k', 'line-stage'));
    expect(state.faults).toEqual([]);
    for (const port of state.ports) {
      expect(port.faults, `${port.device}.${port.port}`).toEqual([]);
    }
  });
});

describe('défaut « level-mismatch » : niveau inadapté', () => {
  // Sortie ligne dans une entrée micro (PRD, section 7 : « Sortie ligne du récepteur HF sur une
  // entrée micro »). Source de 100 Ω sur 2 kΩ : pas d'autre défaut.
  it('positif : une sortie ligne dans une entrée micro', () => {
    const state = evaluate(CATALOG, pair('line-100', 'preamp'));
    expect(faultsOf(state, 'dut.in')).toEqual(['level-mismatch']);
    // Le défaut est porté par l'entrée (contrat : « sur une entrée active analogique »).
    expect(faultsOf(state, 'src.out')).toEqual([]);
  });

  // Instrument dans une entrée ligne (exemple du contrat). La guitare de 10 kΩ sur 10 kΩ est aussi
  // une source chargée (rapport de 1, sous le seuil de 5).
  // Lot L2 (D-041, contrat du lot L2, partie 2.7) : un rapport de 1 n'est plus un défaut
  // « impedance » (il le faut inférieur à 1), c'est l'avertissement « loaded-source ». Avant le lot
  // L2, ce test attendait ['level-mismatch', 'impedance'].
  it('positif : un instrument dans une entrée ligne', () => {
    const state = evaluate(CATALOG, pair('guitar', 'line-stage'));
    expect(faultsOf(state, 'dut.in')).toEqual(['level-mismatch']);
    expect(portOf(state, 'dut.in').warnings).toContain('loaded-source');
  });

  it('négatif : une sortie ligne dans une entrée ligne, un micro dans une entrée micro', () => {
    expect(faultsOf(evaluate(CATALOG, pair('line-1k', 'line-stage')), 'dut.in')).toEqual([]);
    const state = evaluate(
      CATALOG,
      micInto('mic-200', [link('c1', XLR, 'mic-1.out', 'pre.in')], [device('pre', 'preamp')]),
    );
    expect(faultsOf(state, 'pre.in')).toEqual([]);
  });

  // La nature du signal est celle de la sortie non transparente la plus proche en amont.
  // Le couplage passif de test a des ports de nature « line », mais son chemin est transparent :
  // un micro qui le traverse reste un signal micro.
  it('négatif : un micro à travers un appareil transparent reste un signal micro', () => {
    const state = evaluate(
      CATALOG,
      micInto(
        'mic-200',
        [link('c1', XLR, 'mic-1.out', 'thru.in'), link('c2', XLR, 'thru.out', 'pre.in')],
        [device('thru', 'coupler'), device('pre', 'preamp')],
      ),
    );
    expect(faultsOf(state, 'pre.in')).toEqual([]);
  });

  // Le splitter de test a des ports de nature « mic », mais ses chemins sont transparents : une
  // sortie ligne qui le traverse reste un signal ligne, inadapté à une entrée micro.
  it('positif : une sortie ligne à travers un splitter transparent reste un signal ligne', () => {
    const state = evaluate(
      CATALOG,
      installationOf({
        devices: [device('src', 'line-100'), device('split', 'splitter'), device('pre', 'preamp')],
        cables: [link('c1', XLR, 'src.out', 'split.in'), link('c2', XLR, 'split.direct', 'pre.in')],
      }),
    );
    expect(faultsOf(state, 'pre.in')).toEqual(['level-mismatch']);
  });

  // Une DI passive n'est pas transparente : sa sortie est de nature micro. L'instrument qui la
  // traverse arrive donc adapté sur une entrée micro (charge vue : 12² × 2000 = 288 kΩ, pas de
  // défaut d'impédance).
  it('négatif : un instrument à travers une DI passive arrive adapté sur une entrée micro', () => {
    const state = evaluate(
      CATALOG,
      installationOf({
        devices: [device('gtr', 'guitar'), device('di', 'di-12'), device('pre', 'preamp')],
        cables: [link('c1', JACK_TS, 'gtr.out', 'di.in'), link('c2', XLR, 'di.out', 'pre.in')],
      }),
    );
    expect(faultsOf(state, 'pre.in')).toEqual([]);
    // L'entrée de la DI est passive : ce n'est pas une « entrée active », elle ne porte pas ce défaut.
    expect(faultsOf(state, 'di.in')).not.toContain('level-mismatch');
  });

  it('négatif : une liaison numérique ne porte pas ce défaut', () => {
    const state = evaluate(
      CATALOG,
      installationOf({
        devices: [device('src', 'line-1k'), device('ad', 'adc'), device('da', 'dac')],
        cables: [link('c1', XLR, 'src.out', 'ad.in'), link('c2', BNC, 'ad.out', 'da.in')],
      }),
    );
    expect(faultsOf(state, 'da.in')).toEqual([]);
    expect(faultsOf(state, 'ad.out')).toEqual([]);
  });
});

// Lot L2 (D-041, contrat du lot L2, partie 2.7) : une charge inférieure à 5 fois la source lève
// l'avertissement « loaded-source » ; le défaut « impedance » demande une charge inférieure à
// l'impédance de la source (impedanceFaultRatio : 1). Les tests de ce bloc marqués « lot L2 »
// attendaient le défaut avant le lot L2.
describe('charge et impédance de la source (réponse F ; lot L2 : avertissement sous 5, défaut sous 1)', () => {
  // Source ligne de 10 kΩ sur une entrée de 10 kΩ : 10 000 < 5 × 10 000, rapport de 1 exactement.
  // Lot L2 : avertissement sur la sortie et sur l'entrée, plus de défaut (avant : ['impedance']).
  it('lot L2 : source de 10 kΩ sur une entrée de 10 kΩ, avertissement porté par la sortie et par l’entrée', () => {
    const state = evaluate(CATALOG, pair('line-10k', 'line-stage'));
    expect(faultsOf(state, 'src.out')).toEqual([]);
    expect(faultsOf(state, 'dut.in')).toEqual([]);
    expect(portOf(state, 'src.out').warnings).toContain('loaded-source');
    expect(portOf(state, 'dut.in').warnings).toContain('loaded-source');
    // En aval du chemin actif, c'est un autre réseau : rien n'est signalé.
    expect(faultsOf(state, 'dut.out')).toEqual([]);
    expect(portOf(state, 'dut.out').warnings).not.toContain('loaded-source');
  });

  // Source de 1 kΩ sur 10 kΩ : 10 000 ≥ 5 × 1 000.
  it('négatif : source de 1 kΩ sur une entrée de 10 kΩ', () => {
    const state = evaluate(CATALOG, pair('line-1k', 'line-stage'));
    expect(faultsOf(state, 'src.out')).toEqual([]);
    expect(faultsOf(state, 'dut.in')).toEqual([]);
  });

  // Au seuil exact : micro de 200 Ω sur 1 kΩ (cahier, cas 17 : « charge minimale »).
  //   1000 n'est pas inférieur à 5 × 200 = 1000 : pas de défaut.
  it('négatif : au seuil exact (200 Ω sur 1 kΩ), la charge minimale est admise', () => {
    const state = evaluate(
      CATALOG,
      micInto('mic-200', [link('c1', XLR, 'mic-1.out', 'pre.in')], [device('pre', 'preamp-1k')]),
    );
    expect(faultsOf(state, 'mic-1.out')).toEqual([]);
    expect(faultsOf(state, 'pre.in')).toEqual([]);
  });

  // Exemple de L1-hypotheses.md (question F) : micro de 150 Ω sur trois entrées de 2 kΩ.
  //   charge : 2000 / 3 = 666,67 Ω ; seuil : 5 × 150 = 750 Ω ; 666,67 < 750 : source chargée
  // Lot L2 : rapport de 4,44, avertissement « loaded-source » (avant : défaut ['impedance']).
  it('lot L2 : micro de 150 Ω sur trois entrées de 2 kΩ en parallèle, avertissement', () => {
    const state = evaluate(
      CATALOG,
      micInto(
        'mic-150',
        [
          link('c1', XLR, 'mic-1.out', 'y.in'),
          link('c2', XLR, 'y.out-1', 'pre-a.in'),
          link('c3', XLR, 'y.out-2', 'pre-b.in'),
          link('c4', XLR, 'y.out-3', 'pre-c.in'),
        ],
        [
          device('y', 'y-split-3'),
          device('pre-a', 'preamp'),
          device('pre-b', 'preamp'),
          device('pre-c', 'preamp'),
        ],
      ),
    );
    expect(portOf(state, 'mic-1.out').loadOhm).toBeCloseTo(666.667, 2);
    expect(faultsOf(state, 'mic-1.out')).toEqual([]);
    expect(portOf(state, 'mic-1.out').warnings).toContain('loaded-source');
    for (const text of ['pre-a.in', 'pre-b.in', 'pre-c.in']) {
      expect(faultsOf(state, text), text).toEqual([]);
      expect(portOf(state, text).warnings, text).toContain('loaded-source');
    }
  });

  //   deux entrées : charge de 1000 Ω ; 1000 ≥ 750 : pas de défaut
  it('négatif : le même micro sur deux entrées de 2 kΩ', () => {
    const state = evaluate(
      CATALOG,
      micInto(
        'mic-150',
        [
          link('c1', XLR, 'mic-1.out', 'y.in'),
          link('c2', XLR, 'y.out-1', 'pre-a.in'),
          link('c3', XLR, 'y.out-2', 'pre-b.in'),
        ],
        [device('y', 'y-split'), device('pre-a', 'preamp'), device('pre-b', 'preamp')],
      ),
    );
    expect(faultsOf(state, 'mic-1.out')).toEqual([]);
    expect(faultsOf(state, 'pre-a.in')).toEqual([]);
  });

  // La charge est ramenée du bon côté du transformateur (D-023). Guitare de 10 kΩ.
  //   seuil du défaut : impedanceFaultRatio × 10 kΩ = 1 × 10 kΩ = 10 kΩ (rapport 1)
  //   seuil de l'avertissement : minLoadToSourceRatio × 10 kΩ = 5 × 10 kΩ = 50 kΩ (rapport 5)
  //   DI 12:1 sur 1,5 kΩ : 12² × 1500 = 216 kΩ ; 216 kΩ ≥ 50 kΩ : ni défaut ni avertissement
  //   DI 2:1 sur 1,5 kΩ  : 2² × 1500 = 6 kΩ ; 6 kΩ < 10 kΩ (rapport de 0,6) : défaut
  it('la charge est jugée une fois ramenée au primaire du transformateur', () => {
    const through = (di: string): InstallationState =>
      evaluate(
        CATALOG,
        installationOf({
          devices: [device('gtr', 'guitar'), device('di', di), device('pre', 'preamp-1k5')],
          cables: [link('c1', JACK_TS, 'gtr.out', 'di.in'), link('c2', XLR, 'di.out', 'pre.in')],
        }),
      );
    expect(faultsOf(through('di-12'), 'gtr.out')).toEqual([]);
    expect(faultsOf(through('di-12'), 'pre.in')).toEqual([]);
    expect(portOf(through('di-12'), 'gtr.out').warnings).not.toContain('loaded-source');
    expect(faultsOf(through('di-2'), 'gtr.out')).toEqual(['impedance']);
    expect(faultsOf(through('di-2'), 'pre.in')).toEqual(['impedance']);
  });

  // Source du côté secondaire (partie 7, point 11 ; contrat, partie 1.2). Boîte de direct prise à
  // l'envers : source ligne de 100 Ω sur « out », entrée de 10 kΩ sur « in ».
  //   seuil de l'avertissement : 5 × 100 Ω = 500 Ω de charge vue par la source ; défaut sous 100 Ω
  //   DI 12:1 : 10000 / 12² = 69,4 Ω ; rapport de 0,69 : défaut « impedance »
  //   DI 10:1 : 10000 / 10² = 100 Ω ; rapport de 1 exactement : avertissement, pas de défaut
  //   DI 2:1  : 10000 / 2² = 2500 Ω ; rapport de 25 : rien
  // Lot L2 (D-041) : avant, la DI 10:1 (rapport de 1) levait le défaut. Contrat du lot L2, partie
  // 8, point 12 : « au rapport 1 exactement : avertissement, pas défaut ». Partie 8.5, point 27
  // (D-045) : les seuils se comparent avec une marge relative de 1e-9, le résultat ne dépend donc
  // pas de l'arrondi du calcul à travers le transformateur. Ce test a été un temps affaibli en
  // « défaut ou avertissement, pas les deux » ; il est de nouveau strict.
  // Même jugement vu du primaire : la source y vaut 100 × n² (10 kΩ, puis 400 Ω) pour une charge
  // de 10 kΩ, soit un rapport de 1, puis de 25.
  it('la source placée au secondaire est jugée avec la charge ramenée de son côté', () => {
    const reversed = (di: string): InstallationState =>
      evaluate(
        CATALOG,
        installationOf({
          devices: [device('src', 'line-100'), device('di', di), device('load', 'line-stage')],
          cables: [link('c1', XLR, 'src.out', 'di.out'), link('c2', JACK_TS, 'di.in', 'load.in')],
        }),
      );
    expect(faultsOf(reversed('di-12'), 'src.out')).toEqual(['impedance']);
    expect(faultsOf(reversed('di-12'), 'load.in')).toEqual(['impedance']);
    expect(portOf(reversed('di-12'), 'src.out').warnings).not.toContain('loaded-source');
    const exact = reversed('di-10');
    for (const text of ['src.out', 'load.in']) {
      expect(faultsOf(exact, text), `${text} : pas de défaut au rapport 1`).toEqual([]);
      expect(portOf(exact, text).warnings, `${text} : avertissement au rapport 1`).toContain(
        'loaded-source',
      );
    }
    expect(exact.faults.map((fault) => fault.code)).not.toContain('impedance');
    expect(faultsOf(reversed('di-2'), 'src.out')).toEqual([]);
    expect(faultsOf(reversed('di-2'), 'load.in')).toEqual([]);
    expect(portOf(reversed('di-2'), 'src.out').warnings).not.toContain('loaded-source');
  });

  it("négatif : une sortie où rien n'est branché", () => {
    const state = evaluate(CATALOG, installationOf({ devices: [device('src', 'line-10k')] }));
    expect(faultsOf(state, 'src.out')).toEqual([]);
  });
});

// Contrat du lot L2, partie 8.5, point 27 (D-045) : les deux seuils se comparent avec une marge
// relative de 1e-9, pour que le résultat ne dépende pas de l'arrondi du calcul.
//   défaut « impedance »            si charge < impedanceFaultRatio × Zs × (1 - 1e-9)
//   avertissement « loaded-source » si charge < minLoadToSourceRatio × Zs × (1 - 1e-9)
// Réglages du catalogue de test : impedanceFaultRatio = 1, minLoadToSourceRatio = 5.
//
// Montage : source ligne de Zs = 100 Ω branchée sur la sortie « out » d'une boîte de direct de
// rapport n:1, prise à l'envers ; une entrée de R Ω sur « in ». Le transformateur divise par n² la
// charge vue du secondaire : la source voit R / n².
//   R = 100 × n²  : charge vue de 100 Ω, rapport de 1 exactement : avertissement, jamais défaut
//   R = 500 × n²  : charge vue de 500 Ω, rapport de 5 exactement : ni défaut ni avertissement
// Avant la correction, n = 7 donnait le défaut : 4900 / 7² se calculait 99,99999999999999 Ω.
describe('seuils d’impédance : marge d’arrondi de 1e-9 (lot L2, partie 8.5, point 27)', () => {
  const SOURCE_OHM = 100;
  const FAULT_RATIO = 1; // impedanceFaultRatio des réglages de test
  const WARNING_RATIO = 5; // minLoadToSourceRatio des réglages de test
  const TRANSFORMER_RATIOS = [3, 4, 5, 7, 10, 20];
  const LOADED_PORTS = ['src.out', 'load.in'];

  // Source de 100 Ω au secondaire d'un transformateur n:1, entrée de « loadOhm » au primaire.
  function behindTransformer(n: number, loadOhm: number): InstallationState {
    return evaluate(
      catalogOf(
        [
          electricSource({ id: 'source', profile: 'tone', impedanceOhm: SOURCE_OHM }),
          passiveDi('transformer', n),
          activeStage({ id: 'input', impedanceOhm: loadOhm }),
        ],
        [electricProfile('tone', 4)],
      ),
      installationOf({
        devices: [device('src', 'source'), device('di', 'transformer'), device('load', 'input')],
        cables: [link('c1', XLR, 'src.out', 'di.out'), link('c2', JACK_TS, 'di.in', 'load.in')],
      }),
    );
  }

  // La même source, branchée directement sur l'entrée de « loadOhm ».
  function direct(loadOhm: number): InstallationState {
    return evaluate(
      catalogOf(
        [
          electricSource({ id: 'source', profile: 'tone', impedanceOhm: SOURCE_OHM }),
          activeStage({ id: 'input', impedanceOhm: loadOhm }),
        ],
        [electricProfile('tone', 4)],
      ),
      installationOf({
        devices: [device('src', 'source'), device('load', 'input')],
        cables: [link('c1', XLR, 'src.out', 'load.in')],
      }),
    );
  }

  function expectWarningOnly(state: InstallationState, what: string): void {
    for (const text of LOADED_PORTS) {
      expect(faultsOf(state, text), `${what}, ${text} : aucun défaut`).toEqual([]);
      expect(portOf(state, text).warnings, `${what}, ${text} : avertissement`).toContain(
        'loaded-source',
      );
    }
    expect(state.faults, what).toEqual([]);
  }

  function expectFaultOnly(state: InstallationState, what: string): void {
    for (const text of LOADED_PORTS) {
      expect(faultsOf(state, text), `${what}, ${text} : défaut`).toEqual(['impedance']);
      expect(portOf(state, text).warnings, `${what}, ${text} : pas d'avertissement`).not.toContain(
        'loaded-source',
      );
    }
  }

  function expectNothing(state: InstallationState, what: string): void {
    for (const text of LOADED_PORTS) {
      expect(faultsOf(state, text), `${what}, ${text} : aucun défaut`).toEqual([]);
      expect(portOf(state, text).warnings, `${what}, ${text} : pas d'avertissement`).not.toContain(
        'loaded-source',
      );
    }
    expect(state.faults, what).toEqual([]);
  }

  // Rapport de 1 exactement, à travers le transformateur : R = 100 × n².
  //   n = 3 : 900 Ω ; n = 4 : 1600 Ω ; n = 5 : 2500 Ω ; n = 7 : 4900 Ω ; n = 10 : 10 kΩ ;
  //   n = 20 : 40 kΩ. Charge vue : 100 Ω à chaque fois.
  it.each(TRANSFORMER_RATIOS)(
    'rapport de 1 exactement derrière un transformateur de rapport %s : avertissement, pas de défaut',
    (n) => {
      const state = behindTransformer(n, FAULT_RATIO * SOURCE_OHM * n * n);
      expect(portOf(state, 'src.out').loadOhm).toBeCloseTo(FAULT_RATIO * SOURCE_OHM, 6);
      expectWarningOnly(state, `n = ${n}`);
    },
  );

  // Rapport de 5 exactement, à travers le transformateur : R = 500 × n², charge vue de 500 Ω.
  it.each(TRANSFORMER_RATIOS)(
    'rapport de 5 exactement derrière un transformateur de rapport %s : ni défaut ni avertissement',
    (n) => {
      const state = behindTransformer(n, WARNING_RATIO * SOURCE_OHM * n * n);
      expect(portOf(state, 'src.out').loadOhm).toBeCloseTo(WARNING_RATIO * SOURCE_OHM, 6);
      expectNothing(state, `n = ${n}`);
    },
  );

  // Juste sous les seuils : écart relatif de 1e-6, mille fois la marge. La marge ne cache pas un
  // vrai dépassement.
  //   R = 100 × n² × (1 - 1e-6) : charge vue de 99,9999 Ω, rapport de 0,999999 : défaut
  //   R = 500 × n² × (1 - 1e-6) : charge vue de 499,9995 Ω, rapport de 4,999995 : avertissement
  it.each(TRANSFORMER_RATIOS)(
    'juste sous le rapport 1 (écart relatif de 1e-6) derrière un transformateur de rapport %s : défaut',
    (n) => {
      expectFaultOnly(
        behindTransformer(n, FAULT_RATIO * SOURCE_OHM * n * n * (1 - 1e-6)),
        `n = ${n}`,
      );
    },
  );

  it.each(TRANSFORMER_RATIOS)(
    'juste sous le rapport 5 (écart relatif de 1e-6) derrière un transformateur de rapport %s : avertissement',
    (n) => {
      expectWarningOnly(
        behindTransformer(n, WARNING_RATIO * SOURCE_OHM * n * n * (1 - 1e-6)),
        `n = ${n}`,
      );
    },
  );

  // Sans transformateur, mêmes bornes : la marge vaut pour toute charge, pas pour les seules
  // charges ramenées.
  //   100 Ω × (1 - 1e-12) : dans la marge de 1e-9, tenu pour le rapport 1 : avertissement
  //   500 Ω × (1 - 1e-12) : dans la marge, tenu pour le rapport 5 : rien
  //   100 Ω × (1 - 1e-6)  : hors de la marge : défaut
  //   500 Ω × (1 - 1e-6)  : hors de la marge : avertissement
  it('sans transformateur : un écart relatif de 1e-12 reste dans la marge, un écart de 1e-6 en sort', () => {
    expectWarningOnly(direct(FAULT_RATIO * SOURCE_OHM), 'rapport de 1 exactement');
    expectWarningOnly(direct(FAULT_RATIO * SOURCE_OHM * (1 - 1e-12)), 'rapport 1, écart de 1e-12');
    expectFaultOnly(direct(FAULT_RATIO * SOURCE_OHM * (1 - 1e-6)), 'rapport 1, écart de 1e-6');
    expectNothing(direct(WARNING_RATIO * SOURCE_OHM), 'rapport de 5 exactement');
    expectNothing(direct(WARNING_RATIO * SOURCE_OHM * (1 - 1e-12)), 'rapport 5, écart de 1e-12');
    expectWarningOnly(direct(WARNING_RATIO * SOURCE_OHM * (1 - 1e-6)), 'rapport 5, écart de 1e-6');
  });
});

describe('défaut « unbalanced-long » (réponse E : au-delà de 6 m)', () => {
  // Câble jack asymétrique de 10 m entre une guitare et une DI passive (rien derrière la DI : la
  // guitare n'est pas chargée, donc pas de défaut d'impédance).
  it('positif : câble asymétrique de 10 m, porté par les deux ports reliés', () => {
    const state = evaluate(
      CATALOG,
      installationOf({
        devices: [device('gtr', 'guitar'), device('di', 'di-12')],
        cables: [link('c1', JACK_TS, 'gtr.out', 'di.in', 10)],
      }),
    );
    expect(faultsOf(state, 'gtr.out')).toEqual(['unbalanced-long']);
    expect(faultsOf(state, 'di.in')).toEqual(['unbalanced-long']);
    expect(faultsOf(state, 'di.out')).toEqual([]);
  });

  it('positif : câble symétrique de 10 m sur une sortie asymétrique', () => {
    const state = evaluate(CATALOG, pair('line-100-unbalanced', 'line-stage', XLR, 10));
    expect(faultsOf(state, 'src.out')).toEqual(['unbalanced-long']);
    expect(faultsOf(state, 'dut.in')).toEqual(['unbalanced-long']);
  });

  it('positif : câble symétrique de 10 m sur une entrée asymétrique', () => {
    const state = evaluate(CATALOG, pair('line-100', 'line-stage-unbalanced', XLR, 10));
    expect(faultsOf(state, 'src.out')).toEqual(['unbalanced-long']);
    expect(faultsOf(state, 'dut.in')).toEqual(['unbalanced-long']);
  });

  it('positif : câble asymétrique de 10 m entre deux ports symétriques', () => {
    const state = evaluate(CATALOG, pair('line-100', 'line-stage', XLR_UNBALANCED, 10));
    expect(faultsOf(state, 'src.out')).toEqual(['unbalanced-long']);
    expect(faultsOf(state, 'dut.in')).toEqual(['unbalanced-long']);
  });

  it('négatif : la même liaison asymétrique, à 5 m', () => {
    const state = evaluate(CATALOG, pair('line-100-unbalanced', 'line-stage', XLR, 5));
    expect(faultsOf(state, 'src.out')).toEqual([]);
    expect(faultsOf(state, 'dut.in')).toEqual([]);
  });

  // « Plus long que » 6 m : à 6 m exactement, pas de défaut ; à 6,5 m, défaut.
  it('le seuil est strict : pas de défaut à 6 m, défaut à 6,5 m', () => {
    const at6 = evaluate(CATALOG, pair('line-100-unbalanced', 'line-stage', XLR, 6));
    const at6p5 = evaluate(CATALOG, pair('line-100-unbalanced', 'line-stage', XLR, 6.5));
    expect(faultsOf(at6, 'dut.in')).toEqual([]);
    expect(faultsOf(at6p5, 'dut.in')).toEqual(['unbalanced-long']);
  });

  it('négatif : liaison entièrement symétrique de 80 m', () => {
    const state = evaluate(CATALOG, pair('line-100', 'line-stage', XLR, 80));
    expect(faultsOf(state, 'src.out')).toEqual([]);
    expect(faultsOf(state, 'dut.in')).toEqual([]);
  });

  // Partie 7, point 7 : un port analogique sans champ « balanced » est tenu pour asymétrique.
  it('positif : câble symétrique de 10 m sur une sortie sans champ « balanced »', () => {
    const state = evaluate(CATALOG, pair('line-100-no-flag', 'line-stage', XLR, 10));
    expect(faultsOf(state, 'src.out')).toEqual(['unbalanced-long']);
    expect(faultsOf(state, 'dut.in')).toEqual(['unbalanced-long']);
  });

  it('positif : câble symétrique de 10 m sur une entrée sans champ « balanced »', () => {
    const state = evaluate(CATALOG, pair('line-100', 'line-stage-no-flag', XLR, 10));
    expect(faultsOf(state, 'src.out')).toEqual(['unbalanced-long']);
    expect(faultsOf(state, 'dut.in')).toEqual(['unbalanced-long']);
  });

  it('négatif : les mêmes ports sans champ « balanced », à 5 m', () => {
    const output = evaluate(CATALOG, pair('line-100-no-flag', 'line-stage', XLR, 5));
    const input = evaluate(CATALOG, pair('line-100', 'line-stage-no-flag', XLR, 5));
    expect(output.faults).toEqual([]);
    expect(input.faults).toEqual([]);
  });

  // Partie 7, point 7 : le défaut ne concerne que les réseaux de nature « mic », « line » ou
  // « instrument ». Une liaison d'enceinte est asymétrique par nature (câble à deux conducteurs,
  // ports sans champ « balanced ») : 30 m de câble n'y sont pas un défaut.
  //   la liaison ligne en amont (3 m, symétrique) est saine ; la charge de 8 Ω vaut 80 fois les
  //   0,1 Ω de la sortie : pas de défaut d'impédance non plus
  it("négatif : liaison d'enceinte de 30 m, asymétrique par nature", () => {
    const state = evaluate(
      CATALOG,
      installationOf({
        devices: [device('src', 'line-1k'), device('amp-1', 'amp'), device('box-1', 'speaker-box')],
        cables: [
          link('c1', XLR, 'src.out', 'amp-1.in'),
          link('c2', SPEAKER_CABLE, 'amp-1.out', 'box-1.in', 30),
        ],
      }),
    );
    expect(faultsOf(state, 'amp-1.out')).toEqual([]);
    expect(faultsOf(state, 'box-1.in')).toEqual([]);
    expect(state.faults).toEqual([]);
  });

  // Le défaut ne concerne que les réseaux analogiques : un câble coaxial numérique de 20 m et un
  // câble réseau de 50 m, tous deux asymétriques, ne le portent pas.
  it('négatif : liaisons numérique et réseau, même longues', () => {
    const state = evaluate(
      CATALOG,
      installationOf({
        devices: [
          device('src', 'line-1k'),
          device('ad', 'adc'),
          device('da', 'dac'),
          device('box-a', 'network-box'),
          device('box-b', 'network-box'),
        ],
        cables: [
          link('c1', XLR, 'src.out', 'ad.in'),
          link('c2', BNC, 'ad.out', 'da.in', 20),
          link('c3', RJ45, 'box-a.net', 'box-b.net', 50),
        ],
      }),
    );
    for (const text of ['ad.out', 'da.in', 'box-a.net', 'box-b.net']) {
      expect(faultsOf(state, text), text).toEqual([]);
    }
    expect(state.faults).toEqual([]);
  });
});

describe('défaut « polarity-inverted » et polarité des signaux', () => {
  // Étage d'inversion commandé par un paramètre : une inversion, nombre impair.
  it('positif : un étage de polarité actif inverse le signal à partir de la sortie', () => {
    const state = evaluate(
      CATALOG,
      installationOf({
        devices: [
          device('src', 'line-1k'),
          device('pre', 'line-preamp', { polarity: true }),
          device('next', 'line-stage'),
        ],
        cables: [link('c1', XLR, 'src.out', 'pre.in'), link('c2', XLR, 'pre.out', 'next.in')],
      }),
    );
    // En amont de l'étage : rien n'est inversé.
    expect(signalOf(portOf(state, 'src.out'), 'src').polarityInverted).toBe(false);
    expect(signalOf(portOf(state, 'pre.in'), 'src').polarityInverted).toBe(false);
    expect(faultsOf(state, 'pre.in')).toEqual([]);
    // À partir de la sortie, et en aval.
    for (const text of ['pre.out', 'next.in', 'next.out']) {
      expect(signalOf(portOf(state, text), 'src').polarityInverted, text).toBe(true);
      expect(faultsOf(state, text), text).toEqual(['polarity-inverted']);
    }
  });

  it('négatif : le même étage, paramètre à faux', () => {
    const state = evaluate(CATALOG, pair('line-1k', 'line-preamp', XLR, 3, { polarity: false }));
    expect(signalOf(portOf(state, 'dut.out'), 'src').polarityInverted).toBe(false);
    expect(faultsOf(state, 'dut.out')).toEqual([]);
  });

  it('positif : un étage de polarité sans condition inverse toujours', () => {
    const state = evaluate(CATALOG, pair('line-1k', 'inverter'));
    expect(signalOf(portOf(state, 'dut.in'), 'src').polarityInverted).toBe(false);
    expect(signalOf(portOf(state, 'dut.out'), 'src').polarityInverted).toBe(true);
    expect(faultsOf(state, 'dut.out')).toEqual(['polarity-inverted']);
  });

  // Câble croisé (points 2 et 3 inversés) : une inversion, du côté du câble opposé à la source.
  it('positif : un câble croisé inverse le signal au port qu’il alimente', () => {
    const state = evaluate(CATALOG, pair('line-1k', 'line-stage', XLR_CROSSED));
    expect(signalOf(portOf(state, 'src.out'), 'src').polarityInverted).toBe(false);
    expect(faultsOf(state, 'src.out')).toEqual([]);
    for (const text of ['dut.in', 'dut.out']) {
      expect(signalOf(portOf(state, text), 'src').polarityInverted, text).toBe(true);
      expect(faultsOf(state, text), text).toEqual(['polarity-inverted']);
    }
  });

  // Nombre pair : un câble croisé puis un étage de polarité. Deux inversions s'annulent.
  it('négatif : câble croisé puis étage de polarité, deux inversions s’annulent', () => {
    const state = evaluate(
      CATALOG,
      pair('line-1k', 'line-preamp', XLR_CROSSED, 3, { polarity: true }),
    );
    // Une inversion à l'entrée, deux à la sortie.
    expect(signalOf(portOf(state, 'dut.in'), 'src').polarityInverted).toBe(true);
    expect(faultsOf(state, 'dut.in')).toEqual(['polarity-inverted']);
    expect(signalOf(portOf(state, 'dut.out'), 'src').polarityInverted).toBe(false);
    expect(faultsOf(state, 'dut.out')).toEqual([]);
  });

  // Nombre pair dans un même réseau passif : deux câbles croisés à la suite, reliés par un
  // couplage passif.
  it('négatif : deux câbles croisés à la suite s’annulent', () => {
    const state = evaluate(
      CATALOG,
      installationOf({
        devices: [device('src', 'line-1k'), device('thru', 'coupler'), device('dut', 'line-stage')],
        cables: [
          link('c1', XLR_CROSSED, 'src.out', 'thru.in'),
          link('c2', XLR_CROSSED, 'thru.out', 'dut.in'),
        ],
      }),
    );
    // Après le premier câble : une inversion.
    expect(signalOf(portOf(state, 'thru.in'), 'src').polarityInverted).toBe(true);
    // Après le second : deux inversions.
    expect(signalOf(portOf(state, 'dut.in'), 'src').polarityInverted).toBe(false);
    expect(faultsOf(state, 'dut.in')).toEqual([]);
  });

  // Nombre impair : deux câbles croisés puis un étage de polarité, soit trois inversions.
  it('positif : trois inversions (deux câbles croisés et un étage) laissent le signal inversé', () => {
    const state = evaluate(
      CATALOG,
      installationOf({
        devices: [
          device('src', 'line-1k'),
          device('thru', 'coupler'),
          device('dut', 'line-preamp', { polarity: true }),
        ],
        cables: [
          link('c1', XLR_CROSSED, 'src.out', 'thru.in'),
          link('c2', XLR_CROSSED, 'thru.out', 'dut.in'),
        ],
      }),
    );
    expect(signalOf(portOf(state, 'dut.in'), 'src').polarityInverted).toBe(false);
    expect(signalOf(portOf(state, 'dut.out'), 'src').polarityInverted).toBe(true);
    expect(faultsOf(state, 'dut.out')).toEqual(['polarity-inverted']);
  });

  it("l'inversion de polarité ne change pas le niveau", () => {
    const straight = evaluate(CATALOG, pair('line-1k', 'line-stage', XLR));
    const crossed = evaluate(CATALOG, pair('line-1k', 'line-stage', XLR_CROSSED));
    expect(portOf(crossed, 'dut.in').peak).toBe(portOf(straight, 'dut.in').peak);
  });
});

describe('défaut « outputs-in-parallel » : deux sorties en parallèle (cahier, cas 41 et 42)', () => {
  function parallel(first: string, second: string): Installation {
    return installationOf({
      devices: [
        device('src-a', first),
        device('src-b', second),
        device('y', 'y-join'),
        device('dut', 'line-stage'),
      ],
      cables: [
        link('c1', XLR, 'src-a.out', 'y.a'),
        link('c2', XLR, 'src-b.out', 'y.b'),
        link('c3', XLR, 'y.out', 'dut.in'),
      ],
    });
  }

  // Cas 41 : deux sorties de 100 Ω, à 0 dBu à vide, reliées ensemble sur une entrée de 10 kΩ.
  //   chaque sortie débite dans l'autre en parallèle avec l'entrée :
  //     1 / (1 / 100 + 1 / 10000) = 99,0099 Ω
  //   pont diviseur : 20 log(99,0099 / (100 + 99,0099)) = 20 × log10(0,497512) = -6,0639 dB
  //   chaque signal arrive à 0 - 6,0639 = -6,0639 dBu
  it('cas 41 : deux sorties identiques, chaque signal perd 6,06 dB', () => {
    const state = evaluate(CATALOG, parallel('zero-100', 'zero-100'));
    const input = portOf(state, 'dut.in');
    expect(input.signals.map((signal) => signal.origin)).toEqual(['src-a', 'src-b']);
    expectLevel(signalOf(input, 'src-a').peak, -6.0639, 'signal de la première sortie');
    expectLevel(signalOf(input, 'src-b').peak, -6.0639, 'signal de la seconde sortie');
  });

  // Avant le lot L3, les signaux ne sont pas additionnés : le niveau du port est celui du plus
  // fort, soit -6,0639 dBu (la somme de deux signaux identiques donnerait 6 dB de plus).
  it('cas 41 : le niveau du port est celui du signal le plus fort, sans addition', () => {
    const state = evaluate(CATALOG, parallel('zero-100', 'zero-100'));
    expectLevel(portOf(state, 'dut.in').peak, -6.0639, 'niveau du port');
  });

  it('cas 41 : le défaut est porté par tous les ports du réseau, et par eux seuls', () => {
    const state = evaluate(CATALOG, parallel('zero-100', 'zero-100'));
    for (const text of ['src-a.out', 'src-b.out', 'y.a', 'y.b', 'y.out', 'dut.in']) {
      expect(faultsOf(state, text), text).toEqual(['outputs-in-parallel']);
    }
    // La sortie de l'étage actif est sur un autre réseau.
    expect(faultsOf(state, 'dut.out')).toEqual([]);
    const reports = state.faults.filter((report) => report.code === 'outputs-in-parallel');
    expect(reports.length).toBeGreaterThanOrEqual(1);
  });

  //   charge vue par chaque sortie : l'autre sortie en parallèle avec l'entrée, 99,0099 Ω
  it('cas 41 : loadOhm de chaque sortie est 99,01 Ω', () => {
    const state = evaluate(CATALOG, parallel('zero-100', 'zero-100'));
    expect(portOf(state, 'src-a.out').loadOhm).toBeCloseTo(99.0099, 3);
    expect(portOf(state, 'src-b.out').loadOhm).toBeCloseTo(99.0099, 3);
  });

  // Cas 42 : une sortie de 100 Ω (src-a) et une sortie de 1 kΩ (src-b), 0 dBu à vide chacune.
  //   charge vue par la sortie de 100 Ω : 1 / (1 / 1000 + 1 / 10000) = 909,0909 Ω
  //   son signal : 20 log(909,0909 / 1009,0909) = 20 × log10(0,900901) = -0,9065 dB
  //   charge vue par la sortie de 1 kΩ : 1 / (1 / 100 + 1 / 10000) = 99,0099 Ω
  //   son signal : 20 log(99,0099 / 1099,0099) = 20 × log10(0,090090) = -20,9065 dB
  it('cas 42 : deux sorties différentes, la plus faible impédance domine', () => {
    const state = evaluate(CATALOG, parallel('zero-100', 'zero-1k'));
    const input = portOf(state, 'dut.in');
    expect(input.signals.map((signal) => signal.origin)).toEqual(['src-a', 'src-b']);
    expectLevel(signalOf(input, 'src-a').peak, -0.9065, 'signal de la sortie de 100 Ω');
    expectLevel(signalOf(input, 'src-b').peak, -20.9065, 'signal de la sortie de 1 kΩ');
    expectLevel(input.peak, -0.9065, 'niveau du port : le plus fort');
    expect(faultsOf(state, 'dut.in')).toEqual(['outputs-in-parallel']);
  });

  it('cas 42 : loadOhm vaut 909,09 Ω pour la sortie de 100 Ω et 99,01 Ω pour celle de 1 kΩ', () => {
    const state = evaluate(CATALOG, parallel('zero-100', 'zero-1k'));
    expect(portOf(state, 'src-a.out').loadOhm).toBeCloseTo(909.0909, 3);
    expect(portOf(state, 'src-b.out').loadOhm).toBeCloseTo(99.0099, 3);
  });

  // Les deux signaux traversent ensuite le chemin actif (gain unité) : la sortie les porte tous
  // les deux, à vide, triés par origine.
  it('en aval, les deux signaux restent distincts et triés par origine', () => {
    const state = evaluate(CATALOG, parallel('zero-100', 'zero-1k'));
    const out = portOf(state, 'dut.out');
    expect(out.signals.map((signal) => signal.origin)).toEqual(['src-a', 'src-b']);
    expectLevel(signalOf(out, 'src-a').peak, -0.9065, 'signal de src-a en sortie');
    expectLevel(signalOf(out, 'src-b').peak, -20.9065, 'signal de src-b en sortie');
    expectLevel(out.peak, -0.9065, 'niveau de la sortie');
  });

  it("l'ordre des signaux ne dépend pas de l'ordre des appareils dans l'installation", () => {
    const swapped = installationOf({
      devices: [
        device('y', 'y-join'),
        device('src-b', 'zero-1k'),
        device('dut', 'line-stage'),
        device('src-a', 'zero-100'),
      ],
      cables: [
        link('c3', XLR, 'y.out', 'dut.in'),
        link('c2', XLR, 'src-b.out', 'y.b'),
        link('c1', XLR, 'src-a.out', 'y.a'),
      ],
    });
    const input = portOf(evaluate(CATALOG, swapped), 'dut.in');
    expect(input.signals.map((signal) => signal.origin)).toEqual(['src-a', 'src-b']);
    expectLevel(signalOf(input, 'src-a').peak, -0.9065, 'signal de la sortie de 100 Ω');
  });

  it('positif : deux micros reliés ensemble (les générateurs comptent comme des sorties)', () => {
    const state = evaluate(
      CATALOG,
      installationOf({
        devices: [
          device('mic-a', 'mic-200'),
          device('mic-b', 'mic-200'),
          device('y', 'y-join'),
          device('pre', 'preamp'),
        ],
        cables: [
          link('c1', XLR, 'mic-a.out', 'y.a'),
          link('c2', XLR, 'mic-b.out', 'y.b'),
          link('c3', XLR, 'y.out', 'pre.in'),
        ],
        acousticSources: [acousticSource('voice-1', 'voice')],
        placements: [placement('voice-1', 'mic-a', 1)],
      }),
    );
    expect(faultsOf(state, 'mic-a.out')).toContain('outputs-in-parallel');
    expect(faultsOf(state, 'mic-b.out')).toContain('outputs-in-parallel');
    expect(faultsOf(state, 'pre.in')).toContain('outputs-in-parallel');
  });

  it('négatif : une sortie répartie sur deux entrées', () => {
    const state = evaluate(
      CATALOG,
      installationOf({
        devices: [
          device('src', 'line-100'),
          device('y', 'y-split'),
          device('dut-a', 'line-stage'),
          device('dut-b', 'line-stage'),
        ],
        cables: [
          link('c1', XLR, 'src.out', 'y.in'),
          link('c2', XLR, 'y.out-1', 'dut-a.in'),
          link('c3', XLR, 'y.out-2', 'dut-b.in'),
        ],
      }),
    );
    expect(state.faults).toEqual([]);
    for (const port of state.ports) {
      expect(port.faults, `${port.device}.${port.port}`).toEqual([]);
    }
  });

  it('négatif : deux sources sur deux réseaux séparés', () => {
    const state = evaluate(
      CATALOG,
      installationOf({
        devices: [
          device('src-a', 'line-100'),
          device('src-b', 'line-100'),
          device('dut-a', 'line-stage'),
          device('dut-b', 'line-stage'),
        ],
        cables: [
          link('c1', XLR, 'src-a.out', 'dut-a.in'),
          link('c2', XLR, 'src-b.out', 'dut-b.in'),
        ],
      }),
    );
    expect(state.faults).toEqual([]);
  });
});

describe('liste des défauts et cohérence avec les ports', () => {
  const { catalog, installation } = messyRig();

  function indexOfPort(state: InstallationState, deviceId: string, portId: string): number {
    return state.ports.findIndex((port) => port.device === deviceId && port.port === portId);
  }

  it("l'installation de test réunit les sept défauts du contrat", () => {
    const state = evaluate(catalog, installation);
    expect([...new Set(state.faults.map((report) => report.code))].sort()).toEqual(
      [...FAULT_CODES].sort(),
    );
  });

  it('les défauts attendus sont portés par les ports attendus', () => {
    const state = evaluate(catalog, installation);
    // Guitare de 10 kΩ, câble jack croisé de 10 m, entrée ligne de 10 kΩ.
    expect(faultsOf(state, 'gtr.out')).toEqual(['impedance', 'unbalanced-long']);
    expect(faultsOf(state, 'stage-1.in')).toEqual([
      'level-mismatch',
      'impedance',
      'unbalanced-long',
      'polarity-inverted',
    ]);
    expect(faultsOf(state, 'stage-1.out')).toEqual(['polarity-inverted']);
    // Statique sans 48 V, ruban sous 48 V.
    expect(faultsOf(state, 'cond-1.out')).toEqual(['phantom-missing']);
    expect(faultsOf(state, 'rib-1.out')).toEqual(['phantom-danger']);
    // Deux sorties en parallèle.
    for (const text of ['src-a.out', 'src-b.out', 'y.a', 'y.b', 'y.out', 'stage-2.in']) {
      expect(faultsOf(state, text), text).toEqual(['outputs-in-parallel']);
    }
    // Chaîne saine.
    for (const text of ['dyn-1.out', 'pre-2.in', 'pre-2.out', 'ad-1.in', 'ad-1.out']) {
      expect(faultsOf(state, text), text).toEqual([]);
    }
  });

  it("les défauts d'un port sont dans l'ordre de FAULT_CODES, sans doublon", () => {
    const state = evaluate(catalog, installation);
    for (const port of state.ports) {
      const ranks = port.faults.map((code) => FAULT_CODES.indexOf(code));
      expect(ranks, `${port.device}.${port.port}`).not.toContain(-1);
      expect(ranks, `${port.device}.${port.port}`).toEqual(
        [...new Set(ranks)].sort((a, b) => a - b),
      );
    }
  });

  it("la liste des défauts suit l'ordre de FAULT_CODES, puis l'ordre des ports", () => {
    const state = evaluate(catalog, installation);
    expect(state.faults.length).toBeGreaterThanOrEqual(FAULT_CODES.length);
    // Clé de tri d'un rapport : rang de son code, puis rang de son premier port dans l'état.
    const keys = state.faults.map((report) => {
      const firstPort = Math.min(
        ...report.ports.map((port) => indexOfPort(state, port.device, port.port)),
      );
      return [FAULT_CODES.indexOf(report.code), firstPort] as const;
    });
    for (let index = 1; index < keys.length; index += 1) {
      const previous = keys[index - 1] ?? [0, 0];
      const current = keys[index] ?? [0, 0];
      const ordered =
        previous[0] < current[0] || (previous[0] === current[0] && previous[1] <= current[1]);
      expect(ordered, `rapport ${index} : ${JSON.stringify(state.faults[index])}`).toBe(true);
    }
  });

  it('chaque rapport désigne un code connu et des ports qui existent', () => {
    const state = evaluate(catalog, installation);
    for (const report of state.faults) {
      expect(Object.keys(report).sort()).toEqual(['code', 'message', 'ports']);
      expect(FAULT_CODES).toContain(report.code);
      expect(report.ports.length).toBeGreaterThanOrEqual(1);
      for (const port of report.ports) {
        expect(Object.keys(port).sort()).toEqual(['device', 'port']);
        expect(
          indexOfPort(state, port.device, port.port),
          `${report.code} : ${port.device}.${port.port}`,
        ).toBeGreaterThanOrEqual(0);
      }
    }
  });

  it('tout défaut porté par un port figure dans un rapport qui cite ce port', () => {
    const state = evaluate(catalog, installation);
    for (const port of state.ports) {
      for (const code of port.faults) {
        const cited = state.faults.some(
          (report) =>
            report.code === code &&
            report.ports.some(
              (candidate) => candidate.device === port.device && candidate.port === port.port,
            ),
        );
        expect(cited, `${code} sur ${port.device}.${port.port}`).toBe(true);
      }
    }
  });

  it('tout rapport cite au moins un port qui porte son code', () => {
    const state = evaluate(catalog, installation);
    for (const report of state.faults) {
      const carried = report.ports.some((candidate) =>
        portOf(state, `${candidate.device}.${candidate.port}`).faults.includes(report.code),
      );
      expect(carried, JSON.stringify(report)).toBe(true);
    }
  });

  it('chaque message est une phrase en français, sans retour à la ligne', () => {
    const state = evaluate(catalog, installation);
    for (const report of state.faults) {
      expect(typeof report.message).toBe('string');
      expect(report.message.trim().length, report.code).toBeGreaterThan(0);
      expect(report.message, report.code).toBe(report.message.trim());
      expect(report.message, report.code).not.toMatch(/[\r\n]/);
      expect(report.message, report.code).not.toMatch(ENGLISH_WORDS);
      // D-029 : jamais de signe « = » entre un niveau numérique et un niveau analogique.
      expect(report.message, report.code).not.toMatch(EQUALS_BETWEEN_DOMAINS);
    }
  });

  it('deux défauts de codes différents ont des messages différents', () => {
    const state = evaluate(catalog, installation);
    const messageByCode = new Map<string, string>();
    for (const report of state.faults) {
      if (!messageByCode.has(report.code)) {
        messageByCode.set(report.code, report.message);
      }
    }
    expect(new Set(messageByCode.values()).size).toBe(messageByCode.size);
  });
});
