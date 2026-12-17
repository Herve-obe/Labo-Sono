// Tests d'acceptation du lot L1 : précisions du contrat après la première relecture (contrat du
// lot L1, partie 8, points 28 à 30 ; décisions D-035 et D-037).
//
//   28. « accepts » : natures de signal admises par une entrée, sans défaut « level-mismatch ».
//   29. Bornes des paramètres numériques et longueur des câbles : erreur du moteur.
//   30. Transformateur sur un chemin actif : erreur du moteur.
//
// Écrits avant le code : les tests qui visent ces trois points échouent tant que le moteur ne les
// applique pas.
//
// Repères de calcul :
//   source de 1 kΩ sur une entrée de 10 kΩ : 20 log(10000 / 11000) = -0,8279 dB
//   source de 1 kΩ sur une entrée de 1 MΩ  : 20 log(1000000 / 1001000) = -0,0087 dB
import { describe, expect, it } from 'vitest';
import { evaluate, handleRequest } from '@labo-sono/engine';
import type {
  Catalog,
  EquipmentDef,
  Installation,
  InstallationState,
  ParamDef,
} from '@labo-sono/engine';
import {
  ENGLISH_WORDS,
  JACK_TS,
  XLR,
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
  passiveDi,
  passiveHub,
  placement,
  portOf,
  preamp,
  withAccepts,
} from './support/l1-fixtures';

function mismatchReports(state: InstallationState): InstallationState['faults'] {
  return state.faults.filter((fault) => fault.code === 'level-mismatch');
}

// Erreur du moteur attendue (contrat, partie 8, points 29 et 30 : « EngineError en français »).
// La classe n'est pas exportée par le paquet : l'erreur se reconnaît à son nom, à son message
// français, et à la réponse du protocole, qui ne reprend tel quel que le message d'une erreur
// levée volontairement par le moteur (contrat, partie 2.9 et partie 7, point 12).
function expectEngineError(catalog: Catalog, installation: Installation): string {
  let caught: unknown;
  let threw = false;
  try {
    evaluate(catalog, installation);
  } catch (error) {
    threw = true;
    caught = error;
  }
  expect(threw, 'evaluate doit lever une erreur').toBe(true);
  expect(caught).toBeInstanceOf(Error);
  if (!(caught instanceof Error)) {
    throw new Error('une erreur est attendue');
  }
  expect(caught.name).toBe('EngineError');
  expect(caught.message.trim().length).toBeGreaterThan(0);
  expect(caught.message).not.toMatch(ENGLISH_WORDS);
  expect(caught.message).not.toMatch(/\n/);

  let response: unknown;
  expect(() => {
    response = handleRequest({ id: 31, type: 'evaluate', catalog, installation });
  }).not.toThrow();
  expect(response).toStrictEqual({ id: 31, type: 'error', message: caught.message });
  return caught.message;
}

// ---------------------------------------------------------------------------------------------
// Point 28 : « accepts »
// ---------------------------------------------------------------------------------------------

// « Champ facultatif d'un port d'entrée. Sans lui, le port n'admet que sa propre nature. Avec lui,
// il admet les natures listées. Le défaut level-mismatch est levé quand la nature du signal reçu
// n'est pas admise ; son message cite les natures admises. La règle reste limitée aux entrées
// actives analogiques. Les règles des états ne changent pas : un port est jugé d'après sa propre
// nature. »
describe('point 28 : natures de signal admises par une entrée (« accepts »)', () => {
  // Entrée instrument de 1 MΩ, à la manière d'une boîte de direct active (données de test) :
  // « di-plain » n'admet que sa nature ; « di-accepts » admet aussi le niveau ligne.
  const DI_PLAIN = preamp({ id: 'di-plain', inSignal: 'instrument', inImpedanceOhm: 1000000 });
  const DI_ACCEPTS = withAccepts(DI_PLAIN, 'in', ['instrument', 'line'], 'di-accepts');
  // Entrée ligne de 10 kΩ qui admet aussi le niveau instrument.
  const LINE_ACCEPTS = withAccepts(
    activeStage({ id: 'line-plain' }),
    'in',
    ['line', 'instrument'],
    'line-accepts',
  );

  const CATALOG: Catalog = catalogOf(
    [
      // Source ligne : +4 dBu à vide, 1 kΩ.
      electricSource({ id: 'line-source', profile: 'tone' }),
      // Instrument : -20 dBu à vide, 1 kΩ, asymétrique.
      electricSource({ id: 'guitar', profile: 'guitar', signal: 'instrument', balanced: false }),
      microphone({ id: 'mic' }),
      DI_PLAIN,
      DI_ACCEPTS,
      activeStage({ id: 'line-plain' }),
      LINE_ACCEPTS,
      passiveHub('thru', ['in'], ['out']),
      passiveDi('di-passive', 10),
    ],
    [electricProfile('tone', 4), electricProfile('guitar', -20), acousticProfile('voice', 94)],
  );

  function sourceInto(source: string, input: string, effort = 'medium'): Installation {
    return installationOf({
      devices: [device('src', source, { effort }), device('input', input)],
      cables: [link('c1', XLR, 'src.out', 'input.in')],
    });
  }

  function micInto(input: string): Installation {
    return installationOf({
      devices: [device('mic-1', 'mic'), device('input', input)],
      cables: [link('c1', XLR, 'mic-1.out', 'input.in')],
      acousticSources: [acousticSource('voice-1', 'voice')],
      placements: [placement('voice-1', 'mic-1', 1)],
    });
  }

  it("l'aide de test pose bien la liste « accepts » sur le port d'entrée, et sur lui seul", () => {
    expect(DI_ACCEPTS.ports.map((port) => Object.hasOwn(port, 'accepts'))).toEqual([true, false]);
    expect(DI_PLAIN.ports.some((port) => Object.hasOwn(port, 'accepts'))).toBe(false);
  });

  it('entrée instrument qui admet « instrument » et « line » : un signal ligne ne lève pas le défaut', () => {
    const state = evaluate(CATALOG, sourceInto('line-source', 'di-accepts'));
    expect(portOf(state, 'input.in').faults).not.toContain('level-mismatch');
    expect(mismatchReports(state)).toEqual([]);
  });

  it('la même entrée reçoit toujours sa propre nature sans défaut', () => {
    const state = evaluate(CATALOG, sourceInto('guitar', 'di-accepts'));
    expect(portOf(state, 'input.in').faults).not.toContain('level-mismatch');
    expect(mismatchReports(state)).toEqual([]);
  });

  it('la même entrée reçoit un signal micro, hors de sa liste : défaut « level-mismatch »', () => {
    const state = evaluate(CATALOG, micInto('di-accepts'));
    expect(portOf(state, 'input.in').faults).toContain('level-mismatch');
    const reports = mismatchReports(state);
    expect(reports).toHaveLength(1);
    expect(reports[0]?.ports).toEqual([{ device: 'input', port: 'in' }]);
  });

  // « Son message cite les natures admises » : ici, instrument et ligne.
  it('le message du défaut cite les deux natures admises, en français', () => {
    const [report] = mismatchReports(evaluate(CATALOG, micInto('di-accepts')));
    if (report === undefined) {
      throw new Error('un rapport « level-mismatch » est attendu');
    }
    expect(report.message).toMatch(/instrument/i);
    expect(report.message).toMatch(/ligne/i);
    expect(report.message).not.toMatch(ENGLISH_WORDS);
    expect(report.message).not.toMatch(/\bline\b/i);
    expect(report.message).not.toMatch(/\n/);
  });

  it('sans « accepts », le port n’admet que sa nature : un signal ligne lève le défaut', () => {
    const state = evaluate(CATALOG, sourceInto('line-source', 'di-plain'));
    expect(portOf(state, 'input.in').faults).toContain('level-mismatch');
    expect(mismatchReports(state)).toHaveLength(1);
  });

  // Sans liste, la seule nature admise est celle du port : le message la cite.
  it('sans « accepts », le message cite la nature du port', () => {
    const [report] = mismatchReports(evaluate(CATALOG, sourceInto('line-source', 'di-plain')));
    if (report === undefined) {
      throw new Error('un rapport « level-mismatch » est attendu');
    }
    expect(report.message).toMatch(/instrument/i);
  });

  it('entrée ligne qui admet « line » et « instrument » : un instrument ne lève pas le défaut', () => {
    const state = evaluate(CATALOG, sourceInto('guitar', 'line-accepts'));
    expect(portOf(state, 'input.in').faults).not.toContain('level-mismatch');
    expect(mismatchReports(state)).toEqual([]);
  });

  it('témoin : la même entrée ligne, sans liste, refuse toujours l’instrument', () => {
    const state = evaluate(CATALOG, sourceInto('guitar', 'line-plain'));
    expect(portOf(state, 'input.in').faults).toContain('level-mismatch');
  });

  // La nature d'un signal est celle de la sortie non transparente la plus proche en amont
  // (contrat, partie 2.6) : à travers un fil, un signal ligne reste un signal ligne.
  it('la liste s’applique à la nature du signal, lue à travers un appareil transparent', () => {
    const through = (input: string): Installation =>
      installationOf({
        devices: [device('src', 'line-source'), device('y', 'thru'), device('input', input)],
        cables: [link('c1', XLR, 'src.out', 'y.in'), link('c2', XLR, 'y.out', 'input.in')],
      });
    expect(mismatchReports(evaluate(CATALOG, through('di-accepts')))).toEqual([]);
    expect(mismatchReports(evaluate(CATALOG, through('di-plain')))).toHaveLength(1);
  });

  // Derrière une boîte de direct passive (chemin non transparent), le signal a la nature « mic »
  // de la sortie de la boîte : l'entrée qui admet « instrument » et « line » le refuse.
  it('un signal devenu « mic » derrière une DI passive reste hors de la liste', () => {
    const state = evaluate(
      CATALOG,
      installationOf({
        devices: [
          device('src', 'guitar'),
          device('di', 'di-passive'),
          device('input', 'di-accepts'),
        ],
        cables: [link('c1', JACK_TS, 'src.out', 'di.in'), link('c2', XLR, 'di.out', 'input.in')],
      }),
    );
    expect(portOf(state, 'input.in').faults).toContain('level-mismatch');
  });

  describe('les règles des états ne changent pas : un port est jugé d’après sa propre nature', () => {
    // Source ligne à l'effort faible : -6 dBu à vide, 1 kΩ, sur 1 MΩ.
    //   20 log(1000000 / 1001000) = -0,0087 dB ; -6 - 0,0087 = -6,0087 dBu
    // Le port est de nature « instrument » : il n'est jamais « trop faible » (réponse C), même
    // quand il admet et reçoit un signal ligne dont la crête est sous 0 dBu.
    it('entrée instrument qui reçoit un signal ligne à -6,01 dBu : « ok », pas « low »', () => {
      const state = evaluate(CATALOG, sourceInto('line-source', 'di-accepts', 'low'));
      expectLevel(portOf(state, 'input.in').peak, -6.0087, 'entrée instrument');
      expect(portOf(state, 'input.in').status).toBe('ok');
      // La sortie de la source est un port ligne à -6,01 dBu, sous 0 dBu. Lot L2 (D-041, contrat du
      // lot L2, partie 2.7) : la sortie d'une source n'est jamais « low » (signal non amplifié).
      // Avant le lot L2, ce test attendait « low ».
      expect(portOf(state, 'src.out').status).toBe('ok');
    });

    // Instrument à -20 dBu à vide, 1 kΩ, sur 10 kΩ : -20 - 0,8279 = -20,8279 dBu.
    // Le port est de nature « line », sous 0 dBu. Lot L2 (D-041, contrat du lot L2, partie 2.7) :
    // l'entrée alimentée par une source n'est jamais « low », son signal n'a traversé aucun chemin
    // actif. Avant le lot L2, ce test attendait « low ».
    it('entrée ligne qui admet et reçoit un instrument à -20,83 dBu : « ok », sans défaut', () => {
      const state = evaluate(CATALOG, sourceInto('guitar', 'line-accepts'));
      const input = portOf(state, 'input.in');
      expectLevel(input.peak, -20.8279, 'entrée ligne');
      expect(input.status).toBe('ok');
      expect(input.faults).not.toContain('level-mismatch');
      // La sortie de l'instrument, de nature « instrument », n'est jamais « trop faible ».
      expect(portOf(state, 'src.out').status).toBe('ok');
    });

    // Source ligne à l'effort fort : +14 dBu à vide, sur 1 MΩ : 14 - 0,0087 = +13,9913 dBu.
    // L'avertissement « marge réduite » ne vaut que pour un port analogique de nature « line »
    // (contrat, partie 2.5) : l'entrée instrument ne le porte pas, la sortie ligne le porte.
    it('entrée instrument qui reçoit un signal ligne à +13,99 dBu : pas d’avertissement', () => {
      const state = evaluate(CATALOG, sourceInto('line-source', 'di-accepts', 'high'));
      expectLevel(portOf(state, 'input.in').peak, 13.9913, 'entrée instrument');
      expect(portOf(state, 'input.in').warnings).toEqual([]);
      expect(portOf(state, 'src.out').warnings).toEqual(['reduced-headroom']);
    });

    it('« accepts » ne change ni le niveau ni la charge', () => {
      const plain = evaluate(CATALOG, sourceInto('line-source', 'di-plain'));
      const listed = evaluate(CATALOG, sourceInto('line-source', 'di-accepts'));
      for (const text of ['src.out', 'input.in', 'input.out']) {
        expect(portOf(listed, text).peak, text).toBe(portOf(plain, text).peak);
        expect(portOf(listed, text).status, text).toBe(portOf(plain, text).status);
        expect(portOf(listed, text).loadOhm, text).toBe(portOf(plain, text).loadOhm);
      }
    });
  });

  it('le catalogue et ses listes « accepts » ne sont pas modifiés par le calcul', () => {
    const before = JSON.stringify(CATALOG);
    evaluate(CATALOG, micInto('di-accepts'));
    expect(JSON.stringify(CATALOG)).toBe(before);
  });
});

// ---------------------------------------------------------------------------------------------
// Point 29 : bornes
// ---------------------------------------------------------------------------------------------

// « Le moteur refuse, par une EngineError en français, un paramètre numérique hors de min ou de
// max quand le modèle les déclare, et une longueur de câble négative ou non finie. Le pas (step)
// n'est pas contrôlé : c'est une aide de l'interface. »
describe('point 29 : bornes des paramètres numériques', () => {
  // Étage ligne (entrée de 10 kΩ) dont le gain est lu dans un paramètre décrit par « param ».
  function trimStage(id: string, param: ParamDef): EquipmentDef {
    return {
      ...activeStage({ id, stages: [{ kind: 'gain', db: { param: param.id } }] }),
      params: [param],
    };
  }

  const CATALOG: Catalog = catalogOf(
    [
      electricSource({ id: 'line-source', profile: 'tone' }),
      // Atténuateur à trois positions, à la manière d'une boîte de direct active : -40 à 0 dB, par
      // pas de 20 dB (données de test).
      trimStage('stepped', {
        id: 'trim',
        label: 'Atténuation',
        kind: 'number',
        default: 0,
        min: -40,
        max: 0,
        step: 20,
        unit: 'dB',
      }),
      // Gain borné, sans pas : -20 à +80 dB.
      trimStage('bounded', {
        id: 'trim',
        label: 'Gain',
        kind: 'number',
        default: 0,
        min: -20,
        max: 80,
        unit: 'dB',
      }),
      // Gain sans bornes.
      trimStage('free', { id: 'trim', label: 'Gain', kind: 'number', default: 0, unit: 'dB' }),
      // Gain borné d'un seul côté.
      trimStage('only-max', {
        id: 'trim',
        label: 'Gain',
        kind: 'number',
        default: 0,
        max: 10,
        unit: 'dB',
      }),
      trimStage('only-min', {
        id: 'trim',
        label: 'Gain',
        kind: 'number',
        default: 0,
        min: -10,
        unit: 'dB',
      }),
    ],
    [electricProfile('tone', 4)],
  );

  function rig(model: string, trim?: number): Installation {
    return installationOf({
      devices: [
        device('src', 'line-source'),
        device('stage', model, trim === undefined ? {} : { trim }),
      ],
      cables: [link('c1', XLR, 'src.out', 'stage.in')],
    });
  }

  // Entrée de l'étage : 4 - 0,8279 = +3,1721 dBu ; sortie à vide : 3,1721 + gain.
  it("l'installation de départ est calculée : sans réglage, le gain vaut 0 dB", () => {
    expectLevel(portOf(evaluate(CATALOG, rig('bounded')), 'stage.out').peak, 3.1721, 'sortie');
  });

  it.each([
    { model: 'bounded', trim: 81, what: 'juste au-dessus du maximum de 80' },
    { model: 'bounded', trim: 1000, what: 'très au-dessus du maximum' },
    { model: 'bounded', trim: -21, what: 'juste sous le minimum de -20' },
    { model: 'bounded', trim: -1000, what: 'très en dessous du minimum' },
    // Décision D-037 : « une atténuation de +13 sur la boîte de direct active (bornes -40 à 0)
    // était calculée comme un gain ».
    { model: 'stepped', trim: 13, what: 'une atténuation de +13 dB, bornes de -40 à 0' },
    { model: 'stepped', trim: -60, what: 'une atténuation de -60 dB, bornes de -40 à 0' },
    { model: 'only-max', trim: 10.5, what: 'au-dessus du seul maximum déclaré' },
    { model: 'only-min', trim: -10.5, what: 'sous le seul minimum déclaré' },
  ])('hors bornes ($what) : erreur du moteur, en français', ({ model, trim }) => {
    expectEngineError(CATALOG, rig(model, trim));
  });

  // Les bornes font partie des valeurs admises.
  //   gain de +80 dB : 3,1721 + 80 = +83,1721 dBu ; gain de -20 dB : 3,1721 - 20 = -16,8279 dBu
  it('aux bornes exactes, la valeur est acceptée', () => {
    expectLevel(portOf(evaluate(CATALOG, rig('bounded', 80)), 'stage.out').peak, 83.1721, 'max');
    expectLevel(portOf(evaluate(CATALOG, rig('bounded', -20)), 'stage.out').peak, -16.8279, 'min');
    expectLevel(portOf(evaluate(CATALOG, rig('stepped', -40)), 'stage.out').peak, -36.8279, 'min');
    expectLevel(portOf(evaluate(CATALOG, rig('stepped', 0)), 'stage.out').peak, 3.1721, 'max');
  });

  // « Le pas n'est pas contrôlé » : -10 dB n'est pas une position de l'atténuateur (pas de 20 dB),
  // mais la valeur est dans les bornes. Elle est acceptée et appliquée telle quelle.
  //   3,1721 - 10 = -6,8279 dBu ; 3,1721 - 33,3 = -30,1279 dBu
  it('dans les bornes mais hors pas : la valeur est acceptée et appliquée', () => {
    expectLevel(portOf(evaluate(CATALOG, rig('stepped', -10)), 'stage.out').peak, -6.8279, '-10');
    expectLevel(
      portOf(evaluate(CATALOG, rig('stepped', -33.3)), 'stage.out').peak,
      -30.1279,
      '-33,3',
    );
  });

  // Sans bornes déclarées, rien n'est refusé : 3,1721 + 123 = +126,1721 dBu ; 3,1721 - 250 =
  // -246,8279 dBu.
  it('paramètre sans bornes : toute valeur finie est acceptée', () => {
    expectLevel(portOf(evaluate(CATALOG, rig('free', 123)), 'stage.out').peak, 126.1721, '+123');
    expectLevel(portOf(evaluate(CATALOG, rig('free', -250)), 'stage.out').peak, -246.8279, '-250');
  });

  // Borne déclarée d'un seul côté : l'autre côté reste libre.
  //   3,1721 - 300 = -296,8279 dBu ; 3,1721 + 300 = +303,1721 dBu
  it('une seule borne déclarée : l’autre côté reste libre', () => {
    expectLevel(
      portOf(evaluate(CATALOG, rig('only-max', -300)), 'stage.out').peak,
      -296.8279,
      'sous un maximum seul',
    );
    expectLevel(
      portOf(evaluate(CATALOG, rig('only-min', 300)), 'stage.out').peak,
      303.1721,
      'au-dessus d’un minimum seul',
    );
  });

  it("l'erreur ne modifie pas les données d'entrée", () => {
    const installation = rig('bounded', 81);
    const before = JSON.stringify({ catalog: CATALOG, installation });
    expectEngineError(CATALOG, installation);
    expect(JSON.stringify({ catalog: CATALOG, installation })).toBe(before);
  });
});

describe('point 29 : longueur des câbles', () => {
  const CATALOG: Catalog = catalogOf(
    [electricSource({ id: 'line-source', profile: 'tone' }), activeStage({ id: 'line-stage' })],
    [electricProfile('tone', 4)],
  );

  function rig(lengthM: number): Installation {
    return installationOf({
      devices: [device('src', 'line-source'), device('stage', 'line-stage')],
      cables: [link('c1', XLR, 'src.out', 'stage.in', lengthM)],
    });
  }

  it.each([
    { lengthM: -1, what: 'négative (-1 m)' },
    { lengthM: -0.001, what: 'à peine négative (-1 mm)' },
    { lengthM: Number.NaN, what: 'qui n’est pas un nombre (NaN)' },
    { lengthM: Number.POSITIVE_INFINITY, what: 'infinie' },
    { lengthM: Number.NEGATIVE_INFINITY, what: 'infinie négative' },
  ])('longueur $what : erreur du moteur, en français', ({ lengthM }) => {
    expectEngineError(CATALOG, rig(lengthM));
  });

  // Le contrat ne refuse que les longueurs négatives ou non finies : 0 m et les grandes longueurs
  // sont calculés. Les câbles sont sans perte : 4 - 0,8279 = +3,1721 dBu dans tous les cas.
  it.each([0, 0.5, 100, 1000])('longueur de %s m : acceptée, niveau inchangé', (lengthM) => {
    expectLevel(portOf(evaluate(CATALOG, rig(lengthM)), 'stage.in').peak, 3.1721, 'entrée ligne');
  });
});

// ---------------------------------------------------------------------------------------------
// Point 30 : transformateur sur un chemin actif
// ---------------------------------------------------------------------------------------------

// « Transformateur sur un chemin actif : EngineError en français. Le schéma du contenu le refusait
// déjà ; le moteur ne réinterprète plus cette donnée en silence. » Contrat, partie 2.2 :
// « { kind: 'transformer'; ratio: number } // n:1, chemin passif seulement ».
describe('point 30 : un étage « transformer » sur un chemin actif est refusé', () => {
  const CATALOG: Catalog = catalogOf(
    [
      electricSource({ id: 'line-source', profile: 'tone' }),
      activeStage({ id: 'bad-stage', stages: [{ kind: 'transformer', ratio: 10 }] }),
      activeStage({
        id: 'bad-stage-mixed',
        stages: [
          { kind: 'gain', db: 6 },
          { kind: 'transformer', ratio: 1 },
        ],
      }),
      passiveDi('di-passive', 10),
      preamp({ id: 'preamp' }),
    ],
    [electricProfile('tone', 4)],
  );

  it.each(['bad-stage', 'bad-stage-mixed'])(
    'modèle « %s » alimenté par une source : erreur du moteur, en français',
    (model) => {
      expectEngineError(
        CATALOG,
        installationOf({
          devices: [device('src', 'line-source'), device('stage', model)],
          cables: [link('c1', XLR, 'src.out', 'stage.in')],
        }),
      );
    },
  );

  // Témoin : sur un chemin passif, le transformateur reste admis.
  //   source ligne de 1 kΩ, DI 10:1, entrée micro de 2 kΩ : 10² × 2000 = 200 kΩ au primaire
  //   20 log(200000 / 201000) = -0,0433 dB ; primaire : 4 - 0,0433 = +3,9567 dBu
  //   secondaire : 3,9567 - 20 = -16,0433 dBu
  it('témoin : un transformateur sur un chemin passif est toujours calculé', () => {
    const state = evaluate(
      CATALOG,
      installationOf({
        devices: [
          device('src', 'line-source'),
          device('di', 'di-passive'),
          device('pre', 'preamp'),
        ],
        cables: [link('c1', JACK_TS, 'src.out', 'di.in'), link('c2', XLR, 'di.out', 'pre.in')],
      }),
    );
    expectLevel(portOf(state, 'pre.in').peak, -16.0433, 'secondaire');
  });
});
