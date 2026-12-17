// Tests d'acceptation du lot L1 : états des ports et avertissement « marge réduite » (contrat du
// lot L1, partie 2.5 ; PRD, section 6 ; réponses A, B, C et D d'Hervé, D-028).
//
//   absent   : aucun signal n'arrive au port ;
//   cut      : un signal existe en amont, mais un étage « mute » actif le coupe avant ce port ;
//   clipping : la crête atteint la limite du port (0 dBFS, maxLevel, maxSplDb d'une capsule) ;
//   low      : port « line » ou « digital » dont la crête, exprimée en dBFS, est sous -18 dBFS ;
//   ok       : tous les autres cas.
// Priorité : cut, puis clipping, puis low.
//
// Repère de calcul : source de 1 kΩ sur une entrée de 10 kΩ, perte de -0,8279 dB
// (20 log(10000 / 11000)).
import { describe, expect, it } from 'vitest';
import { evaluate } from '@labo-sono/engine';
import type { Catalog, Installation, InstallationState, PortStatus } from '@labo-sono/engine';
import {
  BNC,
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
  placement,
  portOf,
  preamp,
  signalOf,
} from './support/l1-fixtures';

// Profil de test : -6 dBu (faible), +4 dBu (moyen), +14 dBu (fort), sans facteur de crête.
const TONE = electricProfile('tone', 4);
// Profil très fort : +20 dBu (faible), +30 dBu (moyen).
const HOT = electricProfile('hot', 30);

const CATALOG: Catalog = catalogOf(
  [
    electricSource({ id: 'line-source', profile: 'tone' }),
    electricSource({ id: 'hot-source', profile: 'hot' }),
    electricSource({ id: 'mic-level-source', profile: 'tone', signal: 'mic' }),
    electricSource({ id: 'instrument-source', profile: 'tone', signal: 'instrument' }),
    activeStage({ id: 'line-stage' }),
    activeStage({ id: 'mic-stage', signal: 'mic' }),
    activeStage({ id: 'instrument-stage', signal: 'instrument' }),
    // Entrée ligne professionnelle générique : écrêtage à +22 dBu (réponse D).
    activeStage({ id: 'pro-stage', inMaxLevelDbu: 22 }),
    // Sortie qui écrête à -10 dBu : valeur de test, choisie sous le seuil « trop faible ».
    activeStage({ id: 'weak-output-stage', outMaxLevelDbu: -10 }),
    preamp({ id: 'preamp', inSignal: 'line', inImpedanceOhm: 10000 }),
    preamp({ id: 'pro-preamp', inSignal: 'line', inImpedanceOhm: 10000, inMaxLevelDbu: 22 }),
    preamp({ id: 'limited-preamp', inSignal: 'line', inImpedanceOhm: 10000, outMaxLevelDbu: 22 }),
    adConverter('adc'),
    daConverter('dac'),
  ],
  [TONE, HOT],
);

// Source reliée à un appareil : « src » alimente « dut.in ».
function chain(
  sourceDef: string,
  dutDef: string,
  sourceParams: Record<string, string> = {},
  dutParams: Record<string, boolean | number> = {},
): Installation {
  return installationOf({
    devices: [device('src', sourceDef, sourceParams), device('dut', dutDef, dutParams)],
    cables: [link('c1', XLR, 'src.out', 'dut.in')],
  });
}

function statusOf(state: InstallationState, text: string): PortStatus {
  return portOf(state, text).status;
}

describe('état « absent »', () => {
  it("une entrée où rien n'est branché est absente, sans niveau ni signal", () => {
    const state = evaluate(CATALOG, installationOf({ devices: [device('dut', 'line-stage')] }));
    for (const text of ['dut.in', 'dut.out']) {
      const port = portOf(state, text);
      expect(port.status, text).toBe('absent');
      expect(port.signals, text).toEqual([]);
      expect(port.peak, text).toBeNull();
      expect(port.mean, text).toBeNull();
      expect(port.faults, text).toEqual([]);
      expect(port.warnings, text).toEqual([]);
      expect(port.phantom, text).toBe(false);
    }
  });

  it("un câble branché à une source muette (micro sans source acoustique) n'apporte aucun signal", () => {
    const catalog = catalogOf([
      microphone({ id: 'mic' }),
      activeStage({ id: 'mic-stage', signal: 'mic' }),
    ]);
    const state = evaluate(
      catalog,
      installationOf({
        devices: [device('mic-1', 'mic'), device('dut', 'mic-stage')],
        cables: [link('c1', XLR, 'mic-1.out', 'dut.in')],
      }),
    );
    expect(statusOf(state, 'mic-1.out')).toBe('absent');
    expect(statusOf(state, 'dut.in')).toBe('absent');
    expect(statusOf(state, 'dut.out')).toBe('absent');
  });
});

describe('état « ok »', () => {
  // Source +4 dBu, 1 kΩ, sur 10 kΩ : 4 - 0,8279 = +3,1721 dBu, soit -14,83 dBFS par l'alignement.
  // C'est dans la fenêtre cible analogique (0 à +9 dBu) : état correct, sans avertissement.
  it('une ligne à +3,17 dBu de crête est correcte, sans avertissement', () => {
    const state = evaluate(CATALOG, chain('line-source', 'line-stage'));
    for (const text of ['src.out', 'dut.in', 'dut.out']) {
      const port = portOf(state, text);
      expect(port.status, text).toBe('ok');
      expect(port.warnings, text).toEqual([]);
      expect(port.faults, text).toEqual([]);
    }
  });

  // Les ports « mic » et « instrument » ne sont jamais « trop faibles » (réponse C) : une source de
  // -6 dBu de nature micro ou instrument est correcte, alors que la même en ligne serait faible.
  it('un port micro ou instrument de niveau bas est correct, jamais « trop faible »', () => {
    const mic = evaluate(CATALOG, chain('mic-level-source', 'mic-stage', { effort: 'low' }));
    const instrument = evaluate(
      CATALOG,
      chain('instrument-source', 'instrument-stage', { effort: 'low' }),
    );
    for (const state of [mic, instrument]) {
      expectLevel(portOf(state, 'dut.in').peak, -6.8279, 'entrée');
      expect(statusOf(state, 'src.out')).toBe('ok');
      expect(statusOf(state, 'dut.in')).toBe('ok');
      expect(statusOf(state, 'dut.out')).toBe('ok');
    }
  });

  // Exemple du PRD : un micro à -51,77 dBu est un signal correct.
  it('un micro à -51,77 dBu est correct', () => {
    const catalog = catalogOf([microphone({ id: 'mic' })], [acousticProfile('voice', 94)]);
    const state = evaluate(
      catalog,
      installationOf({
        devices: [device('mic-1', 'mic')],
        acousticSources: [acousticSource('voice-1', 'voice')],
        placements: [placement('voice-1', 'mic-1', 1)],
      }),
    );
    expect(statusOf(state, 'mic-1.out')).toBe('ok');
    expect(portOf(state, 'mic-1.out').warnings).toEqual([]);
  });
});

describe('état « low » (réponse C)', () => {
  // Source à l'effort faible : -6 dBu à vide ; sur 10 kΩ : -6 - 0,8279 = -6,8279 dBu.
  // Par l'alignement : -6,8279 - 18 = -24,83 dBFS, sous le seuil de -18 dBFS (0 dBu).
  it('une ligne sous 0 dBu est « trop faible » après un chemin actif, pas à la sortie de la source', () => {
    const state = evaluate(CATALOG, chain('line-source', 'line-stage', { effort: 'low' }));
    expectLevel(portOf(state, 'dut.in').peak, -6.8279, 'entrée ligne');
    // Lot L2 (D-041, contrat du lot L2, partie 2.7) : « low » ne vaut que pour un signal qui a
    // traversé un chemin actif. La sortie de la source et l'entrée qu'elle alimente restent « ok » ;
    // la sortie de l'étage, au même niveau, est « low ».
    expect(statusOf(state, 'src.out')).toBe('ok');
    expect(statusOf(state, 'dut.in')).toBe('ok');
    expect(statusOf(state, 'dut.out')).toBe('low');
  });

  // Même source dans un convertisseur : -6,8279 - 18 = -24,8279 dBFS, sous -18 dBFS.
  it('un port numérique dont la crête est sous -18 dBFS est « trop faible »', () => {
    const state = evaluate(CATALOG, chain('line-source', 'adc', { effort: 'low' }));
    expectLevel(portOf(state, 'dut.out').peak, -24.8279, 'sortie numérique');
    expect(statusOf(state, 'dut.out')).toBe('low');
  });

  // Un gain suffisant sort le signal de l'état « trop faible ».
  //   entrée : -6,8279 dBu ; gain +10 dB : +3,1721 dBu à la sortie, dans la fenêtre cible.
  it('après un gain de 10 dB, la sortie redevient correcte', () => {
    const state = evaluate(
      CATALOG,
      chain('line-source', 'preamp', { effort: 'low' }, { gain: 10 }),
    );
    // Lot L2 (D-041, contrat du lot L2, partie 2.7) : l'entrée alimentée par la source n'est jamais
    // « low », son signal n'a traversé aucun chemin actif.
    expect(statusOf(state, 'dut.in')).toBe('ok');
    expectLevel(portOf(state, 'dut.out').peak, 3.1721, 'sortie après le gain');
    expect(statusOf(state, 'dut.out')).toBe('ok');
  });

  // Le jugement porte sur la crête, pas sur le niveau moyen : moyen -10 dBu, crête +4 dBu à vide.
  //   sur 10 kΩ : crête +3,1721 dBu (correcte), moyen -10,8279 dBu.
  it('le seuil se juge sur la crête : un niveau moyen bas ne suffit pas', () => {
    const catalog = catalogOf(
      [electricSource({ id: 'music-source', profile: 'music' }), activeStage({ id: 'line-stage' })],
      [electricProfile('music', -10, 14)],
    );
    const state = evaluate(catalog, chain('music-source', 'line-stage'));
    expectLevel(portOf(state, 'dut.in').mean, -10.8279, 'niveau moyen');
    expect(statusOf(state, 'dut.in')).toBe('ok');
  });
});

describe('état « clipping »', () => {
  // Écrêtage analogique à maxLevel (réponse D : +22 dBu sur une entrée ligne professionnelle).
  //   source +30 dBu à vide, 1 kΩ, sur 10 kΩ : 30 - 0,8279 = +29,1721 dBu sur le réseau
  //   l'entrée écrête : crête bornée à +22 dBu, port en saturation
  it("une crête au-dessus du maxLevel d'une entrée y est bornée : le port sature", () => {
    const state = evaluate(CATALOG, chain('hot-source', 'pro-stage'));
    const input = portOf(state, 'dut.in');
    expect(input.status).toBe('clipping');
    expectLevel(input.peak, 22, 'crête bornée à maxLevel');
    expect(signalOf(input, 'src').clipped).toBe(true);
  });

  // Un port sans maxLevel n'écrête pas (contrat, partie 2.2) : la sortie de la source porte le
  // niveau du réseau, +29,1721 dBu, sans saturer.
  it("un port sans maxLevel n'écrête pas", () => {
    const state = evaluate(CATALOG, chain('hot-source', 'pro-stage'));
    const out = portOf(state, 'src.out');
    expectLevel(out.peak, 29.1721, 'sortie de la source');
    expect(out.status).not.toBe('clipping');
    expect(signalOf(out, 'src').clipped).toBe(false);
  });

  // En aval, le signal reste marqué « écrêté » et repart de la crête bornée : +22 dBu à vide.
  // La sortie de l'étage n'a pas de maxLevel : elle ne sature pas elle-même.
  it('en aval, le signal reste marqué écrêté et repart de la crête bornée', () => {
    const state = evaluate(CATALOG, chain('hot-source', 'pro-stage'));
    const out = portOf(state, 'dut.out');
    expectLevel(out.peak, 22, 'sortie en aval');
    expect(signalOf(out, 'src').clipped).toBe(true);
    expect(out.status).toBe('ok');
  });

  // Écrêtage d'une sortie : entrée +3,1721 dBu, gain de 30 dB, soit +33,1721 dBu ; la sortie
  // écrête à +22 dBu.
  it("une crête au-dessus du maxLevel d'une sortie y est bornée : le port sature", () => {
    const state = evaluate(CATALOG, chain('line-source', 'limited-preamp', {}, { gain: 30 }));
    expect(statusOf(state, 'dut.in')).toBe('ok');
    const out = portOf(state, 'dut.out');
    expect(out.status).toBe('clipping');
    expectLevel(out.peak, 22, 'crête bornée à maxLevel');
    expect(signalOf(out, 'src').clipped).toBe(true);
  });

  // Sous la limite, pas de saturation : gain de 10 dB, sortie à +13,1721 dBu, limite à +22 dBu.
  it('sous le maxLevel, le port ne sature pas', () => {
    const state = evaluate(CATALOG, chain('line-source', 'limited-preamp', {}, { gain: 10 }));
    const out = portOf(state, 'dut.out');
    expectLevel(out.peak, 13.1721, 'sortie sous la limite');
    expect(out.status).toBe('ok');
    expect(signalOf(out, 'src').clipped).toBe(false);
  });

  // Écrêtage numérique (cahier, cas 45, avec les valeurs de test) : source +30 dBu à l'effort
  // faible, soit +20 dBu à vide ; sur 10 kΩ : 20 - 0,8279 = +19,1721 dBu.
  //   niveau numérique correspondant : 19,1721 - 18 = +1,1721 dBFS, au-dessus de la pleine échelle
  //   le niveau est borné à 0 dBFS et le port sature
  it('au-delà de 0 dBFS, le niveau numérique est borné à 0 dBFS et le port sature', () => {
    const state = evaluate(CATALOG, chain('hot-source', 'adc', { effort: 'low' }));
    expectLevel(portOf(state, 'dut.in').peak, 19.1721, 'entrée analogique');
    const out = portOf(state, 'dut.out');
    expect(out.unit).toBe('dBFS');
    expect(out.status).toBe('clipping');
    expectLevel(out.peak, 0, 'crête bornée à 0 dBFS');
    expect(out.peak).toBeLessThanOrEqual(0);
    expect(signalOf(out, 'src').clipped).toBe(true);
  });

  // Capsule : au-delà de maxSplDb, la crête est bornée et le port du micro sature.
  //   source 140 dB SPL à 1 m ; micro de 10 mV/Pa, maxSplDb = 130 dB SPL
  //   niveau borné : p = 10^((130 - 94) / 20) = 63,0957 Pa ; e = 10 mV/Pa × 63,0957 Pa = 0,630957 V
  //   20 log(0,630957 / 0,775) = 20 × log10(0,814138) = 20 × -0,089302 = -1,7860 dBu
  //   (sans la limite, 140 dB SPL donnerait +8,2140 dBu)
  it("au-delà du maxSplDb d'une capsule, la crête est bornée et le micro sature", () => {
    const catalog = catalogOf(
      [microphone({ id: 'limited-mic', sensitivityMvPa: 10, maxSplDb: 130 })],
      [acousticProfile('loud', 140)],
    );
    const state = evaluate(
      catalog,
      installationOf({
        devices: [device('mic-1', 'limited-mic')],
        acousticSources: [acousticSource('drum', 'loud')],
        placements: [placement('drum', 'mic-1', 1)],
      }),
    );
    const clipped = portOf(state, 'mic-1.out');
    expect(clipped.status).toBe('clipping');
    expectLevel(clipped.peak, -1.786, 'crête bornée à 130 dB SPL');
    expect(signalOf(clipped, 'drum').clipped).toBe(true);
  });

  // Même micro, source de 114 dB SPL : sous la limite de 130 dB SPL.
  //   p = 10 Pa ; e = 0,1 V ; 20 log(0,1 / 0,775) = 20 × -0,889302 = -17,7860 dBu
  it('sous le maxSplDb, le micro ne sature pas', () => {
    const catalog = catalogOf(
      [microphone({ id: 'limited-mic', sensitivityMvPa: 10, maxSplDb: 130 })],
      [acousticProfile('moderate', 114)],
    );
    const state = evaluate(
      catalog,
      installationOf({
        devices: [device('mic-1', 'limited-mic')],
        acousticSources: [acousticSource('drum', 'moderate')],
        placements: [placement('drum', 'mic-1', 1)],
      }),
    );
    const out = portOf(state, 'mic-1.out');
    expectLevel(out.peak, -17.786, 'niveau sous la limite');
    expect(out.status).toBe('ok');
    expect(signalOf(out, 'drum').clipped).toBe(false);
  });

  // Un micro sans maxSplDb n'est pas limité : 140 dB SPL avec 10 mV/Pa.
  //   p = 10^(46 / 20) = 199,526 Pa ; e = 1,99526 V ; 20 log(1,99526 / 0,775) = +8,2140 dBu
  it("un micro sans maxSplDb n'est pas limité", () => {
    const catalog = catalogOf(
      [microphone({ id: 'free-mic', sensitivityMvPa: 10 })],
      [acousticProfile('loud', 140)],
    );
    const state = evaluate(
      catalog,
      installationOf({
        devices: [device('mic-1', 'free-mic')],
        acousticSources: [acousticSource('drum', 'loud')],
        placements: [placement('drum', 'mic-1', 1)],
      }),
    );
    const out = portOf(state, 'mic-1.out');
    expectLevel(out.peak, 8.214, 'niveau sans limite');
    expect(out.status).toBe('ok');
  });
});

describe('écrêtage : précisions de la partie 7, point 9', () => {
  // Profils avec un facteur de crête de 12 dB.
  //   « hot-crest »  : moyen +10, +20, +30 dBu selon l'effort ; crête +22, +32, +42 dBu
  //   « tone-crest » : moyen -6, +4, +14 dBu ; crête +6, +16, +26 dBu
  // Profil « warm » : +14, +24, +34 dBu, sans facteur de crête.
  const CREST_CATALOG: Catalog = catalogOf(
    [
      electricSource({ id: 'hot-crest-source', profile: 'hot-crest' }),
      electricSource({ id: 'tone-crest-source', profile: 'tone-crest' }),
      electricSource({ id: 'warm-source', profile: 'warm' }),
      electricSource({ id: 'line-source', profile: 'tone' }),
      activeStage({ id: 'pro-stage', inMaxLevelDbu: 22 }),
      // Entrée de 1 kΩ qui écrête à +22 dBu : valeurs de test.
      activeStage({ id: 'pro-stage-1k', impedanceOhm: 1000, inMaxLevelDbu: 22 }),
      // Entrée de 400 Ω, sans limite : valeur de test, pour charger nettement une sortie de 100 Ω.
      activeStage({ id: 'low-z-stage', impedanceOhm: 400 }),
      preamp({ id: 'limited-preamp', inSignal: 'line', inImpedanceOhm: 10000, outMaxLevelDbu: 22 }),
      adConverter('adc'),
      microphone({ id: 'limited-mic', sensitivityMvPa: 10, maxSplDb: 130 }),
    ],
    [
      electricProfile('hot-crest', 20, 12),
      electricProfile('tone-crest', 4, 12),
      electricProfile('warm', 24),
      TONE,
      acousticProfile('loud-crest', 125, 10),
    ],
  );

  // Le maxLevel d'une entrée se compare au niveau présent sur le réseau, pas au niveau à vide de
  // la source.
  //   source +24 dBu à vide, 1 kΩ, sur une entrée de 1 kΩ : 24 - 6,0206 = +17,9794 dBu
  //   le niveau à vide (+24 dBu) dépasse la limite de +22 dBu, le niveau du réseau non : pas
  //   d'écrêtage
  it("entrée : la limite s'applique au niveau du réseau, pas au niveau à vide de la source", () => {
    const state = evaluate(CREST_CATALOG, chain('warm-source', 'pro-stage-1k'));
    const input = portOf(state, 'dut.in');
    expectLevel(input.peak, 17.9794, 'niveau du réseau');
    expect(input.status).not.toBe('clipping');
    expect(signalOf(input, 'src').clipped).toBe(false);
    expectLevel(portOf(state, 'dut.out').peak, 17.9794, 'sortie, gain unité');
  });

  // Même chaîne à l'effort fort : +34 dBu à vide, soit 34 - 6,0206 = +27,9794 dBu sur le réseau.
  // L'entrée écrête à +22 dBu.
  it('entrée : au-dessus de la limite sur le réseau, la crête est bornée à +22 dBu', () => {
    const state = evaluate(CREST_CATALOG, chain('warm-source', 'pro-stage-1k', { effort: 'high' }));
    const input = portOf(state, 'dut.in');
    expect(input.status).toBe('clipping');
    expectLevel(input.peak, 22, 'crête bornée');
    expect(signalOf(input, 'src').clipped).toBe(true);
  });

  // Crête et niveau moyen sont bornés à la même limite.
  //   effort moyen : moyen 20 - 0,8279 = +19,1721 dBu, crête 32 - 0,8279 = +31,1721 dBu
  //   la crête est bornée à +22 dBu ; le niveau moyen, sous la limite, ne change pas
  it('entrée : la crête est bornée, le niveau moyen resté sous la limite ne change pas', () => {
    const state = evaluate(CREST_CATALOG, chain('hot-crest-source', 'pro-stage'));
    const input = portOf(state, 'dut.in');
    expect(input.status).toBe('clipping');
    expectLevel(input.peak, 22, 'crête bornée');
    expectLevel(input.mean, 19.1721, 'niveau moyen sous la limite');
    expectLevel(signalOf(input, 'src').mean, 19.1721, 'niveau moyen du signal');
  });

  //   effort fort : moyen 30 - 0,8279 = +29,1721 dBu, crête +41,1721 dBu
  //   les deux dépassent la limite : les deux valent +22 dBu
  it('entrée : un niveau moyen au-dessus de la limite y est borné lui aussi', () => {
    const state = evaluate(
      CREST_CATALOG,
      chain('hot-crest-source', 'pro-stage', { effort: 'high' }),
    );
    const input = portOf(state, 'dut.in');
    expectLevel(input.peak, 22, 'crête bornée');
    expectLevel(input.mean, 22, 'niveau moyen borné');
    // En aval (gain unité, sortie sans limite) : le signal repart des valeurs bornées.
    const out = portOf(state, 'dut.out');
    expectLevel(out.peak, 22, 'crête en aval');
    expectLevel(out.mean, 22, 'niveau moyen en aval');
    expect(signalOf(out, 'src').clipped).toBe(true);
  });

  // Le maxLevel d'une sortie borne son niveau à vide ; le pont diviseur s'applique ensuite.
  //   source +4 dBu, 1 kΩ, sur 10 kΩ : +3,1721 dBu ; gain de 30 dB : +33,1721 dBu à vide
  //   la sortie écrête : niveau à vide borné à +22 dBu
  //   sortie de 100 Ω sur une entrée de 400 Ω : 20 log(400 / 500) = 20 × log10(0,8) = -1,9382 dB
  //   niveau sur le réseau : 22 - 1,9382 = +20,0618 dBu
  //   (si la limite était appliquée au niveau chargé, on lirait +22 dBu : 33,1721 - 1,9382 = 31,23,
  //   borné à 22)
  it('sortie : la limite borne le niveau à vide, le pont diviseur vient après', () => {
    const state = evaluate(
      CREST_CATALOG,
      installationOf({
        devices: [
          device('src', 'line-source'),
          device('dut', 'limited-preamp', { gain: 30 }),
          device('next', 'low-z-stage'),
        ],
        cables: [link('c1', XLR, 'src.out', 'dut.in'), link('c2', XLR, 'dut.out', 'next.in')],
      }),
    );
    const out = portOf(state, 'dut.out');
    expect(out.status).toBe('clipping');
    expectLevel(out.peak, 20.0618, 'sortie écrêtée, chargée');
    expect(signalOf(out, 'src').clipped).toBe(true);
    // En aval : le signal garde sa marque, l'entrée (sans limite) ne sature pas elle-même.
    const next = portOf(state, 'next.in');
    expectLevel(next.peak, 20.0618, 'entrée en aval');
    expect(signalOf(next, 'src').clipped).toBe(true);
    expect(next.status).toBe('ok');
  });

  // Sortie : crête et niveau moyen bornés à la même limite (sortie à vide).
  //   profil « tone-crest » : moyen 4 - 0,8279 = +3,1721 dBu, crête +15,1721 dBu à l'entrée
  //   gain de 10 dB : moyen +13,1721 dBu, crête +25,1721 dBu ; crête bornée à +22, moyen inchangé
  //   gain de 20 dB : moyen +23,1721 dBu, crête +35,1721 dBu ; les deux bornés à +22 dBu
  it('sortie : crête bornée, niveau moyen borné seulement s’il dépasse la limite', () => {
    const at10 = portOf(
      evaluate(CREST_CATALOG, chain('tone-crest-source', 'limited-preamp', {}, { gain: 10 })),
      'dut.out',
    );
    expect(at10.status).toBe('clipping');
    expectLevel(at10.peak, 22, 'crête bornée, gain de 10 dB');
    expectLevel(at10.mean, 13.1721, 'niveau moyen sous la limite');
    const at20 = portOf(
      evaluate(CREST_CATALOG, chain('tone-crest-source', 'limited-preamp', {}, { gain: 20 })),
      'dut.out',
    );
    expectLevel(at20.peak, 22, 'crête bornée, gain de 20 dB');
    expectLevel(at20.mean, 22, 'niveau moyen borné');
  });

  // Numérique : même règle à 0 dBFS.
  //   « tone-crest » à l'effort fort : moyen 14 - 0,8279 = +13,1721 dBu, crête +25,1721 dBu
  //   en dBFS : moyen -4,8279, crête +7,1721 ; crête bornée à 0 dBFS, moyen inchangé
  //   « hot-crest » à l'effort moyen : moyen +19,1721 dBu, soit +1,1721 dBFS ; borné à 0 dBFS
  it('numérique : crête bornée à 0 dBFS, niveau moyen borné seulement s’il dépasse 0 dBFS', () => {
    const below = portOf(
      evaluate(CREST_CATALOG, chain('tone-crest-source', 'adc', { effort: 'high' })),
      'dut.out',
    );
    expect(below.status).toBe('clipping');
    expectLevel(below.peak, 0, 'crête bornée à 0 dBFS');
    expectLevel(below.mean, -4.8279, 'niveau moyen sous 0 dBFS');
    const above = portOf(evaluate(CREST_CATALOG, chain('hot-crest-source', 'adc')), 'dut.out');
    expectLevel(above.peak, 0, 'crête bornée à 0 dBFS');
    expectLevel(above.mean, 0, 'niveau moyen borné à 0 dBFS');
  });

  // Capsule : même règle à maxSplDb (130 dB SPL, micro de 10 mV/Pa).
  //   limite : p = 10^((130 - 94) / 20) = 63,0957 Pa ; 0,630957 V ; -1,7860 dBu
  //   effort moyen : moyen 125 dB SPL, crête 135 dB SPL
  //     moyen : p = 10^(31 / 20) = 35,4813 Pa ; e = 0,354813 V
  //             20 log(0,354813 / 0,775) = 20 × log10(0,457824) = 20 × -0,339302 = -6,7860 dBu
  //     crête bornée à 130 dB SPL : -1,7860 dBu
  //   effort fort : moyen 135 dB SPL, crête 145 dB SPL ; les deux bornés : -1,7860 dBu
  it('capsule : crête bornée à maxSplDb, niveau moyen borné seulement s’il le dépasse', () => {
    const rig = (effort: 'medium' | 'high'): Installation =>
      installationOf({
        devices: [device('mic-1', 'limited-mic')],
        acousticSources: [acousticSource('drum', 'loud-crest', effort)],
        placements: [placement('drum', 'mic-1', 1)],
      });
    const medium = portOf(evaluate(CREST_CATALOG, rig('medium')), 'mic-1.out');
    expect(medium.status).toBe('clipping');
    expectLevel(medium.peak, -1.786, 'crête bornée');
    expectLevel(medium.mean, -6.786, 'niveau moyen sous la limite');
    const high = portOf(evaluate(CREST_CATALOG, rig('high')), 'mic-1.out');
    expectLevel(high.peak, -1.786, 'crête bornée');
    expectLevel(high.mean, -1.786, 'niveau moyen borné');
  });
});

describe('état « cut »', () => {
  // Étage « mute » actif dans le préampli : le signal existe à l'entrée, il est coupé avant la
  // sortie et tout ce qui la suit.
  const muted = installationOf({
    devices: [
      device('src', 'line-source'),
      device('dut', 'preamp', { mute: true }),
      device('next', 'line-stage'),
    ],
    cables: [link('c1', XLR, 'src.out', 'dut.in'), link('c2', XLR, 'dut.out', 'next.in')],
  });

  it("un étage de coupure actif met la sortie et les ports en aval à l'état « cut »", () => {
    const state = evaluate(CATALOG, muted);
    expect(statusOf(state, 'dut.out')).toBe('cut');
    expect(statusOf(state, 'next.in')).toBe('cut');
    expect(statusOf(state, 'next.out')).toBe('cut');
  });

  // Partie 7, point 3 : un port « cut » ne porte aucun signal ni aucun niveau.
  it('un port « cut » ne porte ni signal ni niveau : signals vide, peak et mean nuls', () => {
    const state = evaluate(CATALOG, muted);
    for (const text of ['dut.out', 'next.in', 'next.out']) {
      const port = portOf(state, text);
      expect(port.status, text).toBe('cut');
      expect(port.signals, text).toEqual([]);
      expect(port.peak, text).toBeNull();
      expect(port.mean, text).toBeNull();
      expect(port.warnings, text).toEqual([]);
    }
    // L'unité du port reste celle de sa nature.
    expect(portOf(state, 'dut.out').unit).toBe('dBu');
  });

  it('en amont de la coupure, le signal est toujours là', () => {
    const state = evaluate(CATALOG, muted);
    expect(statusOf(state, 'src.out')).toBe('ok');
    expect(statusOf(state, 'dut.in')).toBe('ok');
    expectLevel(portOf(state, 'dut.in').peak, 3.1721, 'entrée avant la coupure');
  });

  it("sans coupure, les mêmes ports sont à l'état « ok »", () => {
    const open = installationOf({
      devices: [
        device('src', 'line-source'),
        device('dut', 'preamp'),
        device('next', 'line-stage'),
      ],
      cables: muted.cables,
    });
    const state = evaluate(CATALOG, open);
    expect(statusOf(state, 'dut.out')).toBe('ok');
    expect(statusOf(state, 'next.in')).toBe('ok');
  });

  it("« cut » se distingue d'« absent » : rien en amont donne « absent », même coupure active", () => {
    const state = evaluate(
      CATALOG,
      installationOf({ devices: [device('dut', 'preamp', { mute: true })] }),
    );
    expect(statusOf(state, 'dut.in')).toBe('absent');
    expect(statusOf(state, 'dut.out')).toBe('absent');
  });
});

describe('priorité entre états : cut, puis clipping, puis low', () => {
  // L'entrée sature (+29,17 dBu pour une limite de +22 dBu) et la coupure est active : la sortie
  // est « cut », pas « clipping ».
  it('« cut » passe avant « clipping »', () => {
    const state = evaluate(CATALOG, chain('hot-source', 'pro-preamp', {}, { mute: true }));
    expect(statusOf(state, 'dut.in')).toBe('clipping');
    expect(statusOf(state, 'dut.out')).toBe('cut');
  });

  // Le signal est faible à l'entrée (-6,83 dBu) et la coupure est active : la sortie est « cut »,
  // pas « low ».
  it('« cut » passe avant « low »', () => {
    const state = evaluate(
      CATALOG,
      chain('line-source', 'preamp', { effort: 'low' }, { mute: true }),
    );
    // Lot L2 (D-041, contrat du lot L2, partie 2.7) : l'entrée alimentée par la source est « ok ».
    expect(statusOf(state, 'dut.in')).toBe('ok');
    expect(statusOf(state, 'dut.out')).toBe('cut');
  });

  // Sortie ligne qui écrête à -10 dBu (valeur de test) : entrée +3,1721 dBu, gain unité.
  //   la crête est bornée à -10 dBu : c'est sous 0 dBu, donc la règle « low » s'applique aussi
  //   la priorité donne « clipping »
  it('« clipping » passe avant « low »', () => {
    const state = evaluate(CATALOG, chain('line-source', 'weak-output-stage'));
    const out = portOf(state, 'dut.out');
    expectLevel(out.peak, -10, 'crête bornée à -10 dBu');
    expect(out.status).toBe('clipping');
  });
});

describe('avertissement « marge réduite » (réponses A et B)', () => {
  // Numérique : au-dessus de -6 dBFS sans atteindre 0 dBFS.
  //   source à l'effort fort : +14 dBu à vide ; sur 10 kΩ : 14 - 0,8279 = +13,1721 dBu
  //   niveau numérique correspondant : 13,1721 - 18 = -4,8279 dBFS
  it('port numérique au-dessus de -6 dBFS sans écrêter : état correct, avec avertissement', () => {
    const state = evaluate(CATALOG, chain('line-source', 'adc', { effort: 'high' }));
    const out = portOf(state, 'dut.out');
    expectLevel(out.peak, -4.8279, 'crête numérique');
    expect(out.status).toBe('ok');
    expect(out.warnings).toEqual(['reduced-headroom']);
  });

  // Numérique, dans la fenêtre : +4 dBu à vide donne -14,8279 dBFS, sous -6 dBFS.
  it('port numérique dans la fenêtre cible : aucun avertissement', () => {
    const state = evaluate(CATALOG, chain('line-source', 'adc'));
    const out = portOf(state, 'dut.out');
    expect(out.status).toBe('ok');
    expect(out.warnings).toEqual([]);
  });

  // Analogique, port de nature « line » : au-dessus de +9 dBu sans écrêter (réponse A).
  //   +13,1721 dBu sur la sortie de la source et sur l'entrée de l'étage
  it('port analogique ligne au-dessus de +9 dBu sans écrêter : état correct, avec avertissement', () => {
    const state = evaluate(CATALOG, chain('line-source', 'line-stage', { effort: 'high' }));
    for (const text of ['src.out', 'dut.in', 'dut.out']) {
      const port = portOf(state, text);
      expectLevel(port.peak, 13.1721, text);
      expect(port.status, text).toBe('ok');
      expect(port.warnings, text).toEqual(['reduced-headroom']);
    }
  });

  // Les deux fenêtres diffèrent (D-028) : +13,17 dBu correspond à -4,83 dBFS ; mais +10 dBu
  // analogique (au-dessus de +9 dBu) correspond à -8 dBFS, sous -6 dBFS.
  //   source +4 dBu, gain de 7 dB dans le préampli : 3,1721 + 7 = +10,1721 dBu à vide, sortie
  //   reliée à un convertisseur de 10 kΩ : 10,1721 - 0,0864 = +10,0857 dBu, soit -7,9143 dBFS
  it('entre +9 dBu et +12 dBu : avertissement en analogique, pas en numérique', () => {
    const state = evaluate(
      CATALOG,
      installationOf({
        devices: [
          device('src', 'line-source'),
          device('pre', 'preamp', { gain: 7 }),
          device('ad', 'adc'),
        ],
        cables: [link('c1', XLR, 'src.out', 'pre.in'), link('c2', XLR, 'pre.out', 'ad.in')],
      }),
    );
    expectLevel(portOf(state, 'ad.in').peak, 10.0857, 'entrée analogique du convertisseur');
    expect(portOf(state, 'ad.in').warnings).toEqual(['reduced-headroom']);
    expectLevel(portOf(state, 'ad.out').peak, -7.9143, 'sortie numérique');
    expect(portOf(state, 'ad.out').warnings).toEqual([]);
  });

  // L'avertissement analogique ne concerne que les ports de nature « line » : un port micro ou
  // instrument à +13,17 dBu n'en porte pas.
  it("un port micro ou instrument au-dessus de +9 dBu ne porte pas d'avertissement", () => {
    const mic = evaluate(CATALOG, chain('mic-level-source', 'mic-stage', { effort: 'high' }));
    const instrument = evaluate(
      CATALOG,
      chain('instrument-source', 'instrument-stage', { effort: 'high' }),
    );
    for (const state of [mic, instrument]) {
      expectLevel(portOf(state, 'dut.in').peak, 13.1721, 'entrée');
      expect(portOf(state, 'src.out').warnings).toEqual([]);
      expect(portOf(state, 'dut.in').warnings).toEqual([]);
    }
  });

  // « Sans écrêter » : un port en saturation ne porte pas l'avertissement.
  it("un port en saturation ne porte pas l'avertissement", () => {
    const analog = evaluate(CATALOG, chain('hot-source', 'pro-stage'));
    expect(statusOf(analog, 'dut.in')).toBe('clipping');
    expect(portOf(analog, 'dut.in').warnings).toEqual([]);

    const digital = evaluate(CATALOG, chain('hot-source', 'adc', { effort: 'low' }));
    expect(statusOf(digital, 'dut.out')).toBe('clipping');
    expect(portOf(digital, 'dut.out').warnings).toEqual([]);
  });

  // Chaîne numérique vers analogique : -4,8279 dBFS correspond à +13,1721 dBu à la sortie du
  // convertisseur N/A (à vide) : avertissement dans les deux domaines.
  it("l'avertissement suit le signal d'un domaine à l'autre", () => {
    const state = evaluate(
      CATALOG,
      installationOf({
        devices: [
          device('src', 'line-source', { effort: 'high' }),
          device('ad', 'adc'),
          device('da', 'dac'),
        ],
        cables: [link('c1', XLR, 'src.out', 'ad.in'), link('c2', BNC, 'ad.out', 'da.in')],
      }),
    );
    expect(portOf(state, 'da.in').warnings).toEqual(['reduced-headroom']);
    expectLevel(portOf(state, 'da.out').peak, 13.1721, 'sortie analogique');
    expect(portOf(state, 'da.out').warnings).toEqual(['reduced-headroom']);
  });
});
