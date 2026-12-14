// Tests d'acceptation du lot L1 : propagation des niveaux par evaluate (contrat du lot L1,
// parties 1.2, 1.3, 2.2 et 2.4 ; PRD, section 6).
//
// Chaque valeur attendue est posée à la main dans le commentaire du test, avec ses unités. Les
// appareils viennent de tests/support/l1-fixtures.ts : ce sont des données de test.
//
// Repères de calcul utilisés plusieurs fois :
//   source de 1 kΩ sur une entrée de 10 kΩ : 20 log(10000 / 11000) = 20 × log10(0,909091)
//                                            = 20 × -0,041393 = -0,8279 dB
//   micro de 200 Ω sur une entrée de 2 kΩ  : 20 log(2000 / 2200) = -0,8279 dB (même rapport)
//   micro de 2 mV/Pa à 94 dB SPL (1 Pa)    : 20 log(0,002 / 0,775) = -51,7654 dBu (exemple du PRD)
import { describe, expect, it } from 'vitest';
import { evaluate } from '@labo-sono/engine';
import type { Catalog, Installation } from '@labo-sono/engine';
import {
  BNC,
  JACK_TS,
  RJ45,
  XLR,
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
  networkBox,
  passiveDi,
  passiveHub,
  placement,
  portOf,
  preamp,
  ref,
  signalOf,
  splitter,
} from './support/l1-fixtures';

// Source ligne de +4 dBu à vide (effort moyen), sans facteur de crête, 1 kΩ.
const TONE = electricProfile('tone', 4);
const LINE_CATALOG: Catalog = catalogOf(
  [
    electricSource({ id: 'line-source', profile: 'tone' }),
    activeStage({ id: 'line-stage' }),
    adConverter('adc'),
    daConverter('dac'),
    networkBox('network-box'),
    preamp({ id: 'preamp' }),
  ],
  [TONE],
);

// Voix de 94 dB SPL à 1 m (effort moyen), sans facteur de crête ; micro de 2 mV/Pa et 200 Ω.
const VOICE = acousticProfile('voice', 94);
const MIC_CATALOG: Catalog = catalogOf(
  [
    microphone({ id: 'mic' }),
    preamp({ id: 'preamp' }),
    preamp({ id: 'preamp-1k5', inImpedanceOhm: 1500 }),
    splitter('splitter'),
    passiveHub('y-split', ['in'], ['out-1', 'out-2']),
  ],
  [VOICE, acousticProfile('voice-crest', 94, 14)],
);

function micChain(
  params: Record<string, boolean | number | string> = {},
  distanceM = 1,
  profile = 'voice',
): Installation {
  return installationOf({
    devices: [device('mic-1', 'mic'), device('pre-1', 'preamp', params)],
    cables: [link('c1', XLR, 'mic-1.out', 'pre-1.in')],
    acousticSources: [acousticSource('voice-1', profile)],
    placements: [placement('voice-1', 'mic-1', distanceM)],
  });
}

describe('source électrique à vide', () => {
  // Rien n'est branché : le port porte son niveau à vide (contrat, partie 1.2).
  //   niveau moyen du profil à l'effort moyen : +4 dBu ; facteur de crête : 0 dB ; crête : +4 dBu.
  it('un port sans rien de branché porte son niveau à vide', () => {
    const state = evaluate(
      LINE_CATALOG,
      installationOf({ devices: [device('src', 'line-source')] }),
    );
    const out = portOf(state, 'src.out');
    expect(out.unit).toBe('dBu');
    expectLevel(out.peak, 4, 'crête à vide');
    expectLevel(out.mean, 4, 'niveau moyen à vide');
    expect(out.loadOhm).toBeNull();
  });

  // Profil : moyen à +4 dBu, faible à -6 dBu, fort à +14 dBu (10 dB d'écart, données de test).
  it.each([
    { effort: 'low', level: -6 },
    { effort: 'medium', level: 4 },
    { effort: 'high', level: 14 },
  ])(
    "le paramètre d'effort choisit la plage du profil : $effort donne $level dBu",
    ({ effort, level }) => {
      const state = evaluate(
        LINE_CATALOG,
        installationOf({ devices: [device('src', 'line-source', { effort })] }),
      );
      expectLevel(portOf(state, 'src.out').mean, level, `niveau moyen, effort ${effort}`);
    },
  );

  it('un paramètre absent prend sa valeur par défaut (effort moyen)', () => {
    const state = evaluate(
      LINE_CATALOG,
      installationOf({ devices: [device('src', 'line-source')] }),
    );
    expectLevel(portOf(state, 'src.out').mean, 4, 'niveau moyen par défaut');
  });

  // Profil : -10 dBu de niveau moyen, facteur de crête de 14 dB.
  //   crête : -10 + 14 = +4 dBu ; moyen : -10 dBu.
  it('la crête est le niveau moyen augmenté du facteur de crête', () => {
    const catalog = catalogOf(
      [electricSource({ id: 'source', profile: 'music' })],
      [electricProfile('music', -10, 14)],
    );
    const state = evaluate(catalog, installationOf({ devices: [device('src', 'source')] }));
    const out = portOf(state, 'src.out');
    expectLevel(out.mean, -10, 'niveau moyen');
    expectLevel(out.peak, 4, 'crête');
    const signal = signalOf(out, 'src');
    expectLevel(signal.mean, -10, 'niveau moyen du signal');
    expectLevel(signal.peak, 4, 'crête du signal');
  });

  // Profil en dBV : -10 dBV à vide. Le port analogique est en dBu.
  //   U = 1 V × 10^(-10 / 20) = 0,316228 V
  //   20 log(0,316228 / 0,775) = 20 × log10(0,408036) = 20 × -0,389302 = -7,7860 dBu
  it('un profil en dBV est converti en dBu : -10 dBV donne -7,79 dBu', () => {
    const catalog = catalogOf(
      [electricSource({ id: 'player', profile: 'consumer' })],
      [electricProfile('consumer', -10, 0, 'dBV')],
    );
    const state = evaluate(catalog, installationOf({ devices: [device('src', 'player')] }));
    const out = portOf(state, 'src.out');
    expect(out.unit).toBe('dBu');
    expectLevel(out.peak, -7.786, 'niveau à vide');
  });
});

describe('pont diviseur sur un réseau à une source', () => {
  // Source +4 dBu à vide, 1 kΩ ; entrée de 10 kΩ.
  //   perte : 20 log(10000 / (1000 + 10000)) = -0,8279 dB
  //   niveau sur le réseau : 4 - 0,8279 = +3,1721 dBu
  const installation = installationOf({
    devices: [device('src', 'line-source'), device('stage', 'line-stage')],
    cables: [link('c1', XLR, 'src.out', 'stage.in')],
  });

  it("le niveau du réseau est le niveau à vide diminué de la perte, à la sortie comme à l'entrée", () => {
    const state = evaluate(LINE_CATALOG, installation);
    expectLevel(portOf(state, 'src.out').peak, 3.1721, 'sortie de la source, chargée');
    expectLevel(portOf(state, 'stage.in').peak, 3.1721, "entrée de l'étage");
    expectLevel(portOf(state, 'stage.in').mean, 3.1721, "niveau moyen à l'entrée");
  });

  it('loadOhm donne la charge vue par la sortie : 10 kΩ', () => {
    const state = evaluate(LINE_CATALOG, installation);
    expect(portOf(state, 'src.out').loadOhm).toBeCloseTo(10000, 3);
  });

  // Chemin actif à gain unité : la sortie est une source dont le niveau à vide est celui de
  // l'entrée, soit +3,1721 dBu. Rien n'est branché derrière : loadOhm est nul.
  it("un chemin actif repart du niveau de l'entrée : la sortie le porte à vide", () => {
    const state = evaluate(LINE_CATALOG, installation);
    const out = portOf(state, 'stage.out');
    expectLevel(out.peak, 3.1721, "sortie de l'étage, à vide");
    expect(out.loadOhm).toBeNull();
  });

  // Deux étages en série : source 1 kΩ sur 10 kΩ (-0,8279 dB), puis sortie de 100 Ω sur 10 kΩ.
  //   seconde perte : 20 log(10000 / 10100) = -0,0864 dB
  //   niveau au second étage : 4 - 0,8279 - 0,0864 = +3,0857 dBu
  it('chaque réseau a sa propre perte : deux étages en série', () => {
    const state = evaluate(
      LINE_CATALOG,
      installationOf({
        devices: [
          device('src', 'line-source'),
          device('stage-a', 'line-stage'),
          device('stage-b', 'line-stage'),
        ],
        cables: [
          link('c1', XLR, 'src.out', 'stage-a.in'),
          link('c2', XLR, 'stage-a.out', 'stage-b.in'),
        ],
      }),
    );
    expectLevel(portOf(state, 'stage-a.in').peak, 3.1721, 'premier étage');
    expectLevel(portOf(state, 'stage-b.in').peak, 3.0857, 'second étage');
    expect(portOf(state, 'stage-a.out').loadOhm).toBeCloseTo(10000, 3);
  });

  // Charge lourde : source de 1 kΩ sur une entrée de 1 kΩ (données de test).
  //   perte : 20 log(1000 / 2000) = -6,0206 dB ; niveau : 4 - 6,0206 = -2,0206 dBu
  it('source et charge égales : le niveau perd 6,02 dB', () => {
    const catalog = catalogOf(
      [
        electricSource({ id: 'line-source', profile: 'tone' }),
        activeStage({ id: 'heavy', impedanceOhm: 1000 }),
      ],
      [TONE],
    );
    const state = evaluate(
      catalog,
      installationOf({
        devices: [device('src', 'line-source'), device('stage', 'heavy')],
        cables: [link('c1', XLR, 'src.out', 'stage.in')],
      }),
    );
    expectLevel(portOf(state, 'stage.in').peak, -2.0206, 'entrée de 1 kΩ');
    expect(portOf(state, 'src.out').loadOhm).toBeCloseTo(1000, 3);
  });

  it("la longueur d'un câble ne change pas le niveau (câbles sans perte, PRD section 4)", () => {
    const long = installationOf({
      devices: installation.devices,
      cables: [link('c1', XLR, 'src.out', 'stage.in', 80)],
    });
    expectLevel(portOf(evaluate(LINE_CATALOG, long), 'stage.in').peak, 3.1721, 'câble de 80 m');
  });
});

describe('étages de gain', () => {
  // Gain fixe de +6 dB dans un chemin actif : source +4 dBu, 1 kΩ, sur 10 kΩ.
  //   entrée : 4 - 0,8279 = +3,1721 dBu ; sortie à vide : 3,1721 + 6 = +9,1721 dBu
  it('un gain fixe ajoute ses décibels', () => {
    const catalog = catalogOf(
      [
        electricSource({ id: 'line-source', profile: 'tone' }),
        activeStage({ id: 'booster', stages: [{ kind: 'gain', db: 6 }] }),
      ],
      [TONE],
    );
    const state = evaluate(
      catalog,
      installationOf({
        devices: [device('src', 'line-source'), device('amp', 'booster')],
        cables: [link('c1', XLR, 'src.out', 'amp.in')],
      }),
    );
    expectLevel(portOf(state, 'amp.out').peak, 9.1721, 'sortie après +6 dB');
  });

  // Micro 2 mV/Pa, 200 Ω, 94 dB SPL à la capsule ; entrée de 2 kΩ ; gain de 40 dB (cahier, cas 27).
  //   à vide : -51,7654 dBu ; perte : -0,8279 dB ; entrée : -52,5933 dBu
  //   après le gain : -52,5933 + 40 = -12,5933 dBu
  it('un gain lu dans un paramètre : micro, entrée de 2 kΩ, gain de 40 dB', () => {
    const state = evaluate(MIC_CATALOG, micChain({ gain: 40 }));
    expectLevel(portOf(state, 'pre-1.in').peak, -52.5933, 'entrée micro');
    expectLevel(portOf(state, 'pre-1.out').peak, -12.5933, 'après le gain');
  });

  // Le paramètre « gain » vaut 0 par défaut : la sortie porte le niveau de l'entrée.
  it('sans réglage, le gain prend sa valeur par défaut (0 dB)', () => {
    const state = evaluate(MIC_CATALOG, micChain());
    expectLevel(portOf(state, 'pre-1.out').peak, -52.5933, 'gain par défaut');
  });

  // Atténuateur de 20 dB (données de test), commandé par le paramètre « pad ».
  // Le contrat ne dit pas si « db » s'écrit 20 ou -20 (voir le rapport du testeur) : ce test
  // contrôle seulement que l'atténuateur déplace le niveau de 20 dB quand il est enclenché, et de
  // rien quand il ne l'est pas. Le sens est fixé par les cas 30 et 40 du cahier.
  it("l'atténuateur n'agit que si son paramètre est vrai, et déplace alors le niveau de 20 dB", () => {
    const off = portOf(evaluate(MIC_CATALOG, micChain({ gain: 40, pad: false })), 'pre-1.out');
    const on = portOf(evaluate(MIC_CATALOG, micChain({ gain: 40, pad: true })), 'pre-1.out');
    expectLevel(off.peak, -12.5933, 'atténuateur relâché');
    expectLevel(
      Math.abs((on.peak ?? Number.NaN) - (off.peak ?? Number.NaN)),
      20,
      'écart dû au pad',
    );
  });
});

describe('microphone : niveau acoustique, sensibilité et distance', () => {
  // Exemple du PRD (section 6) : 2 mV/Pa à 94 dB SPL.
  //   p = 10^((94 - 94) / 20) = 1 Pa ; e = 2 mV/Pa × 1 Pa = 0,002 V
  //   20 log(0,002 / 0,775) = -51,7654 dBu
  it('micro de 2 mV/Pa à 94 dB SPL, à vide : -51,77 dBu', () => {
    const state = evaluate(
      MIC_CATALOG,
      installationOf({
        devices: [device('mic-1', 'mic')],
        acousticSources: [acousticSource('voice-1', 'voice')],
        placements: [placement('voice-1', 'mic-1', 1)],
      }),
    );
    const out = portOf(state, 'mic-1.out');
    expect(out.unit).toBe('dBu');
    expectLevel(out.peak, -51.7654, 'niveau à vide');
    expectLevel(out.peak, -51.8, 'valeur annoncée par le PRD');
    expect(out.loadOhm).toBeNull();
  });

  // Effort : le profil de test donne 84, 94 et 104 dB SPL à 1 m.
  //   104 dB SPL : p = 10^(10 / 20) = 3,1623 Pa ; e = 6,3246 mV ; 20 log(0,0063246 / 0,775) = -41,7654 dBu
  //   84 dB SPL  : -51,7654 - 10 = -61,7654 dBu
  it("l'effort de la source acoustique choisit la plage du profil", () => {
    const at = (effort: 'low' | 'high'): number | null =>
      portOf(
        evaluate(
          MIC_CATALOG,
          installationOf({
            devices: [device('mic-1', 'mic')],
            acousticSources: [acousticSource('voice-1', 'voice', effort)],
            placements: [placement('voice-1', 'mic-1', 1)],
          }),
        ),
        'mic-1.out',
      ).peak;
    expectLevel(at('high'), -41.7654, 'effort fort');
    expectLevel(at('low'), -61.7654, 'effort faible');
  });

  // Profil avec facteur de crête de 14 dB : moyen 94 dB SPL, crête 108 dB SPL (cahier, cas 33).
  //   crête : p = 10^(14 / 20) = 5,0119 Pa ; e = 10,0237 mV ; 20 log(0,0100237 / 0,775) = -37,7654 dBu
  //   moyen : -51,7654 dBu
  it('le micro porte un niveau moyen et un niveau de crête', () => {
    const state = evaluate(
      MIC_CATALOG,
      installationOf({
        devices: [device('mic-1', 'mic')],
        acousticSources: [acousticSource('voice-1', 'voice-crest')],
        placements: [placement('voice-1', 'mic-1', 1)],
      }),
    );
    const out = portOf(state, 'mic-1.out');
    expectLevel(out.mean, -51.7654, 'niveau moyen');
    expectLevel(out.peak, -37.7654, 'crête');
  });

  // Sensibilité : 25 mV/Pa à 94 dB SPL (cahier, cas 12).
  //   e = 0,025 V ; 0,025 / 0,775 = 0,032258 ; log10 = -1,491362 ; × 20 = -29,8272 dBu
  it('la sensibilité du port fixe le niveau : 25 mV/Pa donne -29,83 dBu', () => {
    const catalog = catalogOf([microphone({ id: 'condenser', sensitivityMvPa: 25 })], [VOICE]);
    const state = evaluate(
      catalog,
      installationOf({
        devices: [device('mic-1', 'condenser')],
        acousticSources: [acousticSource('voice-1', 'voice')],
        placements: [placement('voice-1', 'mic-1', 1)],
      }),
    );
    expectLevel(portOf(state, 'mic-1.out').peak, -29.8272, 'micro de 25 mV/Pa');
  });

  // Loi en 1/r (réponse G) : niveau à la capsule = niveau à 1 m - 20 log(d / 1 m).
  //   d = 0,10 m : +20 dB ; -51,7654 + 20 = -31,7654 dBu
  //   d = 2 m    : -6,0206 dB ; -51,7654 - 6,0206 = -57,7860 dBu
  //   d = 0,05 m : +26,0206 dB ; -51,7654 + 26,0206 = -25,7448 dBu
  it.each([
    { distanceM: 0.1, level: -31.7654 },
    { distanceM: 2, level: -57.786 },
    { distanceM: 0.05, level: -25.7448 },
  ])('à $distanceM m de la source, le micro sort $level dBu à vide', ({ distanceM, level }) => {
    const state = evaluate(
      MIC_CATALOG,
      installationOf({
        devices: [device('mic-1', 'mic')],
        acousticSources: [acousticSource('voice-1', 'voice')],
        placements: [placement('voice-1', 'mic-1', distanceM)],
      }),
    );
    expectLevel(portOf(state, 'mic-1.out').peak, level, `distance de ${distanceM} m`);
  });

  // Plancher de distance (settings.minDistanceM = 0,05 m) : à 0,01 m, le moteur calcule comme à
  // 0,05 m, soit -25,7448 dBu, et non -51,7654 + 40 = -11,7654 dBu.
  it('en dessous de 0,05 m, le moteur calcule comme à 0,05 m', () => {
    const at = (distanceM: number): number | null =>
      portOf(
        evaluate(
          MIC_CATALOG,
          installationOf({
            devices: [device('mic-1', 'mic')],
            acousticSources: [acousticSource('voice-1', 'voice')],
            placements: [placement('voice-1', 'mic-1', distanceM)],
          }),
        ),
        'mic-1.out',
      ).peak;
    expectLevel(at(0.01), -25.7448, 'à 0,01 m');
    expectLevel(at(0), -25.7448, 'à 0 m');
    expect(at(0.01)).toBe(at(0.05));
  });

  it("un micro que rien n'excite ne produit aucun signal", () => {
    const state = evaluate(MIC_CATALOG, installationOf({ devices: [device('mic-1', 'mic')] }));
    const out = portOf(state, 'mic-1.out');
    expect(out.signals).toEqual([]);
    expect(out.peak).toBeNull();
    expect(out.mean).toBeNull();
    expect(out.status).toBe('absent');
  });
});

describe('plusieurs charges sur une source', () => {
  // Cahier, cas 24 : micro de 200 Ω sur deux entrées de 2 kΩ en parallèle (câble en Y).
  //   charge : 1 / (1 / 2000 + 1 / 2000) = 1000 Ω
  //   perte : 20 log(1000 / 1200) = -1,5836 dB
  //   niveau : -51,7654 - 1,5836 = -53,3490 dBu sur tout le réseau
  it('deux entrées en parallèle : la charge est leur mise en parallèle', () => {
    const state = evaluate(
      MIC_CATALOG,
      installationOf({
        devices: [
          device('mic-1', 'mic'),
          device('y', 'y-split'),
          device('pre-a', 'preamp'),
          device('pre-b', 'preamp'),
        ],
        cables: [
          link('c1', XLR, 'mic-1.out', 'y.in'),
          link('c2', XLR, 'y.out-1', 'pre-a.in'),
          link('c3', XLR, 'y.out-2', 'pre-b.in'),
        ],
        acousticSources: [acousticSource('voice-1', 'voice')],
        placements: [placement('voice-1', 'mic-1', 1)],
      }),
    );
    expectLevel(portOf(state, 'pre-a.in').peak, -53.349, 'première entrée');
    expectLevel(portOf(state, 'pre-b.in').peak, -53.349, 'seconde entrée');
    expectLevel(portOf(state, 'mic-1.out').peak, -53.349, 'sortie du micro, chargée');
    expect(portOf(state, 'mic-1.out').loadOhm).toBeCloseTo(1000, 3);
  });

  // Une seule branche du Y est utilisée : la charge est une entrée de 2 kΩ.
  //   niveau : -51,7654 - 0,8279 = -52,5933 dBu
  it('une branche laissée libre ne charge pas la source', () => {
    const state = evaluate(
      MIC_CATALOG,
      installationOf({
        devices: [device('mic-1', 'mic'), device('y', 'y-split'), device('pre-a', 'preamp')],
        cables: [link('c1', XLR, 'mic-1.out', 'y.in'), link('c2', XLR, 'y.out-1', 'pre-a.in')],
        acousticSources: [acousticSource('voice-1', 'voice')],
        placements: [placement('voice-1', 'mic-1', 1)],
      }),
    );
    expectLevel(portOf(state, 'pre-a.in').peak, -52.5933, 'entrée utilisée');
    expect(portOf(state, 'mic-1.out').loadOhm).toBeCloseTo(2000, 3);
  });
});

describe('transformateur idéal (cahier, cas 35 à 38 et 43)', () => {
  // Guitare : -20 dBu à vide, 10 kΩ, nature instrument. DI passive 12:1.
  const GUITAR = electricProfile('guitar', -20);
  const DI_CATALOG: Catalog = catalogOf(
    [
      electricSource({
        id: 'guitar',
        profile: 'guitar',
        signal: 'instrument',
        impedanceOhm: 10000,
        balanced: false,
      }),
      passiveDi('di-12', 12),
      passiveDi('di-10', 10),
      preamp({ id: 'preamp-1k5', inImpedanceOhm: 1500 }),
      preamp({ id: 'preamp-1k', inImpedanceOhm: 1000 }),
    ],
    [GUITAR],
  );

  function diChain(di: string, pre: string, params = {}): Installation {
    return installationOf({
      devices: [device('gtr', 'guitar'), device('di', di), device('pre-1', pre, params)],
      cables: [link('c1', JACK_TS, 'gtr.out', 'di.in'), link('c2', XLR, 'di.out', 'pre-1.in')],
    });
  }

  // Cas 37 : entrée micro de 1,5 kΩ, gain de 40 dB.
  //   impédance vue par la guitare : 12² × 1500 = 216 000 Ω
  //   pont diviseur : 20 log(216000 / 226000) = 20 × log10(0,955752) = -0,3931 dB
  //   primaire : -20 - 0,3931 = -20,3931 dBu
  //   transformateur 12:1 : -20 log(12) = -21,5836 dB
  //   entrée micro : -20,3931 - 21,5836 = -41,9767 dBu
  //   après le gain : -41,9767 + 40 = -1,9767 dBu
  it('cas 37 : guitare, DI passive 12:1, entrée de 1,5 kΩ, gain de 40 dB', () => {
    const state = evaluate(DI_CATALOG, diChain('di-12', 'preamp-1k5', { gain: 40 }));
    expectLevel(portOf(state, 'gtr.out').peak, -20.3931, 'sortie de la guitare, chargée');
    expectLevel(portOf(state, 'di.in').peak, -20.3931, 'primaire');
    expectLevel(portOf(state, 'di.out').peak, -41.9767, 'secondaire');
    expectLevel(portOf(state, 'pre-1.in').peak, -41.9767, 'entrée micro');
    expectLevel(portOf(state, 'pre-1.out').peak, -1.9767, 'après le gain');
  });

  // Cas 35 : le gain en tension du transformateur 12:1 est -20 log(12) = -21,5836 dB.
  it('cas 35 : le secondaire est 21,58 dB sous le primaire', () => {
    const state = evaluate(DI_CATALOG, diChain('di-12', 'preamp-1k5'));
    const primary = portOf(state, 'di.in').peak ?? Number.NaN;
    const secondary = portOf(state, 'di.out').peak ?? Number.NaN;
    expectLevel(secondary - primary, -21.5836, 'gain en tension 12:1');
  });

  // Cas 36 : rapport 10:1, -20 log(10) = -20,0000 dB.
  it('cas 36 : avec un rapport 10:1, le secondaire est 20,00 dB sous le primaire', () => {
    const state = evaluate(DI_CATALOG, diChain('di-10', 'preamp-1k5'));
    const primary = portOf(state, 'di.in').peak ?? Number.NaN;
    const secondary = portOf(state, 'di.out').peak ?? Number.NaN;
    expectLevel(secondary - primary, -20, 'gain en tension 10:1');
  });

  // Cas 38 : entrée micro de 1 kΩ.
  //   impédance vue par la guitare : 12² × 1000 = 144 000 Ω
  //   pont diviseur : 20 log(144000 / 154000) = 20 × log10(0,935065) = -0,5832 dB
  //   entrée micro : -20 - 0,5832 - 21,5836 = -42,1668 dBu
  it('cas 38 : guitare, DI passive 12:1, entrée de 1 kΩ', () => {
    const state = evaluate(DI_CATALOG, diChain('di-12', 'preamp-1k'));
    expectLevel(portOf(state, 'pre-1.in').peak, -42.1668, 'entrée micro');
  });

  // La charge vue par la source est ramenée au primaire : n² × charge.
  it('loadOhm de la source est la charge ramenée au primaire : 216 kΩ, puis 144 kΩ', () => {
    const with1k5 = evaluate(DI_CATALOG, diChain('di-12', 'preamp-1k5'));
    const with1k = evaluate(DI_CATALOG, diChain('di-12', 'preamp-1k'));
    expect(portOf(with1k5, 'gtr.out').loadOhm).toBeCloseTo(216000, 1);
    expect(portOf(with1k, 'gtr.out').loadOhm).toBeCloseTo(144000, 1);
  });

  // Rien derrière la DI : la guitare n'est pas chargée (niveau à vide, -20 dBu) et le secondaire
  // porte ce niveau divisé par 12 : -20 - 21,5836 = -41,5836 dBu.
  it("une DI passive dont la sortie est libre ne charge pas l'instrument", () => {
    const state = evaluate(
      DI_CATALOG,
      installationOf({
        devices: [device('gtr', 'guitar'), device('di', 'di-12')],
        cables: [link('c1', JACK_TS, 'gtr.out', 'di.in')],
      }),
    );
    expectLevel(portOf(state, 'gtr.out').peak, -20, 'guitare à vide');
    expectLevel(portOf(state, 'di.out').peak, -41.5836, 'secondaire à vide');
  });

  // Cas 43 : micro de 200 Ω, splitter passif (sortie directe et sortie isolée par un
  // transformateur 1:1), chaque sortie sur une entrée de 2 kΩ.
  //   la sortie isolée ramène au primaire 1² × 2000 = 2000 Ω
  //   charge du micro : 2000 // 2000 = 1000 Ω ; perte : 20 log(1000 / 1200) = -1,5836 dB
  //   niveau sur les deux entrées : -51,7654 - 1,5836 = -53,3490 dBu
  it('cas 43 : splitter à transformateur 1:1, les deux consoles reçoivent le même niveau', () => {
    const state = evaluate(
      MIC_CATALOG,
      installationOf({
        devices: [
          device('mic-1', 'mic'),
          device('split', 'splitter'),
          device('foh', 'preamp'),
          device('mon', 'preamp'),
        ],
        cables: [
          link('c1', XLR, 'mic-1.out', 'split.in'),
          link('c2', XLR, 'split.direct', 'foh.in'),
          link('c3', XLR, 'split.iso', 'mon.in'),
        ],
        acousticSources: [acousticSource('voice-1', 'voice')],
        placements: [placement('voice-1', 'mic-1', 1)],
      }),
    );
    expectLevel(portOf(state, 'foh.in').peak, -53.349, 'console de façade (sortie directe)');
    expectLevel(portOf(state, 'mon.in').peak, -53.349, 'console de retours (sortie isolée)');
    expect(portOf(state, 'mic-1.out').loadOhm).toBeCloseTo(1000, 3);
  });
});

describe('numérique (contrat, partie 1.3)', () => {
  // Source +4 dBu, 1 kΩ, sur un convertisseur de 10 kΩ.
  //   entrée : 4 - 0,8279 = +3,1721 dBu
  //   niveau numérique correspondant : 3,1721 - 18 = -14,8279 dBFS
  const installation = installationOf({
    devices: [device('src', 'line-source'), device('ad', 'adc'), device('da', 'dac')],
    cables: [link('c1', XLR, 'src.out', 'ad.in'), link('c2', BNC, 'ad.out', 'da.in', 20)],
  });

  it('le convertisseur retranche 18 dB : le port numérique est en dBFS', () => {
    const state = evaluate(LINE_CATALOG, installation);
    expect(portOf(state, 'ad.in').unit).toBe('dBu');
    const out = portOf(state, 'ad.out');
    expect(out.unit).toBe('dBFS');
    expectLevel(out.peak, -14.8279, 'sortie numérique');
    expectLevel(out.mean, -14.8279, 'niveau moyen numérique');
  });

  it('une liaison numérique transporte le niveau sans le modifier', () => {
    const state = evaluate(LINE_CATALOG, installation);
    const input = portOf(state, 'da.in');
    expect(input.unit).toBe('dBFS');
    expectLevel(input.peak, -14.8279, 'entrée numérique du second appareil');
  });

  // Conversion inverse : -14,8279 dBFS correspond à -14,8279 + 18 = +3,1721 dBu, à vide.
  it('la conversion vers l’analogique ajoute 18 dB : la sortie porte ce niveau à vide', () => {
    const state = evaluate(LINE_CATALOG, installation);
    const out = portOf(state, 'da.out');
    expect(out.unit).toBe('dBu');
    expectLevel(out.peak, 3.1721, 'sortie analogique');
  });

  // Cahier, cas 48, avec les valeurs de test : la sortie analogique (100 Ω) alimente une entrée
  // de 10 kΩ. Perte : 20 log(10000 / 10100) = -0,0864 dB ; niveau : 3,1721 - 0,0864 = +3,0857 dBu.
  it('la sortie analogique d’un appareil numérique subit le pont diviseur', () => {
    const state = evaluate(
      LINE_CATALOG,
      installationOf({
        devices: [...installation.devices, device('stage', 'line-stage')],
        cables: [...installation.cables, link('c3', XLR, 'da.out', 'stage.in')],
      }),
    );
    expectLevel(portOf(state, 'stage.in').peak, 3.0857, 'entrée ligne suivante');
  });
});

describe('unité des ports', () => {
  it('les ports micro, ligne et instrument sont en dBu ; un port numérique est en dBFS', () => {
    const catalog = catalogOf(
      [
        electricSource({ id: 'guitar', profile: 'tone', signal: 'instrument' }),
        microphone({ id: 'mic' }),
        activeStage({ id: 'line-stage' }),
        adConverter('adc'),
      ],
      [TONE],
    );
    const state = evaluate(
      catalog,
      installationOf({
        devices: [
          device('gtr', 'guitar'),
          device('mic-1', 'mic'),
          device('stage', 'line-stage'),
          device('ad', 'adc'),
        ],
      }),
    );
    expect(portOf(state, 'gtr.out').unit).toBe('dBu');
    expect(portOf(state, 'mic-1.out').unit).toBe('dBu');
    expect(portOf(state, 'stage.in').unit).toBe('dBu');
    expect(portOf(state, 'stage.out').unit).toBe('dBu');
    expect(portOf(state, 'ad.out').unit).toBe('dBFS');
  });

  it("un port réseau ou d'horloge n'a pas de niveau audio : unité nulle, état absent", () => {
    const state = evaluate(
      LINE_CATALOG,
      installationOf({
        devices: [device('box-a', 'network-box'), device('box-b', 'network-box')],
        cables: [link('c1', RJ45, 'box-a.net', 'box-b.net', 50)],
      }),
    );
    for (const text of ['box-a.net', 'box-a.clock', 'box-b.net', 'box-b.clock']) {
      const port = portOf(state, text);
      expect(port.unit, text).toBeNull();
      expect(port.signals, text).toEqual([]);
      expect(port.peak, text).toBeNull();
      expect(port.mean, text).toBeNull();
      expect(port.status, text).toBe('absent');
      expect(port.faults, text).toEqual([]);
    }
  });
});

describe('origine et chemin des signaux (contrat, partie 2.4)', () => {
  it("source acoustique : l'origine est son identifiant, le chemin part du port du micro", () => {
    const state = evaluate(MIC_CATALOG, micChain({ gain: 30 }));
    for (const text of ['mic-1.out', 'pre-1.in', 'pre-1.out']) {
      const port = portOf(state, text);
      expect(
        port.signals.map((signal) => signal.origin),
        text,
      ).toEqual(['voice-1']);
    }
    expect(signalOf(portOf(state, 'mic-1.out'), 'voice-1').path).toEqual([ref('mic-1.out')]);
    expect(signalOf(portOf(state, 'pre-1.in'), 'voice-1').path).toEqual([
      ref('mic-1.out'),
      ref('pre-1.in'),
    ]);
    expect(signalOf(portOf(state, 'pre-1.out'), 'voice-1').path).toEqual([
      ref('mic-1.out'),
      ref('pre-1.in'),
      ref('pre-1.out'),
    ]);
  });

  it("source électrique : l'origine est l'appareil qui porte le générateur", () => {
    const state = evaluate(
      LINE_CATALOG,
      installationOf({
        devices: [device('src', 'line-source'), device('stage', 'line-stage')],
        cables: [link('c1', XLR, 'src.out', 'stage.in')],
      }),
    );
    expect(signalOf(portOf(state, 'src.out'), 'src').path).toEqual([ref('src.out')]);
    expect(signalOf(portOf(state, 'stage.out'), 'src').path).toEqual([
      ref('src.out'),
      ref('stage.in'),
      ref('stage.out'),
    ]);
  });

  it('le chemin traverse les appareils passifs port par port', () => {
    const catalog = catalogOf(
      [
        electricSource({
          id: 'guitar',
          profile: 'tone',
          signal: 'instrument',
          impedanceOhm: 10000,
          balanced: false,
        }),
        passiveDi('di', 12),
        preamp({ id: 'preamp' }),
      ],
      [TONE],
    );
    const state = evaluate(
      catalog,
      installationOf({
        devices: [device('gtr', 'guitar'), device('di-1', 'di'), device('pre-1', 'preamp')],
        cables: [
          link('c1', JACK_TS, 'gtr.out', 'di-1.in'),
          link('c2', XLR, 'di-1.out', 'pre-1.in'),
        ],
      }),
    );
    expect(signalOf(portOf(state, 'pre-1.in'), 'gtr').path).toEqual([
      ref('gtr.out'),
      ref('di-1.in'),
      ref('di-1.out'),
      ref('pre-1.in'),
    ]);
  });

  it('chaque signal porte crête, niveau moyen, polarité et écrêtage ; rien de plus', () => {
    const state = evaluate(MIC_CATALOG, micChain({ gain: 30 }));
    const signal = signalOf(portOf(state, 'pre-1.out'), 'voice-1');
    expect(Object.keys(signal).sort()).toEqual([
      'clipped',
      'mean',
      'origin',
      'path',
      'peak',
      'polarityInverted',
    ]);
    expect(signal.polarityInverted).toBe(false);
    expect(signal.clipped).toBe(false);
    // La crête du port est celle de son signal le plus fort ; ici, il n'y en a qu'un.
    expect(portOf(state, 'pre-1.out').peak).toBe(signal.peak);
    expect(portOf(state, 'pre-1.out').mean).toBe(signal.mean);
  });
});
