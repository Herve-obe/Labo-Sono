// Tests d'acceptation du lot L2 : règles d'état modifiées par D-041 (contrat du lot L2, partie 2.7,
// et partie 8, points 11 à 13).
//
// Ces règles remplacent les lignes correspondantes des parties 2.5 et 2.6 du contrat du lot L1 :
//   - « low » : seulement si le signal le plus fort du port a traversé un chemin actif ;
//   - charge sous minLoadToSourceRatio fois l'impédance de la source : avertissement
//     « loaded-source », et non plus défaut ;
//   - défaut « impedance » : rapport sous impedanceFaultRatio (1 ; à 0, jamais) ;
//   - « phantom-missing » : seulement si la sortie est reliée à une entrée d'un autre appareil ;
//   - « unbalanced-long » : pas sur une liaison d'enceinte ;
//   - port « speaker » : jamais « low », « clipping » à son niveau maximal, pas de « marge réduite ».
//
// Les niveaux sont posés à la main. Profils : « tone », +4 dBu à l'effort moyen (-6 et +14 aux
// efforts faible et fort) ; « soft », -10 dBu à l'effort moyen. Facteur de crête nul : la crête vaut
// le niveau moyen. Seuil « trop faible » d'un port ligne : -18 dBFS, soit 0 dBu par l'alignement.
import { describe, expect, it } from 'vitest';
import { WARNING_CODES, evaluate } from '@labo-sono/engine';
import type {
  Catalog,
  EngineSettings,
  EquipmentDef,
  InstallationState,
  PortState,
} from '@labo-sono/engine';
import {
  SPEAKER_CABLE,
  XLR,
  XLR_UNBALANCED,
  acousticProfile,
  acousticSource,
  activeStage,
  adConverter,
  catalogOf,
  device,
  electricProfile,
  electricSource,
  expectLevel,
  installationOf,
  link,
  microphone,
  passiveBox,
  passiveHub,
  placement,
  portOf,
  preamp,
  splitter,
  withSettings,
} from './support/l1-fixtures';
import { testAmp, testSpeaker } from './support/l2-fixtures';

const PROFILES = [
  electricProfile('tone', 4),
  electricProfile('soft', -10),
  acousticProfile('voice', 94),
];

function catalogWith(equipment: EquipmentDef[], overrides: Partial<EngineSettings> = {}): Catalog {
  return withSettings(catalogOf(equipment, PROFILES), overrides);
}

// Boîtier de test à un seul port, bidirectionnel, de niveau micro, sans chemin interne.
function bidirBox(id: string): EquipmentDef {
  return {
    id,
    family: 'transport',
    label: `Boîtier bidirectionnel de test ${id}`,
    ports: [
      {
        id: 'io',
        label: 'Accès',
        connector: 'xlr3',
        gender: 'female',
        direction: 'bidir',
        signal: 'mic',
        balanced: true,
      },
    ],
    params: [],
    behavior: 'test-bidir',
    paths: [],
    generators: [],
    phantomSupplies: [],
    assumptions: [],
  };
}

function codesOf(state: InstallationState): string[] {
  return state.faults.map((fault) => fault.code);
}

function amplifiedOf(port: PortState): boolean[] {
  return port.signals.map((signal) => signal.amplified);
}

// ---------------------------------------------------------------------------------------------
// « low » et « amplified »
// ---------------------------------------------------------------------------------------------

describe('état « low » : seulement pour un signal amplifié', () => {
  const equipment = [
    electricSource({ id: 'soft-source', profile: 'soft', impedanceOhm: 100 }),
    electricSource({ id: 'tone-source', profile: 'tone', impedanceOhm: 100 }),
    activeStage({ id: 'stage' }),
    passiveBox({ id: 'wire', inSignal: 'line', transparent: true }),
    adConverter('adc'),
    microphone({ id: 'mic' }),
    preamp({ id: 'pre' }),
  ];

  // Source de -10 dBu (100 Ω) sur une entrée ligne de 10 kΩ, puis une seconde entrée ligne :
  //   pont diviseur : 20 log(10000 / 10100) = -0,0864 dB ; à l'entrée : -10,0864 dBu ;
  //   sortie de l'étage, gain unité : -10,0864 dBu à vide ; chargée par 10 kΩ : -10,1729 dBu.
  // Tout est sous 0 dBu. Seuls les ports atteints après un chemin actif sont « trop faibles ».
  function softChain(): InstallationState {
    return evaluate(
      catalogWith(equipment),
      installationOf({
        devices: [device('src', 'soft-source'), device('st-1', 'stage'), device('st-2', 'stage')],
        cables: [link('c1', XLR, 'src.out', 'st-1.in'), link('c2', XLR, 'st-1.out', 'st-2.in')],
      }),
    );
  }

  it('la sortie d’une source et l’entrée qu’elle alimente ne sont jamais « low »', () => {
    const state = softChain();
    expectLevel(portOf(state, 'st-1.in').peak, -10 + 20 * Math.log10(10000 / 10100), 'st-1.in');
    expect(portOf(state, 'src.out').status).toBe('ok');
    expect(portOf(state, 'st-1.in').status).toBe('ok');
  });

  it('après un chemin actif, le même niveau est « low », en sortie comme à l’entrée suivante', () => {
    const state = softChain();
    expect(portOf(state, 'st-1.out').status).toBe('low');
    expect(portOf(state, 'st-2.in').status).toBe('low');
    expect(portOf(state, 'st-2.out').status).toBe('low');
  });

  it('chaque signal dit s’il a traversé un chemin actif (« amplified »)', () => {
    const state = softChain();
    expect(amplifiedOf(portOf(state, 'src.out'))).toEqual([false]);
    expect(amplifiedOf(portOf(state, 'st-1.in'))).toEqual([false]);
    expect(amplifiedOf(portOf(state, 'st-1.out'))).toEqual([true]);
    expect(amplifiedOf(portOf(state, 'st-2.in'))).toEqual([true]);
    expect(amplifiedOf(portOf(state, 'st-2.out'))).toEqual([true]);
  });

  it('un chemin passif n’amplifie pas : source, boîtier passif, entrée ligne, rien n’est « low »', () => {
    const state = evaluate(
      catalogWith(equipment),
      installationOf({
        devices: [device('src', 'soft-source'), device('w', 'wire'), device('st', 'stage')],
        cables: [link('c1', XLR, 'src.out', 'w.in'), link('c2', XLR, 'w.out', 'st.in')],
      }),
    );
    for (const name of ['src.out', 'w.in', 'w.out', 'st.in']) {
      expect(portOf(state, name).status, name).toBe('ok');
      expect(amplifiedOf(portOf(state, name)), name).toEqual([false]);
    }
    expect(portOf(state, 'st.out').status).toBe('low');
  });

  it('un signal amplifié le reste après un chemin passif', () => {
    const state = evaluate(
      catalogWith(equipment),
      installationOf({
        devices: [device('src', 'soft-source'), device('st', 'stage'), device('w', 'wire')],
        cables: [link('c1', XLR, 'src.out', 'st.in'), link('c2', XLR, 'st.out', 'w.in')],
      }),
    );
    expect(amplifiedOf(portOf(state, 'w.out'))).toEqual([true]);
    expect(portOf(state, 'w.out').status).toBe('low');
  });

  // Conversion : -10,0864 dBu, soit -28,0864 dBFS, sous -18 dBFS. Le convertisseur est un chemin
  // actif : sa sortie numérique est « low », son entrée ne l'est pas.
  it('convertisseur : l’entrée ligne alimentée par la source est « ok », la sortie numérique est « low »', () => {
    const state = evaluate(
      catalogWith(equipment),
      installationOf({
        devices: [device('src', 'soft-source'), device('ad', 'adc')],
        cables: [link('c1', XLR, 'src.out', 'ad.in')],
      }),
    );
    expect(portOf(state, 'ad.in').status).toBe('ok');
    expect(portOf(state, 'ad.out').status).toBe('low');
    expectLevel(portOf(state, 'ad.out').peak, -10 + 20 * Math.log10(10000 / 10100) - 18, 'ad.out');
    expect(amplifiedOf(portOf(state, 'ad.out'))).toEqual([true]);
  });

  // Micro de 2 mV/Pa devant 94 dB SPL à 1 m : -51,77 dBu à vide. Préampli au gain nul : sa sortie
  // ligne est très en dessous de 0 dBu, après un chemin actif.
  it('micro puis préampli sans gain : la sortie ligne du préampli est « low », la sortie du micro non', () => {
    const state = evaluate(
      catalogWith(equipment),
      installationOf({
        devices: [device('m', 'mic'), device('p', 'pre')],
        cables: [link('c1', XLR, 'm.out', 'p.in')],
        acousticSources: [acousticSource('v', 'voice')],
        placements: [placement('v', 'm', 1)],
      }),
    );
    expect(portOf(state, 'm.out').status).toBe('ok');
    expect(amplifiedOf(portOf(state, 'm.out'))).toEqual([false]);
    expect(portOf(state, 'p.out').status).toBe('low');
    expect(amplifiedOf(portOf(state, 'p.out'))).toEqual([true]);
  });

  it('un niveau correct reste « ok », amplifié ou non', () => {
    const state = evaluate(
      catalogWith(equipment),
      installationOf({
        devices: [device('src', 'tone-source'), device('st', 'stage')],
        cables: [link('c1', XLR, 'src.out', 'st.in')],
      }),
    );
    expect(portOf(state, 'src.out').status).toBe('ok');
    expect(portOf(state, 'st.in').status).toBe('ok');
    expect(portOf(state, 'st.out').status).toBe('ok');
    expect(amplifiedOf(portOf(state, 'st.out'))).toEqual([true]);
  });

  it('le seuil reste lu dans les réglages : à -40 dBFS, la sortie de l’étage n’est plus « low »', () => {
    const state = evaluate(
      catalogWith(equipment, { lowPeakBelowDbfs: -40 }),
      installationOf({
        devices: [device('src', 'soft-source'), device('st', 'stage')],
        cables: [link('c1', XLR, 'src.out', 'st.in')],
      }),
    );
    // -10,0864 dBu, soit -28,0864 dBFS : au-dessus de -40 dBFS.
    expect(portOf(state, 'st.out').status).toBe('ok');
  });
});

// ---------------------------------------------------------------------------------------------
// Source chargée et défaut d'impédance
// ---------------------------------------------------------------------------------------------

// Source ligne de 200 Ω (+4 dBu à vide) sur une entrée ligne d'impédance donnée.
function loadedBy(loadOhm: number, overrides: Partial<EngineSettings> = {}): InstallationState {
  return evaluate(
    catalogWith(
      [
        electricSource({ id: 'source-200', profile: 'tone', impedanceOhm: 200 }),
        activeStage({ id: 'input', impedanceOhm: loadOhm }),
      ],
      overrides,
    ),
    installationOf({
      devices: [device('src', 'source-200'), device('dut', 'input')],
      cables: [link('c1', XLR, 'src.out', 'dut.in')],
    }),
  );
}

function expectLoadedSource(state: InstallationState): void {
  for (const name of ['src.out', 'dut.in']) {
    expect(portOf(state, name).warnings, name).toContain('loaded-source');
    expect(portOf(state, name).faults, name).not.toContain('impedance');
  }
  expect(codesOf(state)).not.toContain('impedance');
  expect(portOf(state, 'dut.out').warnings).not.toContain('loaded-source');
}

function expectImpedanceFault(state: InstallationState): void {
  for (const name of ['src.out', 'dut.in']) {
    expect(portOf(state, name).faults, name).toContain('impedance');
    expect(portOf(state, name).warnings, name).not.toContain('loaded-source');
  }
  expect(codesOf(state)).toContain('impedance');
}

function expectNeither(state: InstallationState): void {
  for (const name of ['src.out', 'dut.in']) {
    expect(portOf(state, name).faults, name).not.toContain('impedance');
    expect(portOf(state, name).warnings, name).not.toContain('loaded-source');
  }
  expect(codesOf(state)).not.toContain('impedance');
}

describe('avertissement « loaded-source » et défaut « impedance »', () => {
  // Rapports charge / source, source de 200 Ω, seuils par défaut de 5 et de 1.
  it('rapport de 4 (800 Ω) : avertissement sur la sortie et sur l’entrée, pas de défaut', () => {
    const state = loadedBy(800);
    expectLoadedSource(state);
    // Le niveau, lui, suit le pont diviseur : 4 + 20 log(800 / 1000) = 2,062 dBu.
    expectLevel(portOf(state, 'dut.in').peak, 4 + 20 * Math.log10(800 / 1000), 'dut.in');
    expect(portOf(state, 'src.out').warnings).toEqual(['loaded-source']);
    expect(portOf(state, 'dut.in').warnings).toEqual(['loaded-source']);
  });

  // Partie 8, point 12 : au rapport 5 exactement, rien.
  it('rapport de 5 exactement (1 kΩ) : ni avertissement ni défaut', () => {
    const state = loadedBy(1000);
    expectNeither(state);
    expect(portOf(state, 'src.out').warnings).toEqual([]);
    expect(portOf(state, 'dut.in').warnings).toEqual([]);
  });

  it('rapport de 4,995 (999 Ω) : avertissement', () => {
    expectLoadedSource(loadedBy(999));
  });

  it('rapport de 50 (10 kΩ) : ni avertissement ni défaut', () => {
    expectNeither(loadedBy(10000));
  });

  // Partie 8, point 12 : au rapport 1 exactement, avertissement, pas défaut.
  it('rapport de 1 exactement (200 Ω) : encore l’avertissement, pas le défaut', () => {
    const state = loadedBy(200);
    expectLoadedSource(state);
    expect(state.faults).toEqual([]);
    // 4 + 20 log(200 / 400) = -2,021 dBu.
    expectLevel(portOf(state, 'dut.in').peak, 4 + 20 * Math.log10(200 / 400), 'dut.in');
  });

  it('les seuils déplacés gardent leurs bornes : rapport égal au seuil du défaut, avertissement ; égal au seuil de l’avertissement, rien', () => {
    // 300 Ω sur 200 Ω : rapport de 1,5. Seuil du défaut à 1,5 : pas de défaut, avertissement.
    expectLoadedSource(loadedBy(300, { impedanceFaultRatio: 1.5 }));
    // Seuil de l'avertissement à 1,5 : rien.
    expectNeither(loadedBy(300, { minLoadToSourceRatio: 1.5 }));
  });

  it('rapport de 0,995 (199 Ω) : défaut « impedance », et plus d’avertissement', () => {
    expectImpedanceFault(loadedBy(199));
  });

  it('rapport de 0,5 (100 Ω) : défaut « impedance », et plus d’avertissement', () => {
    const state = loadedBy(100);
    expectImpedanceFault(state);
    // 4 + 20 log(100 / 300) = -5,542 dBu : le niveau est calculé comme avant.
    expectLevel(portOf(state, 'dut.in').peak, 4 + 20 * Math.log10(100 / 300), 'dut.in');
  });

  it('impedanceFaultRatio à 0 : le défaut n’est jamais levé, l’avertissement reste', () => {
    expectLoadedSource(loadedBy(100, { impedanceFaultRatio: 0 }));
    expectLoadedSource(loadedBy(1, { impedanceFaultRatio: 0 }));
  });

  it('impedanceFaultRatio à 2 : un rapport de 1,5 (300 Ω) devient un défaut', () => {
    expectLoadedSource(loadedBy(300));
    expectImpedanceFault(loadedBy(300, { impedanceFaultRatio: 2 }));
  });

  it('minLoadToSourceRatio est le seuil de l’avertissement : à 10, un rapport de 8 (1,6 kΩ) avertit', () => {
    expectNeither(loadedBy(1600));
    expectLoadedSource(loadedBy(1600, { minLoadToSourceRatio: 10 }));
  });

  it('minLoadToSourceRatio à 2 : un rapport de 4 (800 Ω) n’avertit plus', () => {
    expectNeither(loadedBy(800, { minLoadToSourceRatio: 2 }));
  });

  // Deux entrées de 1 kΩ en parallèle : 500 Ω, soit 2,5 fois les 200 Ω de la source.
  it('deux entrées en parallèle : l’avertissement est porté par la sortie et par les deux entrées', () => {
    const state = evaluate(
      catalogWith([
        electricSource({ id: 'source-200', profile: 'tone', impedanceOhm: 200 }),
        activeStage({ id: 'input', impedanceOhm: 1000 }),
        passiveHub('y', ['in'], ['a', 'b']),
      ]),
      installationOf({
        devices: [
          device('src', 'source-200'),
          device('y-1', 'y'),
          device('in-a', 'input'),
          device('in-b', 'input'),
        ],
        cables: [
          link('c1', XLR, 'src.out', 'y-1.in'),
          link('c2', XLR, 'y-1.a', 'in-a.in'),
          link('c3', XLR, 'y-1.b', 'in-b.in'),
        ],
      }),
    );
    for (const name of ['src.out', 'in-a.in', 'in-b.in']) {
      expect(portOf(state, name).warnings, name).toContain('loaded-source');
      expect(portOf(state, name).faults, name).not.toContain('impedance');
    }
    // 4 + 20 log(500 / 700) = 1,077 dBu.
    expectLevel(portOf(state, 'in-a.in').peak, 4 + 20 * Math.log10(500 / 700), 'in-a.in');
  });

  // Effort fort : +14 dBu à vide ; sur 800 Ω : 14 + 20 log(800 / 1000) = 12,06 dBu, au-dessus de la
  // fenêtre cible (+9 dBu). Les deux avertissements se cumulent.
  it('« loaded-source » se cumule avec « reduced-headroom »', () => {
    const state = evaluate(
      catalogWith([
        electricSource({ id: 'source-200', profile: 'tone', impedanceOhm: 200 }),
        activeStage({ id: 'input', impedanceOhm: 800 }),
      ]),
      installationOf({
        devices: [device('src', 'source-200', { effort: 'high' }), device('dut', 'input')],
        cables: [link('c1', XLR, 'src.out', 'dut.in')],
      }),
    );
    // Partie 8, point 12 : les avertissements d'un port suivent l'ordre de WARNING_CODES.
    expect(WARNING_CODES).toEqual(['reduced-headroom', 'loaded-source']);
    expect(portOf(state, 'dut.in').warnings).toEqual(['reduced-headroom', 'loaded-source']);
    expect(portOf(state, 'src.out').warnings).toEqual(['reduced-headroom', 'loaded-source']);
  });

  // Partie 8, point 12 : même portée que le défaut « impedance » du lot L1, un réseau à une seule
  // source. Deux sources de 200 Ω sur une entrée de 800 Ω : chacune voit 800 Ω en parallèle avec les
  // 200 Ω de l'autre, soit 160 Ω (rapport de 0,8), mais le critère ne vaut pas pour ce réseau.
  it('réseau à deux sources : ni « loaded-source » ni « impedance », le défaut est « outputs-in-parallel »', () => {
    const state = evaluate(
      catalogWith([
        electricSource({ id: 'source-200', profile: 'tone', impedanceOhm: 200 }),
        activeStage({ id: 'input', impedanceOhm: 800 }),
        passiveHub('y', ['a', 'b'], ['out']),
      ]),
      installationOf({
        devices: [
          device('src-a', 'source-200'),
          device('src-b', 'source-200'),
          device('y-1', 'y'),
          device('dut', 'input'),
        ],
        cables: [
          link('c1', XLR, 'src-a.out', 'y-1.a'),
          link('c2', XLR, 'src-b.out', 'y-1.b'),
          link('c3', XLR, 'y-1.out', 'dut.in'),
        ],
      }),
    );
    expect(codesOf(state)).toEqual(['outputs-in-parallel']);
    for (const name of ['src-a.out', 'src-b.out', 'dut.in']) {
      expect(portOf(state, name).warnings, name).not.toContain('loaded-source');
      expect(portOf(state, name).faults, name).not.toContain('impedance');
    }
  });

  // La charge est la charge totale vue par la sortie, à travers les chemins passifs. Transformateur
  // 2:1 (impédances multipliées par 4 vues du primaire), entrée de 200 Ω au secondaire :
  //   charge ramenée : 200 × 2² = 800 Ω, soit 4 fois les 200 Ω de la source : avertissement ;
  //   entrée de 250 Ω : 1000 Ω, rapport de 5 exactement : rien ;
  //   entrée de 40 Ω : 160 Ω, rapport de 0,8 : défaut.
  it('à travers un transformateur, le rapport se lit sur la charge ramenée à la sortie de la source', () => {
    const through = (loadOhm: number): InstallationState =>
      evaluate(
        catalogWith([
          electricSource({ id: 'source-200', profile: 'tone', impedanceOhm: 200 }),
          passiveBox({
            id: 'transformer',
            inSignal: 'line',
            transparent: true,
            stages: [{ kind: 'transformer', ratio: 2 }],
          }),
          activeStage({ id: 'input', impedanceOhm: loadOhm }),
        ]),
        installationOf({
          devices: [
            device('src', 'source-200'),
            device('t', 'transformer'),
            device('dut', 'input'),
          ],
          cables: [link('c1', XLR, 'src.out', 't.in'), link('c2', XLR, 't.out', 'dut.in')],
        }),
      );
    const warned = through(200);
    expect(portOf(warned, 'src.out').loadOhm).toBeCloseTo(800, 6);
    expectLoadedSource(warned);
    expectNeither(through(250));
    expectImpedanceFault(through(40));
  });
});

// ---------------------------------------------------------------------------------------------
// 48 V absent
// ---------------------------------------------------------------------------------------------

describe('défaut « phantom-missing » : seulement pour un micro relié', () => {
  const equipment = [
    microphone({ id: 'cond', sensitivityMvPa: 10, phantom: 'required' }),
    preamp({ id: 'pre' }),
    splitter('split'),
  ];

  function rig(cables: ReturnType<typeof link>[], phantom: boolean): InstallationState {
    return evaluate(
      catalogWith(equipment),
      installationOf({
        devices: [device('m', 'cond'), device('p', 'pre', { phantom }), device('s', 'split')],
        cables,
        acousticSources: [acousticSource('v', 'voice')],
        placements: [placement('v', 'm', 0.3)],
      }),
    );
  }

  it('un micro statique que rien ne relie ne signale rien, et ne produit aucun signal', () => {
    const state = rig([], false);
    expect(portOf(state, 'm.out').faults).toEqual([]);
    expect(codesOf(state)).not.toContain('phantom-missing');
    expect(portOf(state, 'm.out').status).toBe('absent');
    expect(portOf(state, 'm.out').signals).toEqual([]);
  });

  it('relié à une entrée sans 48 V : défaut « phantom-missing », toujours aucun signal', () => {
    const state = rig([link('c1', XLR, 'm.out', 'p.in')], false);
    expect(portOf(state, 'm.out').faults).toContain('phantom-missing');
    expect(codesOf(state)).toContain('phantom-missing');
    expect(portOf(state, 'm.out').status).toBe('absent');
  });

  it('relié à une entrée qui fournit le 48 V : pas de défaut, le signal passe', () => {
    const state = rig([link('c1', XLR, 'm.out', 'p.in')], true);
    expect(codesOf(state)).not.toContain('phantom-missing');
    expect(portOf(state, 'm.out').status).not.toBe('absent');
  });

  // Partie 8, point 11 : « une entrée d'un autre appareil » est tout port de sens « in » ou
  // « bidir » d'un autre appareil, relié par des câbles à la sortie. L'entrée d'un splitter passif
  // compte, même si rien n'est branché derrière.
  it('relié à l’entrée d’un splitter passif, sans 48 V : le défaut est levé', () => {
    const state = rig([link('c1', XLR, 'm.out', 's.in')], false);
    expect(portOf(state, 'm.out').faults).toContain('phantom-missing');
    expect(codesOf(state)).toEqual(['phantom-missing']);
  });

  it('relié à un port « bidir » d’un autre appareil, sans 48 V : le défaut est levé', () => {
    const state = evaluate(
      catalogWith([...equipment, bidirBox('patch')]),
      installationOf({
        devices: [device('m', 'cond'), device('b', 'patch')],
        cables: [link('c1', XLR, 'm.out', 'b.io')],
        acousticSources: [acousticSource('v', 'voice')],
        placements: [placement('v', 'm', 0.3)],
      }),
    );
    expect(portOf(state, 'm.out').faults).toContain('phantom-missing');
    expect(portOf(state, 'm.out').status).toBe('absent');
  });

  // Seul un port de sens « in » ou « bidir » compte : la sortie d'un autre appareil n'est pas une
  // entrée. Le calcul ne refait pas le contrôle mécanique des branchements (lot L1) : le câble est
  // posé tel quel entre la sortie du micro et la sortie du préampli.
  it('relié seulement à la sortie d’un autre appareil : le micro ne signale rien', () => {
    const state = rig([link('c1', XLR, 'm.out', 'p.out')], false);
    expect(portOf(state, 'm.out').faults).not.toContain('phantom-missing');
    expect(codesOf(state)).not.toContain('phantom-missing');
    expect(portOf(state, 'm.out').status).toBe('absent');
  });

  // Partie 2.7 et partie 8, point 11 : l'entrée doit être celle d'un AUTRE appareil. Micro statique
  // de test qui porte aussi un port « aux », de sens « in » ou « bidir », sans chemin interne : un
  // câble de sa sortie à ce port ne le relie à rien d'autre que lui-même.
  describe('relié seulement à un port de son propre appareil', () => {
    function condWithAux(direction: 'in' | 'bidir'): EquipmentDef {
      const base = microphone({ id: 'cond-aux', sensitivityMvPa: 10, phantom: 'required' });
      return {
        ...base,
        ports: [
          ...base.ports,
          {
            id: 'aux',
            label: 'Accès auxiliaire',
            connector: 'xlr3',
            gender: 'female',
            direction,
            signal: 'mic',
            balanced: true,
            impedanceOhm: 2000,
          },
        ],
      };
    }

    function auxRig(
      direction: 'in' | 'bidir',
      cables: ReturnType<typeof link>[],
    ): InstallationState {
      return evaluate(
        catalogWith([condWithAux(direction), preamp({ id: 'pre' })]),
        installationOf({
          devices: [device('m', 'cond-aux'), device('p', 'pre')],
          cables,
          acousticSources: [acousticSource('v', 'voice')],
          placements: [placement('v', 'm', 0.3)],
        }),
      );
    }

    it.each(['in', 'bidir'] as const)(
      'sa sortie sur son propre port de sens « %s » : le micro ne signale rien',
      (direction) => {
        const state = auxRig(direction, [link('c1', XLR, 'm.out', 'm.aux')]);
        expect(portOf(state, 'm.out').faults).not.toContain('phantom-missing');
        expect(portOf(state, 'm.aux').faults).not.toContain('phantom-missing');
        expect(codesOf(state)).not.toContain('phantom-missing');
        // Il ne produit toujours aucun signal : le 48 V manque.
        expect(portOf(state, 'm.out').phantom).toBe(false);
        expect(portOf(state, 'm.out').status).toBe('absent');
        expect(portOf(state, 'm.out').signals).toEqual([]);
      },
    );

    // Témoin : le même micro, relié à l'entrée d'un autre appareil sans 48 V, lève bien le défaut.
    it.each(['in', 'bidir'] as const)(
      'témoin (port « aux » de sens « %s ») : sa sortie sur l’entrée d’un préampli sans 48 V lève le défaut',
      (direction) => {
        const state = auxRig(direction, [link('c1', XLR, 'm.out', 'p.in')]);
        expect(portOf(state, 'm.out').faults).toContain('phantom-missing');
        expect(codesOf(state)).toContain('phantom-missing');
      },
    );
  });

  // Micro, splitter passif, puis le préampli sur la sortie directe : l'entrée du préampli est reliée
  // à la sortie du micro par deux câbles et un chemin passif.
  it('à travers le splitter, relié à une entrée sans 48 V : le défaut est levé', () => {
    const state = rig(
      [link('c1', XLR, 'm.out', 's.in'), link('c2', XLR, 's.direct', 'p.in')],
      false,
    );
    expect(portOf(state, 'm.out').faults).toContain('phantom-missing');
    expect(portOf(state, 'p.in').status).toBe('absent');
  });

  it('à travers le splitter, le 48 V du préampli atteint le micro : pas de défaut', () => {
    const state = rig(
      [link('c1', XLR, 'm.out', 's.in'), link('c2', XLR, 's.direct', 'p.in')],
      true,
    );
    expect(codesOf(state)).not.toContain('phantom-missing');
  });
});

// ---------------------------------------------------------------------------------------------
// Liaison d'enceinte et port « speaker »
// ---------------------------------------------------------------------------------------------

describe('liaison d’enceinte et port de nature « speaker »', () => {
  const equipment = [
    electricSource({ id: 'tone-source', profile: 'tone', impedanceOhm: 100 }),
    electricSource({ id: 'soft-source', profile: 'soft', impedanceOhm: 100 }),
    activeStage({ id: 'stage' }),
    testAmp('amp'),
    testSpeaker('spk'),
  ];

  // Source (100 Ω) vers l'ampli de test (10 kΩ, gain de 26 dB, sortie de 0,1 Ω, maximum +30 dBu),
  // puis 20 m de câble d'enceinte, asymétrique, vers une enceinte de 8 Ω.
  function rig(
    source: string,
    effort: 'low' | 'medium' | 'high',
    attenuation = 0,
  ): InstallationState {
    return evaluate(
      catalogWith(equipment),
      installationOf({
        devices: [
          device('src', source, { effort }),
          device('a', 'amp', { attenuation }),
          device('sp', 'spk'),
        ],
        cables: [
          link('c1', XLR, 'src.out', 'a.in'),
          link('c2', SPEAKER_CABLE, 'a.out', 'sp.in', 20),
        ],
      }),
    );
  }

  // Niveau à l'entrée de l'ampli : niveau à vide + 20 log(10000 / 10100) = niveau - 0,0864 dB.
  const inputLoss = 20 * Math.log10(10000 / 10100);
  // De la sortie de l'ampli à l'enceinte : 20 log(8 / 8,1) = -0,1079 dB.
  const speakerLoss = 20 * Math.log10(8 / 8.1);

  it('20 m de câble d’enceinte asymétrique : pas de défaut « unbalanced-long »', () => {
    const state = rig('tone-source', 'medium');
    expect(codesOf(state)).not.toContain('unbalanced-long');
    expect(portOf(state, 'a.out').faults).toEqual([]);
    expect(portOf(state, 'sp.in').faults).toEqual([]);
  });

  // Partie 8, point 13 (rédaction du 18/12/2026) : règle du lot L1 inchangée (contrat L1, partie 7,
  // point 7). Le défaut ne concerne que les réseaux de nature « mic », « line » ou « instrument » :
  // un câble dont un bout est de nature « speaker » n'est pas jugé. Ce test attendait le défaut,
  // d'après la première rédaction du point, retirée parce qu'elle contredisait le lot L1.
  // Erreur plausible : la sortie ligne d'une source branchée droit sur une enceinte passive.
  it.each([6, 10, 100])(
    'câble entre une sortie ligne et un port d’enceinte, %d m : pas de défaut « unbalanced-long »',
    (lengthM) => {
      for (const cable of [XLR, XLR_UNBALANCED]) {
        const state = evaluate(
          catalogWith(equipment),
          installationOf({
            devices: [device('src', 'tone-source'), device('sp', 'spk')],
            cables: [link('c1', cable, 'src.out', 'sp.in', lengthM)],
          }),
        );
        expect(codesOf(state), cable.id).not.toContain('unbalanced-long');
        expect(portOf(state, 'src.out').faults).not.toContain('unbalanced-long');
        expect(portOf(state, 'sp.in').faults).not.toContain('unbalanced-long');
      }
    },
  );

  it('une liaison d’enceinte de 20 m à côté d’une liaison ligne asymétrique de 10 m : seule la liaison ligne porte le défaut', () => {
    const state = evaluate(
      catalogWith(equipment),
      installationOf({
        devices: [device('src', 'tone-source'), device('a', 'amp'), device('sp', 'spk')],
        cables: [
          link('c1', XLR_UNBALANCED, 'src.out', 'a.in', 10),
          link('c2', SPEAKER_CABLE, 'a.out', 'sp.in', 20),
        ],
      }),
    );
    const reports = state.faults.filter((fault) => fault.code === 'unbalanced-long');
    expect(reports).toHaveLength(1);
    expect(reports[0]?.ports).toEqual([
      { device: 'src', port: 'out' },
      { device: 'a', port: 'in' },
    ]);
    expect(portOf(state, 'a.out').faults).not.toContain('unbalanced-long');
    expect(portOf(state, 'sp.in').faults).not.toContain('unbalanced-long');
  });

  it('la longueur d’une liaison d’enceinte n’est jamais jugée : 6,5 m comme 100 m, pas de défaut', () => {
    for (const lengthM of [6.5, 100]) {
      const state = evaluate(
        catalogWith(equipment),
        installationOf({
          devices: [device('src', 'tone-source'), device('a', 'amp'), device('sp', 'spk')],
          cables: [
            link('c1', XLR, 'src.out', 'a.in'),
            link('c2', SPEAKER_CABLE, 'a.out', 'sp.in', lengthM),
          ],
        }),
      );
      expect(codesOf(state), `${lengthM} m`).not.toContain('unbalanced-long');
    }
  });

  it('témoin : 10 m de câble asymétrique sur une liaison ligne lèvent toujours le défaut', () => {
    const state = evaluate(
      catalogWith(equipment),
      installationOf({
        devices: [device('src', 'tone-source'), device('st', 'stage')],
        cables: [link('c1', XLR_UNBALANCED, 'src.out', 'st.in', 10)],
      }),
    );
    expect(codesOf(state)).toContain('unbalanced-long');
  });

  // +4 dBu : 4 - 0,0864 + 26 = 29,9136 dBu en sortie, sous les +30 dBu ; 29,8057 dBu sur l'enceinte.
  it('sous le niveau maximal : « ok » sur la sortie et sur l’enceinte, sans « marge réduite »', () => {
    const state = rig('tone-source', 'medium');
    expectLevel(portOf(state, 'sp.in').peak, 4 + inputLoss + 26 + speakerLoss, 'sp.in');
    expect(portOf(state, 'a.out').status).toBe('ok');
    expect(portOf(state, 'sp.in').status).toBe('ok');
    // La crête dépasse de loin +9 dBu : la fenêtre cible ne vaut que pour les ports ligne.
    expect(portOf(state, 'a.out').warnings).toEqual([]);
    expect(portOf(state, 'sp.in').warnings).toEqual([]);
  });

  // +14 dBu, atténuateur à -10 dB : 14 - 0,0864 - 10 + 26 = 29,9136 dBu, sous +30 dBu.
  // Atténuateur à -9 dB : 30,9136 dBu, au-dessus.
  it('« clipping » quand la crête atteint le niveau maximal de la sortie', () => {
    expect(portOf(rig('tone-source', 'high', -10), 'a.out').status).toBe('ok');
    expect(portOf(rig('tone-source', 'high', -9), 'a.out').status).toBe('clipping');
    expect(portOf(rig('tone-source', 'high'), 'a.out').status).toBe('clipping');
  });

  // -10 dBu, atténuateur à -40 dB : -10 - 0,0864 - 40 + 26 = -24,09 dBu, après un chemin actif.
  it('un port d’enceinte n’est jamais « low », même très en dessous de 0 dBu', () => {
    const state = rig('soft-source', 'medium', -40);
    expectLevel(portOf(state, 'a.out').peak, -10 + inputLoss - 40 + 26 + speakerLoss, 'a.out');
    expect(portOf(state, 'a.out').status).toBe('ok');
    expect(portOf(state, 'sp.in').status).toBe('ok');
    expect(portOf(state, 'sp.in').signals.map((signal) => signal.amplified)).toEqual([true]);
  });

  it('8 Ω sur 0,1 Ω : rapport de 80, ni « loaded-source » ni « impedance »', () => {
    const state = rig('tone-source', 'medium');
    expect(portOf(state, 'a.out').warnings).not.toContain('loaded-source');
    expect(codesOf(state)).not.toContain('impedance');
  });
});
