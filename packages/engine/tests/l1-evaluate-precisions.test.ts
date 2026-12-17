// Tests d'acceptation du lot L1 : comportements du contrat que les premiers tests ne prouvaient
// pas (première relecture du 14/12/2026 ; contrat du lot L1, parties 1.2, 2.4 à 2.6 et 7).
//
// Chaque bloc cite la phrase du contrat qu'il vérifie. Les appareils viennent de
// tests/support/l1-fixtures.ts : ce sont des données de test. Les valeurs attendues sont posées à
// la main, avec leurs unités.
//
// Repères de calcul :
//   source de 1 kΩ sur une entrée de 10 kΩ : 20 log(10000 / 11000) = -0,8279 dB
//   micro de 2 mV/Pa à 94 dB SPL (1 Pa)    : 20 log(0,002 / 0,775) = -51,7654 dBu
import { describe, expect, it } from 'vitest';
import { FAULT_CODES, evaluate } from '@labo-sono/engine';
import type {
  CableInstance,
  Catalog,
  EquipmentDef,
  Installation,
  InstallationState,
  PortRef,
} from '@labo-sono/engine';
import {
  BNC,
  SPEAKER_CABLE,
  XLR,
  XLR_CROSSED,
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
  loadOnly,
  microphone,
  passiveBox,
  passiveHub,
  placement,
  portOf,
  powerAmp,
  preamp,
  ref,
  signalOf,
  splitter,
} from './support/l1-fixtures';

function codesOf(state: InstallationState): string[] {
  return state.faults.map((fault) => fault.code);
}

function names(ports: PortRef[]): string[] {
  return ports.map((port) => `${port.device}.${port.port}`);
}

// ---------------------------------------------------------------------------------------------
// Alimentation fantôme
// ---------------------------------------------------------------------------------------------

// Contrat, partie 2.6 : « elle [...] suit les câbles symétriques dont les deux extrémités sont des
// XLR 3 points et les chemins passifs transparents, et s'arrête aux transformateurs et aux chemins
// actifs. » Un chemin passif qui n'est pas transparent ne figure pas dans ce que le 48 V suit : il
// ne le traverse pas, même sans transformateur.
describe('le 48 V ne traverse pas un chemin passif non transparent', () => {
  const CATALOG: Catalog = catalogOf(
    [
      microphone({ id: 'condenser', sensitivityMvPa: 10, phantom: 'required' }),
      // Boîtier passif sans étage, « transparent » absent.
      passiveBox({ id: 'box-plain' }),
      // Le même, « transparent » écrit à faux.
      passiveBox({ id: 'box-false', transparent: false }),
      // Le même, transparent : c'est un fil.
      passiveBox({ id: 'box-wire', transparent: true }),
      preamp({ id: 'preamp' }),
    ],
    [acousticProfile('voice', 94)],
  );

  function rig(box: string): Installation {
    return installationOf({
      devices: [
        device('cond-1', 'condenser'),
        device('box', box),
        device('pre', 'preamp', { phantom: true }),
      ],
      cables: [link('c1', XLR, 'cond-1.out', 'box.in'), link('c2', XLR, 'box.out', 'pre.in')],
      acousticSources: [acousticSource('voice-1', 'voice')],
      placements: [placement('voice-1', 'cond-1', 1)],
    });
  }

  it.each(['box-plain', 'box-false'])(
    '%s : le 48 V atteint la sortie du boîtier, pas son entrée ni le micro',
    (box) => {
      const state = evaluate(CATALOG, rig(box));
      expect(portOf(state, 'pre.in').phantom).toBe(true);
      expect(portOf(state, 'box.out').phantom).toBe(true);
      expect(portOf(state, 'box.in').phantom).toBe(false);
      expect(portOf(state, 'cond-1.out').phantom).toBe(false);
    },
  );

  it.each(['box-plain', 'box-false'])(
    '%s : le micro statique reste sans alimentation, il ne produit rien',
    (box) => {
      const state = evaluate(CATALOG, rig(box));
      expect(portOf(state, 'cond-1.out').faults).toContain('phantom-missing');
      expect(portOf(state, 'cond-1.out').signals).toEqual([]);
      expect(portOf(state, 'pre.in').status).toBe('absent');
    },
  );

  // Témoin : le même boîtier, transparent, laisse passer le 48 V. Le micro produit alors son
  // signal : 10 mV/Pa à 94 dB SPL, 20 log(0,010 / 0,775) = -37,7860 dBu à vide ; micro de 200 Ω
  // sur 2 kΩ : -37,7860 - 0,8279 = -38,6139 dBu.
  it('témoin : par un chemin passif transparent, le 48 V atteint le micro', () => {
    const state = evaluate(CATALOG, rig('box-wire'));
    expect(portOf(state, 'box.in').phantom).toBe(true);
    expect(portOf(state, 'cond-1.out').phantom).toBe(true);
    expect(portOf(state, 'cond-1.out').faults).not.toContain('phantom-missing');
    expectLevel(portOf(state, 'pre.in').peak, -38.6139, 'entrée micro');
  });
});

// ---------------------------------------------------------------------------------------------
// Ordre des défauts
// ---------------------------------------------------------------------------------------------

// Contrat, partie 7, point 5 : « Ordre de faults : par code (ordre de FAULT_CODES), puis par rang
// du premier port concerné. »
describe('ordre de la liste des défauts : par code, puis par rang du premier port', () => {
  // Deux liaisons asymétriques de 10 m (défaut « unbalanced-long » sur chacune). La seconde relie
  // une guitare à une entrée ligne : elle porte aussi « level-mismatch ».
  //
  //   rang 0 : src.out        rang 1 : stage-1.in     rang 2 : stage-1.out
  //   rang 3 : gtr.out        rang 4 : stage-2.in     rang 5 : stage-2.out
  //
  // Les câbles sont écrits dans l'ordre inverse des appareils : le défaut découvert en premier
  // (câble c1, ports de rangs 3 et 4) n'est pas le premier de la liste.
  const CATALOG: Catalog = catalogOf(
    [
      electricSource({ id: 'line-source', profile: 'tone' }),
      electricSource({ id: 'guitar', profile: 'tone', signal: 'instrument' }),
      activeStage({ id: 'line-stage' }),
    ],
    [electricProfile('tone', 4)],
  );
  const DEVICES = [
    device('src', 'line-source'),
    device('stage-1', 'line-stage'),
    device('gtr', 'guitar'),
    device('stage-2', 'line-stage'),
  ];
  const LATE = link('c1', XLR_UNBALANCED, 'gtr.out', 'stage-2.in', 10);
  const EARLY = link('c2', XLR_UNBALANCED, 'src.out', 'stage-1.in', 10);

  function expectOrder(state: InstallationState): void {
    expect(codesOf(state)).toEqual(['level-mismatch', 'unbalanced-long', 'unbalanced-long']);
    const [mismatch, first, second] = state.faults;
    if (mismatch === undefined || first === undefined || second === undefined) {
      throw new Error('trois rapports sont attendus');
    }
    expect(names(mismatch.ports)).toEqual(['stage-2.in']);
    expect(names(first.ports).sort()).toEqual(['src.out', 'stage-1.in']);
    expect(names(second.ports).sort()).toEqual(['gtr.out', 'stage-2.in']);
  }

  it('le code passe avant le rang : « level-mismatch » du port de rang 4 vient en tête', () => {
    const state = evaluate(CATALOG, installationOf({ devices: DEVICES, cables: [LATE, EARLY] }));
    expect(FAULT_CODES.indexOf('level-mismatch')).toBeLessThan(
      FAULT_CODES.indexOf('unbalanced-long'),
    );
    expect(state.faults[0]?.code).toBe('level-mismatch');
  });

  it('à code égal, le rapport dont le premier port a le plus petit rang vient avant', () => {
    expectOrder(evaluate(CATALOG, installationOf({ devices: DEVICES, cables: [LATE, EARLY] })));
  });

  it("l'ordre des câbles dans l'installation ne change pas l'ordre des rapports", () => {
    expectOrder(evaluate(CATALOG, installationOf({ devices: DEVICES, cables: [EARLY, LATE] })));
  });
});

// ---------------------------------------------------------------------------------------------
// Polarité
// ---------------------------------------------------------------------------------------------

describe('polarité : câble croisé pris à l’envers, inversion sur un chemin passif', () => {
  const CATALOG: Catalog = catalogOf(
    [
      electricSource({ id: 'line-source', profile: 'tone' }),
      activeStage({ id: 'line-stage' }),
      // Adaptateur passif qui inverse la polarité : chemin passif transparent, étage « polarity ».
      passiveBox({
        id: 'inverter',
        inSignal: 'line',
        transparent: true,
        stages: [{ kind: 'polarity' }],
      }),
      // Le même, sans étage : un fil.
      passiveBox({ id: 'wire-box', inSignal: 'line', transparent: true }),
    ],
    [electricProfile('tone', 4)],
  );

  // Contrat, partie 2.3 : « ends[i] reçoit l'extrémité i de la description du câble ». Le câble
  // croisé inverse la polarité quel que soit le bout par lequel le signal entre : ici, la source
  // est sur l'extrémité 1 et l'entrée sur l'extrémité 0.
  it('un câble croisé écrit de l’entrée vers la source inverse aussi le signal', () => {
    const state = evaluate(
      CATALOG,
      installationOf({
        devices: [device('src', 'line-source'), device('stage', 'line-stage')],
        cables: [link('c1', XLR_CROSSED, 'stage.in', 'src.out')],
      }),
    );
    expect(signalOf(portOf(state, 'src.out'), 'src').polarityInverted).toBe(false);
    expect(signalOf(portOf(state, 'stage.in'), 'src').polarityInverted).toBe(true);
    expect(portOf(state, 'stage.in').faults).toContain('polarity-inverted');
    expect(portOf(state, 'src.out').faults).not.toContain('polarity-inverted');
    // Niveau inchangé : 4 - 0,8279 = +3,1721 dBu.
    expectLevel(portOf(state, 'stage.in').peak, 3.1721, 'entrée ligne');
  });

  function throughBoxes(...boxes: string[]): Installation {
    const devices = [device('src', 'line-source')];
    const cables: CableInstance[] = [];
    let previous = 'src.out';
    boxes.forEach((box, index) => {
      const id = `box-${index + 1}`;
      devices.push(device(id, box));
      cables.push(link(`c${index + 1}`, XLR, previous, `${id}.in`));
      previous = `${id}.out`;
    });
    devices.push(device('stage', 'line-stage'));
    cables.push(link('c-last', XLR, previous, 'stage.in'));
    return installationOf({ devices, cables });
  }

  // Contrat, partie 2.2 : l'étage « polarity » est une inversion, « toujours ou quand le paramètre
  // est vrai » ; rien ne le réserve aux chemins actifs. Partie 2.4 : polarityInverted vaut « nombre
  // impair d'inversions depuis la source ».
  it('un étage de polarité sur un chemin passif inverse le signal à partir de sa sortie', () => {
    const state = evaluate(CATALOG, throughBoxes('inverter'));
    expect(signalOf(portOf(state, 'src.out'), 'src').polarityInverted).toBe(false);
    expect(signalOf(portOf(state, 'box-1.in'), 'src').polarityInverted).toBe(false);
    expect(signalOf(portOf(state, 'box-1.out'), 'src').polarityInverted).toBe(true);
    expect(signalOf(portOf(state, 'stage.in'), 'src').polarityInverted).toBe(true);
    expect(signalOf(portOf(state, 'stage.out'), 'src').polarityInverted).toBe(true);
  });

  it('le défaut « polarity-inverted » est porté en aval de l’adaptateur, pas en amont', () => {
    const state = evaluate(CATALOG, throughBoxes('inverter'));
    for (const text of ['box-1.out', 'stage.in', 'stage.out']) {
      expect(portOf(state, text).faults, text).toContain('polarity-inverted');
    }
    for (const text of ['src.out', 'box-1.in']) {
      expect(portOf(state, text).faults, text).not.toContain('polarity-inverted');
    }
  });

  // L'adaptateur est passif et transparent : l'entrée de 10 kΩ charge toujours la source.
  //   4 - 0,8279 = +3,1721 dBu sur tout le réseau.
  it("l'inversion sur un chemin passif ne change ni le niveau ni la charge", () => {
    const state = evaluate(CATALOG, throughBoxes('inverter'));
    expectLevel(portOf(state, 'src.out').peak, 3.1721, 'sortie de la source');
    expectLevel(portOf(state, 'stage.in').peak, 3.1721, 'entrée ligne');
    expect(portOf(state, 'src.out').loadOhm).toBeCloseTo(10000, 3);
  });

  it('deux adaptateurs inverseurs à la suite s’annulent', () => {
    const state = evaluate(CATALOG, throughBoxes('inverter', 'inverter'));
    expect(signalOf(portOf(state, 'box-1.out'), 'src').polarityInverted).toBe(true);
    expect(signalOf(portOf(state, 'box-2.out'), 'src').polarityInverted).toBe(false);
    expect(signalOf(portOf(state, 'stage.in'), 'src').polarityInverted).toBe(false);
    expect(codesOf(state)).toContain('polarity-inverted');
    expect(portOf(state, 'stage.in').faults).not.toContain('polarity-inverted');
  });

  it('témoin : le même boîtier sans étage de polarité n’inverse rien', () => {
    const state = evaluate(CATALOG, throughBoxes('wire-box'));
    expect(signalOf(portOf(state, 'stage.in'), 'src').polarityInverted).toBe(false);
    expect(codesOf(state)).not.toContain('polarity-inverted');
  });
});

// ---------------------------------------------------------------------------------------------
// Seuils exacts
// ---------------------------------------------------------------------------------------------

// Contrat, partie 2.5 :
//   « low » : crête « sous lowPeakBelowDbfs » : à l'égalité, le port n'est pas « trop faible » ;
//   avertissement : « si la crête dépasse le haut de la fenêtre cible » : à l'égalité, aucun.
//
// Pour que la crête tombe exactement sur le seuil, la source est une source de tension parfaite
// (0 Ω) et son profil n'a pas de facteur de crête : le pont diviseur ne retire rien, et la
// conversion ne fait qu'une soustraction (12 - 18 = -6 ; 0 - 18 = -18).
describe('seuils exacts des états et des avertissements', () => {
  function chain(meanDbu: number): { catalog: Catalog; installation: Installation } {
    const catalog = catalogOf(
      [
        electricSource({ id: 'ideal-source', profile: 'level', impedanceOhm: 0 }),
        adConverter('adc'),
      ],
      [electricProfile('level', meanDbu)],
    );
    const installation = installationOf({
      devices: [device('src', 'ideal-source'), device('ad', 'adc')],
      cables: [link('c1', XLR, 'src.out', 'ad.in')],
    });
    return { catalog, installation };
  }

  function stateAt(meanDbu: number): InstallationState {
    const { catalog, installation } = chain(meanDbu);
    return evaluate(catalog, installation);
  }

  // +12 dBu correspond à 12 - 18 = -6 dBFS.
  it('crête à -6 dBFS exactement : pas d’avertissement', () => {
    const out = portOf(stateAt(12), 'ad.out');
    expectLevel(out.peak, -6, 'sortie numérique');
    expect(out.status).toBe('ok');
    expect(out.warnings).toEqual([]);
  });

  // +12,01 dBu correspond à -5,99 dBFS.
  it('crête à -5,99 dBFS : avertissement « reduced-headroom »', () => {
    const out = portOf(stateAt(12.01), 'ad.out');
    expectLevel(out.peak, -5.99, 'sortie numérique');
    expect(out.status).toBe('ok');
    expect(out.warnings).toEqual(['reduced-headroom']);
  });

  // 0 dBu correspond à -18 dBFS.
  it('crête à -18 dBFS exactement : le port numérique n’est pas « trop faible »', () => {
    const out = portOf(stateAt(0), 'ad.out');
    expectLevel(out.peak, -18, 'sortie numérique');
    expect(out.status).toBe('ok');
  });

  // -0,01 dBu correspond à -18,01 dBFS.
  it('crête à -18,01 dBFS : le port numérique est « trop faible »', () => {
    const out = portOf(stateAt(-0.01), 'ad.out');
    expectLevel(out.peak, -18.01, 'sortie numérique');
    expect(out.status).toBe('low');
  });

  // En analogique, le seuil de -18 dBFS correspond à 0 dBu (réponse C).
  // Lot L2 (D-041, contrat du lot L2, partie 2.7) : « low » ne vaut que pour un signal qui a traversé
  // un chemin actif. La sortie de la source et l'entrée qu'elle alimente restent « ok » sous 0 dBu ;
  // le seuil se lit toujours sur la sortie du convertisseur (test précédent). Avant le lot L2, ce
  // test attendait « low » sur ces deux ports à -0,01 dBu.
  it('ligne analogique alimentée par la source : « ok » à 0 dBu comme à -0,01 dBu', () => {
    expectLevel(portOf(stateAt(0), 'ad.in').peak, 0, 'entrée ligne');
    expect(portOf(stateAt(0), 'ad.in').status).toBe('ok');
    expect(portOf(stateAt(0), 'src.out').status).toBe('ok');
    expect(portOf(stateAt(-0.01), 'ad.in').status).toBe('ok');
    expect(portOf(stateAt(-0.01), 'src.out').status).toBe('ok');
    expect(portOf(stateAt(-0.01), 'ad.out').status).toBe('low');
  });

  // Fenêtre analogique (réponse A) : haut à +9 dBu.
  it('ligne analogique à +9 dBu exactement : pas d’avertissement ; à +9,01 dBu : avertissement', () => {
    expectLevel(portOf(stateAt(9), 'ad.in').peak, 9, 'entrée ligne');
    expect(portOf(stateAt(9), 'ad.in').warnings).toEqual([]);
    expect(portOf(stateAt(9), 'src.out').warnings).toEqual([]);
    expect(portOf(stateAt(9.01), 'ad.in').status).toBe('ok');
    expect(portOf(stateAt(9.01), 'ad.in').warnings).toEqual(['reduced-headroom']);
    expect(portOf(stateAt(9.01), 'src.out').warnings).toEqual(['reduced-headroom']);
  });
});

// ---------------------------------------------------------------------------------------------
// Sorties en parallèle : analogique seulement
// ---------------------------------------------------------------------------------------------

// Contrat, partie 2.6 : « outputs-in-parallel : réseau analogique qui contient au moins deux
// sorties actives ou générateurs. » Deux sorties numériques réunies ne portent donc pas ce défaut.
describe('deux sorties numériques réunies : pas de défaut « outputs-in-parallel »', () => {
  const CATALOG: Catalog = catalogOf(
    [electricSource({ id: 'line-source', profile: 'tone' }), adConverter('adc')],
    [electricProfile('tone', 4)],
  );
  // Deux convertisseurs dont les sorties numériques sont reliées par un câble coaxial.
  //   src-a, effort moyen : 4 - 0,8279 = +3,1721 dBu, soit -14,8279 dBFS
  //   src-b, effort fort  : 14 - 0,8279 = +13,1721 dBu, soit -4,8279 dBFS
  const INSTALLATION: Installation = installationOf({
    devices: [
      device('src-a', 'line-source'),
      device('ad-a', 'adc'),
      device('src-b', 'line-source', { effort: 'high' }),
      device('ad-b', 'adc'),
    ],
    cables: [
      link('c1', XLR, 'src-a.out', 'ad-a.in'),
      link('c2', XLR, 'src-b.out', 'ad-b.in'),
      link('c3', BNC, 'ad-a.out', 'ad-b.out'),
    ],
  });

  it('aucun port ni aucun rapport ne porte le défaut', () => {
    const state = evaluate(CATALOG, INSTALLATION);
    expect(codesOf(state)).not.toContain('outputs-in-parallel');
    for (const port of state.ports) {
      expect(port.faults, `${port.device}.${port.port}`).not.toContain('outputs-in-parallel');
    }
  });

  // « Une liaison numérique transporte le niveau en dBFS sans le modifier » : chaque sortie voit
  // aussi le signal de l'autre, et le niveau du port est celui du plus fort (partie 1.4).
  it('les deux signaux sont présents sur les deux sorties, sans perte', () => {
    const state = evaluate(CATALOG, INSTALLATION);
    for (const text of ['ad-a.out', 'ad-b.out']) {
      const port = portOf(state, text);
      expect(
        port.signals.map((signal) => signal.origin),
        text,
      ).toEqual(['src-a', 'src-b']);
      expectLevel(signalOf(port, 'src-a').peak, -14.8279, `${text}, signal de src-a`);
      expectLevel(signalOf(port, 'src-b').peak, -4.8279, `${text}, signal de src-b`);
      expectLevel(port.peak, -4.8279, `${text}, signal le plus fort`);
      expect(port.loadOhm, text).toBeNull();
    }
  });

  // Témoin : les mêmes sources, réunies en analogique, portent le défaut.
  it('témoin : deux sorties analogiques réunies portent le défaut', () => {
    const catalog = catalogOf(
      [
        electricSource({ id: 'line-source', profile: 'tone' }),
        passiveHub('y-join', ['a', 'b'], ['out']),
      ],
      [electricProfile('tone', 4)],
    );
    const state = evaluate(
      catalog,
      installationOf({
        devices: [
          device('src-a', 'line-source'),
          device('src-b', 'line-source'),
          device('y', 'y-join'),
        ],
        cables: [link('c1', XLR, 'src-a.out', 'y.a'), link('c2', XLR, 'src-b.out', 'y.b')],
      }),
    );
    expect(codesOf(state)).toContain('outputs-in-parallel');
  });
});

// ---------------------------------------------------------------------------------------------
// État « low » : jamais sur un port d'enceinte
// ---------------------------------------------------------------------------------------------

// Contrat, partie 2.5 : « low : port de nature line ou digital [...]. Les ports mic et instrument
// ne sont jamais low. » Un port de nature « speaker » n'est ni « line » ni « digital » : il n'est
// jamais « trop faible », même sous 0 dBu.
describe('état « low » : jamais sur un port de nature « speaker »', () => {
  // Source ligne de -50 dBu à vide (1 kΩ), amplificateur de test (entrée de 10 kΩ, gain de 26 dB,
  // sortie de 0,1 Ω), enceinte passive de 8 Ω.
  //   entrée de l'ampli : -50 - 0,8279 = -50,8279 dBu
  //   sortie à vide : -50,8279 + 26 = -24,8279 dBu
  //   sur 8 Ω : 20 log(8 / 8,1) = -0,1079 dB ; -24,8279 - 0,1079 = -24,9358 dBu
  const CATALOG: Catalog = catalogOf(
    [
      electricSource({ id: 'quiet-source', profile: 'quiet' }),
      powerAmp('amp'),
      loadOnly({ id: 'speaker-box', signal: 'speaker', impedanceOhm: 8 }),
    ],
    [electricProfile('quiet', -50)],
  );
  const INSTALLATION: Installation = installationOf({
    devices: [
      device('src', 'quiet-source'),
      device('amp-1', 'amp'),
      device('box-1', 'speaker-box'),
    ],
    cables: [
      link('c1', XLR, 'src.out', 'amp-1.in'),
      link('c2', SPEAKER_CABLE, 'amp-1.out', 'box-1.in'),
    ],
  });

  it('la sortie de l’amplificateur et l’entrée de l’enceinte, à -24,94 dBu, sont « ok »', () => {
    const state = evaluate(CATALOG, INSTALLATION);
    expectLevel(portOf(state, 'amp-1.out').peak, -24.9358, "sortie de l'amplificateur");
    expectLevel(portOf(state, 'box-1.in').peak, -24.9358, "entrée de l'enceinte");
    expect(portOf(state, 'amp-1.out').status).toBe('ok');
    expect(portOf(state, 'box-1.in').status).toBe('ok');
  });

  // Lot L2 (D-041, contrat du lot L2, partie 2.7) : ces deux ports ligne ne sont plus « low », leur
  // signal n'a traversé aucun chemin actif. Avant le lot L2, ce test était le témoin inverse (« low »
  // sur les ports ligne, « ok » sur les ports d'enceinte).
  it('en amont, les ports ligne à -50,83 dBu, alimentés par la source, sont « ok » eux aussi', () => {
    const state = evaluate(CATALOG, INSTALLATION);
    expectLevel(portOf(state, 'amp-1.in').peak, -50.8279, "entrée de l'amplificateur");
    expect(portOf(state, 'src.out').status).toBe('ok');
    expect(portOf(state, 'amp-1.in').status).toBe('ok');
  });

  it("une sortie d'enceinte à vide n'est pas « trop faible » non plus", () => {
    const state = evaluate(
      CATALOG,
      installationOf({
        devices: [device('src', 'quiet-source'), device('amp-1', 'amp')],
        cables: [link('c1', XLR, 'src.out', 'amp-1.in')],
      }),
    );
    expectLevel(portOf(state, 'amp-1.out').peak, -24.8279, 'sortie à vide');
    expect(portOf(state, 'amp-1.out').status).toBe('ok');
  });
});

// ---------------------------------------------------------------------------------------------
// Ordre et sens d'écriture des câbles
// ---------------------------------------------------------------------------------------------

// PRD, section 9 : moteur « déterministe ». Contrat, partie 1.1 : « mêmes entrées, même sortie ».
// Une installation est la même quel que soit l'ordre dans lequel ses câbles sont écrits, et quel
// que soit le bout du câble cité en premier quand ses deux extrémités sont identiques : l'état
// calculé ne doit pas en dépendre.
//
// L'installation ci-dessous offre deux trajets de même longueur entre la source et l'entrée : l'un
// par un câble droit, l'autre par un câble croisé. Le contrat ne dit pas lequel des deux trajets
// le signal suit (partie 7, point 10 : « le résultat reste déterministe ») ; ces tests vérifient
// seulement que le choix ne change pas avec l'écriture des câbles.
describe("l'état ne dépend ni de l'ordre ni du sens d'écriture des câbles", () => {
  const CATALOG: Catalog = catalogOf(
    [
      electricSource({ id: 'line-source', profile: 'tone' }),
      passiveHub('y-join', ['a', 'b'], ['out']),
      activeStage({ id: 'line-stage' }),
    ],
    [electricProfile('tone', 4)],
  );
  const DEVICES = [
    device('src', 'line-source'),
    device('y', 'y-join'),
    device('stage', 'line-stage'),
  ];

  // La sortie de la source reçoit deux câbles (evaluate ne refait pas le contrôle mécanique,
  // contrat, partie 2.8) : un droit vers « y.a », un croisé vers « y.b ».
  const STRAIGHT = link('c-straight', XLR, 'src.out', 'y.a');
  const CROSSED = link('c-crossed', XLR_CROSSED, 'src.out', 'y.b');
  const TAIL = link('c-tail', XLR, 'y.out', 'stage.in');

  function flipped(cable: CableInstance): CableInstance {
    const [first, second] = cable.ends;
    return { ...cable, ends: [second, first] };
  }

  // Tout ce que l'état dit de chaque port, trajets et polarités compris. Les niveaux sont arrondis
  // au millionième de décibel, pour ne pas dépendre du dernier chiffre d'un calcul flottant.
  function summary(state: InstallationState): unknown {
    const round = (value: number | null): number | null =>
      value === null ? null : Math.round(value * 1e6) / 1e6;
    return {
      ports: state.ports.map((port) => ({
        name: `${port.device}.${port.port}`,
        status: port.status,
        peak: round(port.peak),
        mean: round(port.mean),
        faults: port.faults,
        warnings: port.warnings,
        loadOhm: round(port.loadOhm),
        signals: port.signals.map((signal) => ({
          origin: signal.origin,
          path: names(signal.path),
          peak: round(signal.peak),
          polarityInverted: signal.polarityInverted,
        })),
      })),
      faults: state.faults.map((fault) => ({ code: fault.code, ports: names(fault.ports) })),
    };
  }

  const reference = summary(
    evaluate(CATALOG, installationOf({ devices: DEVICES, cables: [STRAIGHT, CROSSED, TAIL] })),
  );

  const orders: [string, CableInstance[]][] = [
    ['croisé, droit, sortie', [CROSSED, STRAIGHT, TAIL]],
    ['sortie, croisé, droit', [TAIL, CROSSED, STRAIGHT]],
    ['sortie, droit, croisé', [TAIL, STRAIGHT, CROSSED]],
    ['droit, sortie, croisé', [STRAIGHT, TAIL, CROSSED]],
    ['croisé, sortie, droit', [CROSSED, TAIL, STRAIGHT]],
  ];

  it("l'installation de départ est calculée : la source atteint l'entrée par un seul trajet", () => {
    const state = evaluate(
      CATALOG,
      installationOf({ devices: DEVICES, cables: [STRAIGHT, CROSSED, TAIL] }),
    );
    const input = portOf(state, 'stage.in');
    expect(input.signals).toHaveLength(1);
    // Source de 1 kΩ sur 10 kΩ : 4 - 0,8279 = +3,1721 dBu, quel que soit le trajet.
    expectLevel(input.peak, 3.1721, 'entrée ligne');
    const path = names(signalOf(input, 'src').path);
    expect(path[0]).toBe('src.out');
    expect(path.at(-1)).toBe('stage.in');
    expect(path).toContain('y.out');
    expect(path).toHaveLength(4);
    expect(signalOf(input, 'src').path[0]).toEqual(ref('src.out'));
  });

  it.each(orders)('ordre des câbles « %s » : même état', (_name, cables) => {
    const state = evaluate(CATALOG, installationOf({ devices: DEVICES, cables }));
    expect(summary(state)).toEqual(reference);
  });

  // Un câble XLR droit dont on cite l'autre bout en premier relie les deux mêmes ports.
  it.each([
    ['le câble droit', [flipped(STRAIGHT), CROSSED, TAIL]],
    ['le câble croisé', [STRAIGHT, flipped(CROSSED), TAIL]],
    ['le câble de sortie', [STRAIGHT, CROSSED, flipped(TAIL)]],
    ['les trois câbles', [flipped(STRAIGHT), flipped(CROSSED), flipped(TAIL)]],
    [
      'les trois câbles, dans l’ordre inverse',
      [flipped(TAIL), flipped(CROSSED), flipped(STRAIGHT)],
    ],
  ])('%s écrit dans l’autre sens : même état', (_name, cables) => {
    const state = evaluate(CATALOG, installationOf({ devices: DEVICES, cables }));
    expect(summary(state)).toEqual(reference);
  });
});

// ---------------------------------------------------------------------------------------------
// Splitter à transformateur chargé
// ---------------------------------------------------------------------------------------------

// Contrat, partie 1.2 : « un transformateur idéal de rapport n:1 divise la tension par n ; vue du
// primaire, une impédance du secondaire est multipliée par n² ». Le niveau est lu sur chacune des
// deux sorties du splitter, et non sur les seules entrées des consoles.
describe('splitter à transformateur chargé : niveau sur chacune des deux sorties', () => {
  const CATALOG: Catalog = catalogOf(
    [
      microphone({ id: 'mic' }),
      splitter('splitter'),
      splitter('splitter-2to1', 2),
      preamp({ id: 'preamp' }),
      preamp({ id: 'preamp-1k5', inImpedanceOhm: 1500 }),
    ],
    [acousticProfile('voice', 94)],
  );

  // Micro de 200 Ω (-51,7654 dBu à vide) ; sortie directe sur 2 kΩ, sortie isolée sur 1,5 kΩ.
  function rig(model: string, isoConsole: string | null = 'preamp-1k5'): Installation {
    const devices = [device('mic-1', 'mic'), device('split', model), device('foh', 'preamp')];
    const cables = [
      link('c1', XLR, 'mic-1.out', 'split.in'),
      link('c2', XLR, 'split.direct', 'foh.in'),
    ];
    if (isoConsole !== null) {
      devices.push(device('mon', isoConsole));
      cables.push(link('c3', XLR, 'split.iso', 'mon.in'));
    }
    return installationOf({
      devices,
      cables,
      acousticSources: [acousticSource('voice-1', 'voice')],
      placements: [placement('voice-1', 'mic-1', 1)],
    });
  }

  // Transformateur 1:1 : la charge de 1,5 kΩ se voit telle quelle au primaire.
  //   charge du micro : 1 / (1 / 2000 + 1 / 1500) = 857,1429 Ω
  //   pont diviseur : 20 log(857,1429 / 1057,1429) = 20 × log10(0,810811) = -1,8216 dB
  //   niveau : -51,7654 - 1,8216 = -53,5870 dBu, le même sur tout le réseau
  it('rapport 1:1, charges de 2 kΩ et 1,5 kΩ : -53,59 dBu sur les deux sorties', () => {
    const state = evaluate(CATALOG, rig('splitter'));
    expectLevel(portOf(state, 'split.in').peak, -53.587, 'entrée du splitter');
    expectLevel(portOf(state, 'split.direct').peak, -53.587, 'sortie directe');
    expectLevel(portOf(state, 'split.iso').peak, -53.587, 'sortie isolée');
    expectLevel(portOf(state, 'foh.in').peak, -53.587, 'console de façade');
    expectLevel(portOf(state, 'mon.in').peak, -53.587, 'console de retours');
    expect(portOf(state, 'mic-1.out').loadOhm).toBeCloseTo(857.1429, 3);
  });

  // Transformateur 2:1 (donnée de test) : la charge de 1,5 kΩ vaut 2² × 1500 = 6000 Ω au primaire.
  //   charge du micro : 1 / (1 / 2000 + 1 / 6000) = 1500 Ω
  //   pont diviseur : 20 log(1500 / 1700) = 20 × log10(0,882353) = -1,0872 dB
  //   primaire et sortie directe : -51,7654 - 1,0872 = -52,8526 dBu
  //   sortie isolée : -20 log(2) = -6,0206 dB ; -52,8526 - 6,0206 = -58,8732 dBu
  it('rapport 2:1 : -52,85 dBu sur la sortie directe, -58,87 dBu sur la sortie isolée', () => {
    const state = evaluate(CATALOG, rig('splitter-2to1'));
    expectLevel(portOf(state, 'split.in').peak, -52.8526, 'entrée du splitter');
    expectLevel(portOf(state, 'split.direct').peak, -52.8526, 'sortie directe');
    expectLevel(portOf(state, 'foh.in').peak, -52.8526, 'console de façade');
    expectLevel(portOf(state, 'split.iso').peak, -58.8732, 'sortie isolée');
    expectLevel(portOf(state, 'mon.in').peak, -58.8732, 'console de retours');
    expect(portOf(state, 'mic-1.out').loadOhm).toBeCloseTo(1500, 3);
  });

  // Sortie isolée libre : seule l'entrée de 2 kΩ charge le micro.
  //   -51,7654 - 0,8279 = -52,5933 dBu au primaire et sur la sortie directe
  //   sortie isolée à vide, rapport 2:1 : -52,5933 - 6,0206 = -58,6139 dBu
  it('rapport 2:1, sortie isolée libre : elle porte le niveau du primaire divisé par 2', () => {
    const state = evaluate(CATALOG, rig('splitter-2to1', null));
    expectLevel(portOf(state, 'split.direct').peak, -52.5933, 'sortie directe');
    expectLevel(portOf(state, 'split.iso').peak, -58.6139, 'sortie isolée, à vide');
    expect(portOf(state, 'mic-1.out').loadOhm).toBeCloseTo(2000, 3);
  });

  // Les ports d'un appareil passif ne sont ni des sorties actives ni des générateurs (partie 7,
  // point 4) : loadOhm y reste nul, même chargés.
  it('les deux sorties du splitter ne portent pas de loadOhm', () => {
    const state = evaluate(CATALOG, rig('splitter-2to1'));
    expect(portOf(state, 'split.direct').loadOhm).toBeNull();
    expect(portOf(state, 'split.iso').loadOhm).toBeNull();
  });
});

// Appareils de test supplémentaires : contrôle que les aides de test décrivent bien ce que les
// commentaires annoncent (un chemin passif, transparent ou non).
describe('données de test de ce fichier', () => {
  it('passiveBox décrit un seul chemin passif, non transparent par défaut', () => {
    const plain: EquipmentDef = passiveBox({ id: 'box' });
    expect(plain.paths).toEqual([{ from: 'in', to: 'out', coupling: 'passive', stages: [] }]);
    expect(passiveBox({ id: 'box', transparent: true }).paths[0]?.transparent).toBe(true);
  });
});
