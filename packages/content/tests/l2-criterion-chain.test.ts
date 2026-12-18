// Tests d'acceptation du lot L2 : chaîne du critère d'acceptation, construite par des actions sur
// le catalogue réel (contrat du lot L2, parties 5 et 7.5 ; D-041).
//
// « Voix chantée au niveau fort, visée à 0,05 m par mic-dynamic-vocal, relié à une input-mic de
// gain 29,6 dB ; guitare électrique passive au niveau moyen, di-passive, seconde input-mic de gain
// 36,4 dB ; chaque input-mic vers une entrée de amp-2ch, atténuateurs à 0 dB ; chaque sortie vers
// une speaker-passive. »
//
// Les niveaux attendus sont calculés ici, à la main, par les formules du lot L1 (loi en 1/r,
// sensibilité, pont diviseur, gain), à partir des valeurs validées (L1-hypotheses.md et partie 7.1
// du contrat du lot L2). Tolérance : 0,001 dB.
//
// Plan « small-venue », 16 m sur 12 m. Positions, sur la grille de 0,25 m :
//   d1  micro chant (8 ; 2,5)         s2  voix (8 ; 2)
//   d3  entrée micro 1 (7 ; 10,5)     c4  XLR de 10 m, d1 vers d3 : racine(1² + 8²) = 8,06 m
//   d5  guitare (10 ; 2)              d6  boîte de direct (10 ; 2,5)
//   c7  jack de 1,5 m, d5 vers d6 : 0,5 m (moins de 6 m : pas de défaut de longueur)
//   d8  entrée micro 2 (8 ; 10,5)     c9  XLR de 10 m, d6 vers d8 : racine(2² + 8²) = 8,25 m
//   d10 ampli (8 ; 11)                c11 XLR de 2,5 m, d3 vers d10 : 1,12 m
//                                     c12 XLR de 1 m, d8 vers d10 : 0,5 m
//   d13 enceinte (4 ; 4)              c15 speakON de 10 m, d10 vers d13 : racine(4² + 7²) = 8,06 m
//   d14 enceinte (12 ; 4)             c16 speakON de 10 m, d10 vers d14 : 8,06 m
import { describe, expect, it } from 'vitest';
import { catalog } from '@labo-sono/content';
import { applyAction, createDocument, evaluate, validateDocument } from '@labo-sono/engine';
import type { Action, InstallationState, PortState, ProjectDocument } from '@labo-sono/engine';

const TOLERANCE_DB = 0.001;

const at = (xM: number, yM: number): { xM: number; yM: number } => ({ xM, yM });
const port = (device: string, portId: string): { device: string; port: string } => ({
  device,
  port: portId,
});

function cable(def: string, lengthM: number, from: [string, string], to: [string, string]): Action {
  return { type: 'add-cable', def, lengthM, ends: [port(...from), port(...to)] };
}

function run(document: ProjectDocument, actions: Action[]): ProjectDocument {
  return actions.reduce((current, action, index) => {
    const result = applyAction(catalog, current, action);
    if (!result.ok) {
      throw new Error(
        `action ${index + 1} (${action.type}) refusée : ${result.code} : ${result.message}`,
      );
    }
    return result.document;
  }, document);
}

const CHAIN: Action[] = [
  { type: 'add-device', def: 'mic-dynamic-vocal', at: at(8, 2.5) },
  { type: 'add-source', profile: 'sung-voice', effort: 'high', at: at(8, 2) },
  { type: 'aim-microphone', microphone: 'd1', source: 's2', distanceM: 0.05 },
  { type: 'add-device', def: 'input-mic', at: at(7, 10.5) },
  cable('xlr3-mf', 10, ['d1', 'out'], ['d3', 'in']),
  { type: 'set-param', device: 'd3', param: 'gain', value: 29.6 },
  { type: 'add-device', def: 'electric-guitar-passive', at: at(10, 2) },
  { type: 'add-device', def: 'di-passive', at: at(10, 2.5) },
  cable('jack635-ts', 1.5, ['d5', 'out'], ['d6', 'in']),
  { type: 'add-device', def: 'input-mic', at: at(8, 10.5) },
  cable('xlr3-mf', 10, ['d6', 'out'], ['d8', 'in']),
  { type: 'set-param', device: 'd8', param: 'gain', value: 36.4 },
  { type: 'add-device', def: 'amp-2ch', at: at(8, 11) },
  cable('xlr3-mf', 2.5, ['d3', 'out'], ['d10', 'in-1']),
  cable('xlr3-mf', 1, ['d8', 'out'], ['d10', 'in-2']),
  { type: 'add-device', def: 'speaker-passive', at: at(4, 4) },
  { type: 'add-device', def: 'speaker-passive', at: at(12, 4) },
  cable('speakon-nl4', 10, ['d10', 'out-1'], ['d13', 'in']),
  cable('speakon-nl4', 10, ['d10', 'out-2'], ['d14', 'in']),
];

function chain(extra: Action[] = []): ProjectDocument {
  return run(createDocument(catalog, 'small-venue'), [...CHAIN, ...extra]);
}

function stateOf(document: ProjectDocument): InstallationState {
  return evaluate(catalog, document.installation);
}

function portOf(state: InstallationState, device: string, portId: string): PortState {
  const found = state.ports.find(
    (candidate) => candidate.device === device && candidate.port === portId,
  );
  if (found === undefined) {
    throw new Error(`port absent de l'état calculé : ${device}.${portId}`);
  }
  return found;
}

function expectLevel(actual: number | null, expected: number, what: string): void {
  expect(actual, `${what} : un niveau est attendu`).not.toBeNull();
  expect(
    Math.abs((actual ?? Number.NaN) - expected),
    `${what} : ${String(actual)} calculé, ${expected.toFixed(4)} attendu`,
  ).toBeLessThanOrEqual(TOLERANCE_DB);
}

// Pont diviseur : perte, en dB, d'une source d'impédance « sourceOhm » chargée par « loadOhm ».
const divider = (loadOhm: number, sourceOhm: number): number =>
  20 * Math.log10(loadOhm / (loadOhm + sourceOhm));

// ---------------------------------------------------------------------------------------------
// Calcul à la main
// ---------------------------------------------------------------------------------------------

// Voie 1, la voix.
//   voix chantée, niveau fort : 84 dB SPL moyen à 1 m, facteur de crête 14 dB : crête de 98 dB SPL ;
//   à 0,05 m : + 20 log(1 / 0,05) = + 26,0206 dB : crête de 124,0206 dB SPL ;
//   micro de 1,85 mV/Pa : à 94 dB SPL (1 Pa), 20 log(0,00185 / 0,775) = -52,4426 dBu ;
//   crête à vide : -52,4426 + (124,0206 - 94) = -22,4220 dBu ;
//   micro de 300 Ω sur l'entrée de 2 kΩ : 20 log(2000 / 2300) = -1,2140 dB : -23,6360 dBu ;
//   gain de 29,6 dB : +5,9640 dBu à vide en sortie de l'entrée micro ;
//   sortie de 100 Ω sur l'entrée d'ampli de 20 kΩ : 20 log(20000 / 20100) = -0,0433 dB : +5,9207 dBu ;
//   gain de l'ampli, 32 dB : +37,9207 dBu à vide (sous le maximum de +38,2 dBu) ;
//   sortie de 0,04 Ω sur l'enceinte de 8 Ω : 20 log(8 / 8,04) = -0,0433 dB : +37,8774 dBu.
const VOICE_CREST_DB = 14;
const voiceMicPeak =
  20 * Math.log10(0.00185 / 0.775) +
  (84 + VOICE_CREST_DB + 20 * Math.log10(1 / 0.05) - 94) +
  divider(2000, 300);
const voiceInputOut = (gainDb: number): number => voiceMicPeak + gainDb + divider(20000, 100);
const voiceSpeaker = (gainDb: number, attenuationDb = 0): number =>
  voiceInputOut(gainDb) + attenuationDb + 32 + divider(8, 0.04);

// Voie 2, la guitare.
//   guitare passive, niveau moyen : -20 dBu moyen à vide, facteur de crête 10 dB : crête de -10 dBu ;
//   boîte de direct 10:1 chargée par 2 kΩ : 10² × 2000 = 200 kΩ vus par la guitare de 10 kΩ :
//   20 log(200000 / 210000) = -0,4238 dB : -10,4238 dBu à l'entrée de la boîte ;
//   transformateur 10:1 : -20 dB : -30,4238 dBu à l'entrée micro ;
//   gain de 36,4 dB : +5,9762 dBu à vide ; chargée par l'ampli : +5,9329 dBu ;
//   + 32 dB, puis -0,0433 dB : +37,8896 dBu sur l'enceinte.
const GUITAR_CREST_DB = 10;
const guitarDiInPeak = -20 + GUITAR_CREST_DB + divider(100 * 2000, 10000);
const guitarInputInPeak = guitarDiInPeak - 20;
const guitarInputOut = guitarInputInPeak + 36.4 + divider(20000, 100);
const guitarSpeaker = guitarInputOut + 32 + divider(8, 0.04);

describe('calcul à la main : repères du contrat (partie 7.5)', () => {
  it('les formules retrouvent les valeurs posées dans les commentaires', () => {
    expect(voiceMicPeak).toBeCloseTo(-23.636, 3);
    expect(voiceInputOut(29.6)).toBeCloseTo(5.9207, 3);
    expect(voiceSpeaker(29.6)).toBeCloseTo(37.8774, 3);
    expect(guitarInputInPeak).toBeCloseTo(-30.4238, 3);
    expect(guitarSpeaker).toBeCloseTo(37.8896, 3);
    // « moins 0,043 dB (charge de 20 kΩ sur 100 Ω), plus 32 dB, moins 0,043 dB (8 Ω sur 0,04 Ω) ».
    expect(divider(20000, 100)).toBeCloseTo(-0.043, 3);
    expect(divider(8, 0.04)).toBeCloseTo(-0.043, 3);
  });
});

// ---------------------------------------------------------------------------------------------
// La chaîne
// ---------------------------------------------------------------------------------------------

describe('chaîne du critère d’acceptation', () => {
  it('se construit par dix-neuf actions sur le catalogue réel, sans aucun refus', () => {
    const document = chain();
    expect(document.plan).toBe('small-venue');
    expect(document.seq).toBe(16);
    expect(document.installation.devices.map((device) => `${device.id}:${device.def}`)).toEqual([
      'd1:mic-dynamic-vocal',
      'd3:input-mic',
      'd5:electric-guitar-passive',
      'd6:di-passive',
      'd8:input-mic',
      'd10:amp-2ch',
      'd13:speaker-passive',
      'd14:speaker-passive',
    ]);
    expect(
      document.installation.cables.map((item) => `${item.id}:${item.def}:${item.lengthM}`),
    ).toEqual([
      'c4:xlr3-mf:10',
      'c7:jack635-ts:1.5',
      'c9:xlr3-mf:10',
      'c11:xlr3-mf:2.5',
      'c12:xlr3-mf:1',
      'c15:speakon-nl4:10',
      'c16:speakon-nl4:10',
    ]);
    expect(document.installation.placements).toEqual([
      { source: 's2', microphone: 'd1', distanceM: 0.05 },
    ]);
  });

  it('le document est accepté par validateDocument, avant et après un passage par JSON', () => {
    const document = chain();
    expect(validateDocument(catalog, document).ok).toBe(true);
    expect(
      validateDocument(catalog, JSON.parse(JSON.stringify(document)) as ProjectDocument).ok,
    ).toBe(true);
  });

  it('voie de la voix : niveaux crête à chaque point, à 0,001 dB près', () => {
    const state = stateOf(chain());
    expectLevel(portOf(state, 'd1', 'out').peak, voiceMicPeak, 'sortie du micro, chargée');
    expectLevel(portOf(state, 'd3', 'in').peak, voiceMicPeak, 'entrée micro 1');
    expectLevel(portOf(state, 'd3', 'out').peak, voiceInputOut(29.6), 'sortie de l’entrée micro 1');
    expectLevel(portOf(state, 'd10', 'in-1').peak, voiceInputOut(29.6), 'entrée 1 de l’ampli');
    expectLevel(
      portOf(state, 'd10', 'out-1').peak,
      voiceSpeaker(29.6),
      'sortie 1 de l’ampli, chargée',
    );
    expectLevel(portOf(state, 'd13', 'in').peak, voiceSpeaker(29.6), 'enceinte 1');
  });

  it('voie de la voix : le niveau moyen est 14 dB sous la crête', () => {
    const state = stateOf(chain());
    expectLevel(
      portOf(state, 'd13', 'in').mean,
      voiceSpeaker(29.6) - VOICE_CREST_DB,
      'enceinte 1, niveau moyen',
    );
    expectLevel(
      portOf(state, 'd3', 'in').mean,
      voiceMicPeak - VOICE_CREST_DB,
      'entrée micro 1, niveau moyen',
    );
  });

  it('voie de la guitare : niveaux crête à chaque point, à 0,001 dB près', () => {
    const state = stateOf(chain());
    expectLevel(portOf(state, 'd5', 'out').peak, guitarDiInPeak, 'sortie de la guitare, chargée');
    expectLevel(portOf(state, 'd6', 'in').peak, guitarDiInPeak, 'entrée de la boîte de direct');
    expectLevel(portOf(state, 'd6', 'out').peak, guitarInputInPeak, 'sortie de la boîte de direct');
    expectLevel(portOf(state, 'd8', 'in').peak, guitarInputInPeak, 'entrée micro 2');
    expectLevel(portOf(state, 'd8', 'out').peak, guitarInputOut, 'sortie de l’entrée micro 2');
    expectLevel(portOf(state, 'd10', 'out-2').peak, guitarSpeaker, 'sortie 2 de l’ampli, chargée');
    expectLevel(portOf(state, 'd14', 'in').peak, guitarSpeaker, 'enceinte 2');
    expectLevel(
      portOf(state, 'd14', 'in').mean,
      guitarSpeaker - GUITAR_CREST_DB,
      'enceinte 2, niveau moyen',
    );
  });

  it('repère du contrat : crête de l’enceinte = crête en sortie de l’entrée micro - 0,043 + 32 - 0,043 dB', () => {
    const state = stateOf(chain());
    // Crête à vide en sortie de l'entrée micro : niveau lu sur le port, chargé, plus 0,043 dB.
    const unloaded = (portOf(state, 'd3', 'out').peak ?? Number.NaN) - divider(20000, 100);
    expectLevel(portOf(state, 'd13', 'in').peak, unloaded - 0.0433 + 32 - 0.0433, 'enceinte 1');
  });

  it('aucun défaut, aucun avertissement', () => {
    const state = stateOf(chain());
    expect(state.faults).toEqual([]);
    for (const item of state.ports) {
      expect(item.faults, `${item.device}.${item.port}`).toEqual([]);
      expect(item.warnings, `${item.device}.${item.port}`).toEqual([]);
    }
  });

  it('état « ok » sur les deux enceintes, signal venu de la voix et de la guitare', () => {
    const state = stateOf(chain());
    expect(portOf(state, 'd13', 'in').status).toBe('ok');
    expect(portOf(state, 'd14', 'in').status).toBe('ok');
    expect(portOf(state, 'd13', 'in').signals.map((signal) => signal.origin)).toEqual(['s2']);
    expect(portOf(state, 'd14', 'in').signals.map((signal) => signal.origin)).toEqual(['d5']);
    expect(portOf(state, 'd13', 'in').signals[0]?.amplified).toBe(true);
    expect(portOf(state, 'd13', 'in').unit).toBe('dBu');
  });

  it('aucun port de la chaîne n’est « trop faible », écrêté ou coupé', () => {
    const state = stateOf(chain());
    for (const item of state.ports) {
      expect(['ok', 'absent'], `${item.device}.${item.port}`).toContain(item.status);
    }
  });

  // Gain de 33 dB : -23,6360 + 33 = +9,3640 dBu à vide, +9,3207 dBu chargée ; + 32 dB : +41,32 dBu,
  // au-dessus du niveau maximal de la sortie de l'ampli (+38,2 dBu).
  it('gain de la première entrée porté à 33 dB : la sortie « out-1 » de l’ampli est « clipping »', () => {
    const state = stateOf(chain([{ type: 'set-param', device: 'd3', param: 'gain', value: 33 }]));
    expect(voiceInputOut(33) + 32).toBeGreaterThan(38.2);
    expect(portOf(state, 'd10', 'out-1').status).toBe('clipping');
    // L'autre voie n'est pas touchée.
    expect(portOf(state, 'd10', 'out-2').status).toBe('ok');
    expectLevel(portOf(state, 'd14', 'in').peak, guitarSpeaker, 'enceinte 2');
  });
});

// ---------------------------------------------------------------------------------------------
// Erreurs et avertissements plausibles (L2-hypotheses.md, partie 11), câblés avec le catalogue
// ---------------------------------------------------------------------------------------------

describe('erreurs plausibles et avertissements câblés avec le catalogue réel', () => {
  // Gain de 32,6 dB : -23,6360 + 32,6 = +8,9640 dBu à vide en sortie de l'entrée micro (dans la
  // fenêtre cible, sous +9 dBu) ; +8,9207 dBu chargée ; + 32 dB : +40,92 dBu, l'ampli écrête.
  // Atténuateur à -3 dB : +37,92 dBu à vide, sous +38,2 dBu : plus d'écrêtage.
  it('signal à +9 dBu en sortie de l’entrée micro : l’ampli écrête ; l’atténuateur à -3 dB suffit', () => {
    const hot = chain([{ type: 'set-param', device: 'd3', param: 'gain', value: 32.6 }]);
    const state = stateOf(hot);
    expect(portOf(state, 'd3', 'out').warnings).toEqual([]);
    expect(portOf(state, 'd10', 'out-1').status).toBe('clipping');
    const tamed = stateOf(
      run(hot, [{ type: 'set-param', device: 'd10', param: 'attenuation-1', value: -3 }]),
    );
    expect(portOf(tamed, 'd10', 'out-1').status).toBe('ok');
    expectLevel(
      portOf(tamed, 'd13', 'in').peak,
      voiceSpeaker(32.6, -3),
      'enceinte 1, atténuateur à -3 dB',
    );
  });

  // Ordinateur, volume fort : -6 dBu moyen à vide, facteur de crête 10 dB : crête de +4 dBu, 10 Ω.
  //   sur l'entrée grand public de 10 kΩ : 20 log(10000 / 10010) = -0,0087 dB : +3,9913 dBu ;
  //   gain nul : +3,9913 dBu à vide ; chargée par l'ampli : +3,9480 dBu ;
  //   + 32 dB, puis -0,0433 dB : +35,9047 dBu sur l'enceinte.
  const computerSpeaker =
    -6 + 10 + divider(10000, 10) + divider(20000, 100) + 32 + divider(8, 0.04);

  function computerRig(cableDef: string, input: string, lengthM: number): ProjectDocument {
    return run(createDocument(catalog, 'small-venue'), [
      { type: 'add-device', def: 'computer', at: at(7, 10.5) },
      { type: 'set-param', device: 'd1', param: 'volume', value: 'high' },
      { type: 'add-device', def: 'input-consumer', at: at(7.5, 10.5) },
      cable(cableDef, lengthM, ['d1', 'out'], ['d2', input]),
      { type: 'add-device', def: 'amp-2ch', at: at(8, 11) },
      cable('xlr3-mf', 1, ['d2', 'out'], ['d4', 'in-1']),
      { type: 'add-device', def: 'speaker-passive', at: at(4, 4) },
      cable('speakon-nl4', 10, ['d4', 'out-1'], ['d6', 'in']),
    ]);
  }

  it.each([
    ['mini-jack', 'minijack35', 'in-minijack', 0.6],
    ['mini-jack vers RCA', 'minijack35-rca', 'in-rca', 0.9],
  ])(
    'ordinateur sur l’entrée grand public, câble %s : +35,90 dBu sur l’enceinte, sans défaut',
    (_what, cableDef, input, lengthM) => {
      const state = stateOf(computerRig(cableDef, input, lengthM));
      expect(computerSpeaker).toBeCloseTo(35.9047, 3);
      expectLevel(portOf(state, 'd2', input).peak, 4 + divider(10000, 10), 'entrée grand public');
      expectLevel(portOf(state, 'd6', 'in').peak, computerSpeaker, 'enceinte');
      expect(state.faults).toEqual([]);
      expect(portOf(state, 'd6', 'in').status).toBe('ok');
      // La sortie de l'ordinateur et l'entrée qu'elle alimente ne sont jamais « trop faibles ».
      expect(portOf(state, 'd1', 'out').status).toBe('ok');
      expect(portOf(state, 'd2', input).status).toBe('ok');
    },
  );

  // Guitare passive de 10 kΩ branchée directement sur une entrée micro de 2 kΩ, par l'adaptateur
  // jack vers XLR mâle : la charge vaut 0,2 fois l'impédance de la source.
  //   crête : -10 + 20 log(2000 / 12000) = -10 - 15,563 = -25,563 dBu.
  it('guitare directement sur une entrée micro : « niveau inadapté » et défaut d’impédance, sans avertissement', () => {
    const document = run(createDocument(catalog, 'small-venue'), [
      { type: 'add-device', def: 'electric-guitar-passive', at: at(10, 2) },
      { type: 'add-device', def: 'input-mic', at: at(10, 3) },
      cable('jack635-trs-xlr3m', 1.5, ['d1', 'out'], ['d2', 'in']),
    ]);
    const state = stateOf(document);
    expectLevel(portOf(state, 'd2', 'in').peak, -10 + divider(2000, 10000), 'entrée micro');
    expect(portOf(state, 'd2', 'in').faults).toEqual(['level-mismatch', 'impedance']);
    expect(portOf(state, 'd1', 'out').faults).toContain('impedance');
    expect(portOf(state, 'd1', 'out').warnings).not.toContain('loaded-source');
    expect(portOf(state, 'd2', 'in').warnings).not.toContain('loaded-source');
  });

  // Micro de 300 Ω sur le splitter passif, ses deux sorties sur deux entrées micro de 2 kΩ : charge
  // de 1 kΩ, soit 3,33 fois l'impédance du micro (entre 1 et 5).
  //   crête : -22,4220 + 20 log(1000 / 1300) = -22,4220 - 2,2789 = -24,7009 dBu.
  it('micro sur un splitter passif et deux entrées : avertissement « source chargée », pas de défaut', () => {
    const document = run(createDocument(catalog, 'small-venue'), [
      { type: 'add-device', def: 'mic-dynamic-vocal', at: at(8, 2.5) },
      { type: 'add-source', profile: 'sung-voice', effort: 'high', at: at(8, 2) },
      { type: 'aim-microphone', microphone: 'd1', source: 's2', distanceM: 0.05 },
      { type: 'add-device', def: 'splitter-passive', at: at(8, 3) },
      { type: 'add-device', def: 'input-mic', at: at(7.5, 3.5) },
      { type: 'add-device', def: 'input-mic', at: at(8.5, 3.5) },
      cable('xlr3-mf', 1, ['d1', 'out'], ['d3', 'in']),
      cable('xlr3-mf', 1, ['d3', 'direct'], ['d4', 'in']),
      cable('xlr3-mf', 1, ['d3', 'iso'], ['d5', 'in']),
    ]);
    const state = stateOf(document);
    const expected = voiceMicPeak - divider(2000, 300) + divider(1000, 300);
    expect(expected).toBeCloseTo(-24.7009, 3);
    expectLevel(portOf(state, 'd4', 'in').peak, expected, 'entrée micro, sortie directe');
    expectLevel(portOf(state, 'd5', 'in').peak, expected, 'entrée micro, sortie isolée');
    expect(state.faults).toEqual([]);
    for (const [device, portId] of [
      ['d1', 'out'],
      ['d4', 'in'],
      ['d5', 'in'],
    ] as const) {
      expect(portOf(state, device, portId).warnings, `${device}.${portId}`).toContain(
        'loaded-source',
      );
    }
  });

  it('câble trop court pour la distance : refus « cable-too-short », sur le catalogue réel', () => {
    const before = run(createDocument(catalog, 'small-venue'), CHAIN.slice(0, 4));
    // d1 en (8 ; 2,5), d3 en (7 ; 10,5) : 8,06 m ; le XLR de 5 m est trop court.
    const result = applyAction(catalog, before, cable('xlr3-mf', 5, ['d1', 'out'], ['d3', 'in']));
    expect(result.ok).toBe(false);
    expect(result.ok ? null : result.code).toBe('cable-too-short');
    // Contrat, partie 8, point 8 : le message donne le libellé du modèle et la longueur, « Câble XLR
    // 3 points de 5 m », sans identifiant interne.
    const message = result.ok ? '' : result.message;
    expect(message).toContain('Câble XLR 3 points de 5 m');
    expect(message).not.toMatch(/xlr3-mf|\bd[13]\b/);
  });

  // Contrat, partie 8, point 7 : une longueur doit figurer dans la liste du modèle. Le XLR existe
  // en 1 ; 2,5 ; 5 ; 10 ; 15 ; 20 et 30 m (partie 7.2) : pas en 9 m, même si 9 m suffiraient.
  it('longueur absente de la liste du modèle : refus « invalid-value », sur le catalogue réel', () => {
    const before = run(createDocument(catalog, 'small-venue'), CHAIN.slice(0, 4));
    const result = applyAction(catalog, before, cable('xlr3-mf', 9, ['d1', 'out'], ['d3', 'in']));
    expect(result.ok).toBe(false);
    expect(result.ok ? null : result.code).toBe('invalid-value');
    // Témoin : la longueur de 10 m, dans la liste, est acceptée.
    expect(applyAction(catalog, before, cable('xlr3-mf', 10, ['d1', 'out'], ['d3', 'in'])).ok).toBe(
      true,
    );
  });

  // Contrat, partie 8, point 1 : l'entrée de l'enceinte active (10 kΩ) est aussi l'entrée du chemin
  // passif vers son renvoi ; son impédance se met en parallèle avec la charge ramenée par le chemin.
  //   crête à vide en sortie de l'entrée micro, gain de 29,6 dB : +5,9640 dBu, sous 100 Ω ;
  //   une enceinte : 20 log(10000 / 10100) = -0,0864 dB : +5,8776 dBu ;
  //   deux enceintes chaînées par le renvoi : 10 kΩ en parallèle avec 10 kΩ = 5 kΩ ;
  //   20 log(5000 / 5100) = -0,1720 dB : +5,7920 dBu sur les deux entrées et sur le renvoi.
  describe('enceintes actives chaînées par le renvoi', () => {
    const unloaded = voiceMicPeak + 29.6;
    const FRONT: Action[] = [
      ...CHAIN.slice(0, 6),
      { type: 'add-device', def: 'speaker-active', at: at(4, 4) },
      cable('xlr3-mf', 10, ['d3', 'out'], ['d5', 'in']),
    ];
    const SECOND: Action[] = [
      { type: 'add-device', def: 'speaker-active', at: at(12, 4) },
      cable('xlr3-mf', 10, ['d5', 'thru'], ['d7', 'in']),
    ];

    it('une enceinte active seule : la sortie voit 10 kΩ', () => {
      const state = stateOf(run(createDocument(catalog, 'small-venue'), FRONT));
      expect(unloaded + divider(10000, 100)).toBeCloseTo(5.8776, 3);
      expect(portOf(state, 'd3', 'out').loadOhm).toBeCloseTo(10000, 6);
      expectLevel(portOf(state, 'd3', 'out').peak, unloaded + divider(10000, 100), 'sortie');
      expectLevel(portOf(state, 'd5', 'in').peak, unloaded + divider(10000, 100), 'enceinte');
      expect(portOf(state, 'd5', 'in').status).toBe('ok');
      expect(state.faults).toEqual([]);
    });

    it('deux enceintes actives chaînées : la sortie voit 5 kΩ, sans défaut ni avertissement', () => {
      const state = stateOf(run(createDocument(catalog, 'small-venue'), [...FRONT, ...SECOND]));
      const expected = unloaded + divider(5000, 100);
      expect(expected).toBeCloseTo(5.792, 3);
      expect(portOf(state, 'd3', 'out').loadOhm).toBeCloseTo(5000, 6);
      expectLevel(portOf(state, 'd3', 'out').peak, expected, 'sortie de l’entrée micro');
      expectLevel(portOf(state, 'd5', 'in').peak, expected, 'première enceinte');
      expectLevel(portOf(state, 'd5', 'thru').peak, expected, 'renvoi de la première enceinte');
      expectLevel(portOf(state, 'd7', 'in').peak, expected, 'seconde enceinte');
      expect(portOf(state, 'd5', 'in').status).toBe('ok');
      expect(portOf(state, 'd7', 'in').status).toBe('ok');
      expect(state.faults).toEqual([]);
      for (const item of state.ports) {
        expect(item.faults, `${item.device}.${item.port}`).toEqual([]);
        expect(item.warnings, `${item.device}.${item.port}`).toEqual([]);
      }
    });
  });

  it('enceinte sur une sortie ligne : refus mécanique, le speakON n’entre pas dans une embase XLR', () => {
    const before = run(createDocument(catalog, 'small-venue'), [
      { type: 'add-device', def: 'input-mic', at: at(8, 10.5) },
      { type: 'add-device', def: 'speaker-passive', at: at(8, 8) },
    ]);
    const result = applyAction(
      catalog,
      before,
      cable('speakon-nl4', 5, ['d1', 'out'], ['d2', 'in']),
    );
    expect(result.ok).toBe(false);
    expect(result.ok ? null : result.code).toBe('connector-mismatch');
  });
});
