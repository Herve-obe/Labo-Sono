// Tests d'acceptation du lot L1 : déterminisme et robustesse de « evaluate » (contrat du lot L1,
// parties 2.4, 2.8 et 5 ; PRD, section 9 : moteur « déterministe »).
//
// - Deux appels identiques donnent des résultats identiques (égalité profonde et JSON identique).
// - L'ordre des ports est celui du contrat : appareils de l'installation, puis ports de la
//   description.
// - Les données d'entrée ne sont pas modifiées.
// - Références inconnues : erreur au message français.
// - Boucle passive : pas de blocage.
// - « Il ne refait pas le contrôle mécanique : une installation chargée telle quelle est calculée. »
import { afterEach, describe, expect, it, vi } from 'vitest';
import { checkConnection, evaluate } from '@labo-sono/engine';
import type { Catalog, Installation, InstallationState } from '@labo-sono/engine';
import {
  ENGLISH_WORDS,
  JACK_TS,
  RJ45,
  XLR,
  acousticProfile,
  acousticSource,
  activeStage,
  catalogOf,
  deepFreeze,
  device,
  electricProfile,
  electricSource,
  expectLevel,
  expectedPortOrder,
  installationOf,
  link,
  messyRig,
  microphone,
  networkBox,
  passiveDi,
  passiveHub,
  placement,
  portOf,
  preamp,
} from './support/l1-fixtures';

// Source ligne de 1 kΩ à +4 dBu, entrée de 10 kΩ :
//   perte = 20 log(10000 / 11000) = -0,8279 dB ; niveau du réseau : 4 - 0,8279 = +3,1721 dBu.
const LINE_CATALOG: Catalog = catalogOf(
  [
    electricSource({ id: 'player', profile: 'tone' }),
    activeStage({ id: 'line-stage' }),
    passiveHub('split', ['in'], ['a', 'b']),
    passiveHub('join', ['a', 'b'], ['out']),
    passiveHub('thru', ['in'], ['out']),
    passiveDi('di', 12),
    networkBox('net-box'),
    microphone({ id: 'dynamic' }),
    preamp({ id: 'preamp' }),
  ],
  [electricProfile('tone', 4), acousticProfile('voice', 94)],
);

const SIMPLE: Installation = installationOf({
  devices: [device('src', 'player'), device('stage', 'line-stage')],
  cables: [link('c1', XLR, 'src.out', 'stage.in')],
});

function portNames(state: InstallationState): string[] {
  return state.ports.map((port) => `${port.device}.${port.port}`);
}

// Résumé d'un état, insensible aux écarts d'arrondi du dernier chiffre : sert à comparer deux
// installations équivalentes, décrites dans un ordre différent.
function summary(state: InstallationState): unknown[] {
  const round = (value: number | null): number | null =>
    value === null ? null : Math.round(value * 1e6) / 1e6;
  return state.ports.map((port) => ({
    name: `${port.device}.${port.port}`,
    unit: port.unit,
    status: port.status,
    peak: round(port.peak),
    mean: round(port.mean),
    faults: port.faults,
    warnings: port.warnings,
    phantom: port.phantom,
    loadOhm: round(port.loadOhm),
    origins: port.signals.map((signal) => signal.origin),
  }));
}

// Message d'erreur levé par un appel, ou échec du test si rien n'est levé.
function thrownMessage(run: () => unknown): string {
  let caught: unknown;
  let threw = false;
  try {
    run();
  } catch (error) {
    threw = true;
    caught = error;
  }
  expect(threw, 'une erreur est attendue').toBe(true);
  expect(caught).toBeInstanceOf(Error);
  return caught instanceof Error ? caught.message : '';
}

function expectFrenchError(run: () => unknown): void {
  const message = thrownMessage(run);
  expect(message.trim().length).toBeGreaterThan(0);
  expect(message).not.toMatch(ENGLISH_WORDS);
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe('déterminisme', () => {
  it('deux appels identiques donnent des résultats identiques : égalité profonde', () => {
    const { catalog, installation } = messyRig();
    expect(evaluate(catalog, installation)).toStrictEqual(evaluate(catalog, installation));
  });

  it('deux appels identiques donnent le même JSON, caractère pour caractère', () => {
    const { catalog, installation } = messyRig();
    const first = JSON.stringify(evaluate(catalog, installation));
    const second = JSON.stringify(evaluate(catalog, installation));
    expect(second).toBe(first);
  });

  it('deux installations de même contenu, construites séparément, donnent le même JSON', () => {
    const one = messyRig();
    const other = messyRig();
    expect(other.installation).not.toBe(one.installation);
    expect(JSON.stringify(evaluate(other.catalog, other.installation))).toBe(
      JSON.stringify(evaluate(one.catalog, one.installation)),
    );
  });

  it("un calcul ne dépend pas d'un calcul précédent (le moteur est sans mémoire)", () => {
    const { catalog, installation } = messyRig();
    const before = JSON.stringify(evaluate(LINE_CATALOG, SIMPLE));
    evaluate(catalog, installation);
    expect(JSON.stringify(evaluate(LINE_CATALOG, SIMPLE))).toBe(before);
  });

  // CLAUDE.md, architecture du moteur : « Ni Math.random ni Date.now. »
  it("le calcul n'appelle ni Math.random ni Date.now", () => {
    const { catalog, installation } = messyRig();
    const random = vi.spyOn(Math, 'random');
    const now = vi.spyOn(Date, 'now');
    evaluate(catalog, installation);
    expect(random).not.toHaveBeenCalled();
    expect(now).not.toHaveBeenCalled();
  });

  it("l'ordre des câbles dans l'installation ne change pas l'état des ports", () => {
    const { catalog, installation } = messyRig();
    const reversed: Installation = { ...installation, cables: [...installation.cables].reverse() };
    expect(summary(evaluate(catalog, reversed))).toEqual(summary(evaluate(catalog, installation)));
  });
});

describe("forme de l'état calculé", () => {
  it('une installation vide donne un état vide', () => {
    expect(evaluate(LINE_CATALOG, installationOf({}))).toStrictEqual({ ports: [], faults: [] });
  });

  it("l'état porte exactement les champs « ports » et « faults »", () => {
    const { catalog, installation } = messyRig();
    expect(Object.keys(evaluate(catalog, installation)).sort()).toEqual(['faults', 'ports']);
  });

  it('chaque port porte exactement les champs du contrat', () => {
    const { catalog, installation } = messyRig();
    for (const port of evaluate(catalog, installation).ports) {
      expect(Object.keys(port).sort(), `${port.device}.${port.port}`).toEqual([
        'device',
        'faults',
        'loadOhm',
        'mean',
        'peak',
        'phantom',
        'port',
        'signals',
        'status',
        'unit',
        'warnings',
      ]);
    }
  });

  it("l'état survit à un aller-retour JSON : ni valeur infinie, ni NaN, ni champ indéfini", () => {
    const { catalog, installation } = messyRig();
    const state = evaluate(catalog, installation);
    expect(JSON.parse(JSON.stringify(state))).toStrictEqual(state);
  });

  // Sortie de DI passive à vide : aucune charge au secondaire. Les grandeurs qui en découlent
  // (charge vue par la source, niveau à vide) doivent rester écrivables en JSON.
  it("l'état d'une chaîne non chargée (DI passive à vide) survit aussi à l'aller-retour JSON", () => {
    const installation = installationOf({
      devices: [device('src', 'player'), device('di-1', 'di')],
      cables: [link('c1', JACK_TS, 'src.out', 'di-1.in')],
    });
    const state = evaluate(LINE_CATALOG, installation);
    expect(JSON.parse(JSON.stringify(state))).toStrictEqual(state);
  });

  it("l'état survit à un clonage structuré (postMessage du Web Worker)", () => {
    const { catalog, installation } = messyRig();
    const state = evaluate(catalog, installation);
    expect(structuredClone(state)).toStrictEqual(state);
  });
});

describe('ordre des ports (contrat, partie 2.4)', () => {
  it("tous les ports, dans l'ordre des appareils de l'installation puis des ports de la description", () => {
    const { catalog, installation } = messyRig();
    expect(portNames(evaluate(catalog, installation))).toEqual(
      expectedPortOrder(catalog, installation),
    );
  });

  it("l'ordre suit l'installation, pas le catalogue ni l'ordre alphabétique", () => {
    // Appareils cités dans un ordre qui n'est ni celui du catalogue ni l'ordre alphabétique.
    const installation = installationOf({
      devices: [
        device('zulu', 'line-stage'),
        device('alpha', 'net-box'),
        device('mike', 'player'),
        device('bravo', 'split'),
      ],
    });
    expect(portNames(evaluate(LINE_CATALOG, installation))).toEqual([
      'zulu.in',
      'zulu.out',
      'alpha.net',
      'alpha.clock',
      'mike.out',
      'bravo.in',
      'bravo.a',
      'bravo.b',
    ]);
  });

  it('les ports sans câble et les ports sans niveau audio figurent aussi dans la liste', () => {
    const installation = installationOf({
      devices: [
        device('box-1', 'net-box'),
        device('box-2', 'net-box'),
        device('stage', 'line-stage'),
      ],
      cables: [link('n1', RJ45, 'box-1.net', 'box-2.net')],
    });
    const state = evaluate(LINE_CATALOG, installation);
    expect(portNames(state)).toEqual(expectedPortOrder(LINE_CATALOG, installation));
    for (const text of ['box-1.net', 'box-1.clock', 'box-2.net', 'box-2.clock']) {
      const port = portOf(state, text);
      expect(port.unit, text).toBeNull();
      expect(port.peak, text).toBeNull();
      expect(port.signals, text).toEqual([]);
      expect(port.faults, text).toEqual([]);
    }
  });

  it('changer l’ordre des appareils change l’ordre des ports, pas leur état', () => {
    const { catalog, installation } = messyRig();
    const reversed: Installation = {
      ...installation,
      devices: [...installation.devices].reverse(),
    };
    const state = evaluate(catalog, reversed);
    expect(portNames(state)).toEqual(expectedPortOrder(catalog, reversed));
    const byName = (entries: unknown[]): unknown[] =>
      [...entries].sort((a, b) =>
        (a as { name: string }).name < (b as { name: string }).name ? -1 : 1,
      );
    expect(byName(summary(state))).toEqual(byName(summary(evaluate(catalog, installation))));
  });
});

describe("les données d'entrée ne sont pas modifiées", () => {
  it('le catalogue et l’installation sont identiques avant et après le calcul', () => {
    const { catalog, installation } = messyRig();
    const before = JSON.stringify({ catalog, installation });
    evaluate(catalog, installation);
    expect(JSON.stringify({ catalog, installation })).toBe(before);
  });

  // Le paquet de contenu gèle ses données : le moteur doit les accepter telles quelles.
  it('un catalogue et une installation gelés sont acceptés et donnent le même résultat', () => {
    const plain = messyRig();
    const frozen = messyRig();
    deepFreeze(frozen.catalog);
    deepFreeze(frozen.installation);
    const run = (): InstallationState => evaluate(frozen.catalog, frozen.installation);
    expect(run).not.toThrow();
    expect(run()).toStrictEqual(evaluate(plain.catalog, plain.installation));
  });

  it("l'état rendu ne partage aucun objet avec les données d'entrée", () => {
    // Modifier l'état rendu ne doit pas pouvoir abîmer l'installation.
    const { catalog, installation } = messyRig();
    const before = JSON.stringify({ catalog, installation });
    const state = evaluate(catalog, installation);
    for (const port of state.ports) {
      for (const signal of port.signals) {
        for (const step of signal.path) {
          step.device = 'modified';
          step.port = 'modified';
        }
      }
    }
    for (const report of state.faults) {
      for (const step of report.ports) {
        step.device = 'modified';
        step.port = 'modified';
      }
    }
    expect(JSON.stringify({ catalog, installation })).toBe(before);
  });
});

describe('références inconnues : erreur au message français (contrat, partie 2.8)', () => {
  const micCatalog = LINE_CATALOG;
  const micRig = (): Installation =>
    installationOf({
      devices: [device('mic-1', 'dynamic'), device('pre', 'preamp')],
      cables: [link('c1', XLR, 'mic-1.out', 'pre.in')],
      acousticSources: [acousticSource('voice-1', 'voice')],
      placements: [placement('voice-1', 'mic-1', 1)],
    });

  it("l'installation de départ, elle, est calculée sans erreur", () => {
    expect(() => evaluate(micCatalog, micRig())).not.toThrow();
  });

  it('un appareil dont le modèle est absent du catalogue', () => {
    const installation = micRig();
    installation.devices.push(device('ghost-1', 'ghost-model'));
    expectFrenchError(() => evaluate(micCatalog, installation));
  });

  it('un câble dont le modèle est absent du catalogue', () => {
    const installation = micRig();
    const cable = installation.cables[0];
    if (cable === undefined) {
      throw new Error('câble de test absent');
    }
    cable.def = 'ghost-cable';
    expectFrenchError(() => evaluate(micCatalog, installation));
  });

  it("un câble branché sur un appareil qui n'est pas dans l'installation", () => {
    const installation = micRig();
    installation.cables = [link('c1', XLR, 'mic-1.out', 'ghost-1.in')];
    expectFrenchError(() => evaluate(micCatalog, installation));
  });

  it("un câble branché sur un port que l'appareil n'a pas", () => {
    const installation = micRig();
    installation.cables = [link('c1', XLR, 'mic-1.out', 'pre.ghost-port')];
    expectFrenchError(() => evaluate(micCatalog, installation));
  });

  it('une source acoustique dont le profil est absent du catalogue', () => {
    const installation = micRig();
    installation.acousticSources = [acousticSource('voice-1', 'ghost-profile')];
    expectFrenchError(() => evaluate(micCatalog, installation));
  });

  it('un générateur électrique dont le profil est absent du catalogue', () => {
    // Le modèle « player » cite le profil « tone » ; le catalogue ne le fournit pas.
    const catalog = catalogOf(
      [electricSource({ id: 'player', profile: 'tone' })],
      [acousticProfile('voice', 94)],
    );
    expectFrenchError(() =>
      evaluate(catalog, installationOf({ devices: [device('src', 'player')] })),
    );
  });

  it("un réglage qui porte sur un paramètre que l'appareil n'a pas", () => {
    const installation = micRig();
    installation.devices = [
      device('mic-1', 'dynamic'),
      device('pre', 'preamp', { 'ghost-param': 3 }),
    ];
    expectFrenchError(() => evaluate(micCatalog, installation));
  });

  it('un placement qui cite une source acoustique absente', () => {
    const installation = micRig();
    installation.placements = [placement('ghost-voice', 'mic-1', 1)];
    expectFrenchError(() => evaluate(micCatalog, installation));
  });

  it('un placement qui cite un micro absent', () => {
    const installation = micRig();
    installation.placements = [placement('voice-1', 'ghost-mic', 1)];
    expectFrenchError(() => evaluate(micCatalog, installation));
  });

  it("l'erreur ne modifie pas les données d'entrée", () => {
    const installation = micRig();
    installation.devices.push(device('ghost-1', 'ghost-model'));
    const before = JSON.stringify(installation);
    expectFrenchError(() => evaluate(micCatalog, installation));
    expect(JSON.stringify(installation)).toBe(before);
  });
});

describe('boucle passive : pas de blocage (contrat, partie 5)', () => {
  // Une source alimente un répartiteur passif ; ses deux branches se rejoignent dans un second
  // couplage passif, qui alimente une entrée. Les fils forment une boucle, mais tous les ports sont
  // sur le même réseau : une seule source (1 kΩ), une seule charge (10 kΩ).
  //   niveau du réseau : 4 - 0,8279 = +3,1721 dBu sur chacun des huit ports
  const loop = installationOf({
    devices: [
      device('src', 'player'),
      device('sp', 'split'),
      device('jn', 'join'),
      device('stage', 'line-stage'),
    ],
    cables: [
      link('c1', XLR, 'src.out', 'sp.in'),
      link('c2', XLR, 'sp.a', 'jn.a'),
      link('c3', XLR, 'sp.b', 'jn.b'),
      link('c4', XLR, 'jn.out', 'stage.in'),
    ],
  });

  it('le calcul se termine et donne le niveau du réseau sur tous ses ports', () => {
    const state = evaluate(LINE_CATALOG, loop);
    for (const text of ['src.out', 'sp.in', 'sp.a', 'sp.b', 'jn.a', 'jn.b', 'jn.out', 'stage.in']) {
      expectLevel(portOf(state, text).peak, 3.1721, text);
      expect(portOf(state, text).signals, text).toHaveLength(1);
    }
  });

  it("une boucle n'ajoute ni source ni défaut : une seule sortie alimente le réseau", () => {
    const state = evaluate(LINE_CATALOG, loop);
    expect(state.faults).toEqual([]);
    expect(portOf(state, 'src.out').loadOhm).toBeCloseTo(10000, 6);
  });

  it('le résultat est le même à chaque appel, chemin compris', () => {
    expect(JSON.stringify(evaluate(LINE_CATALOG, loop))).toBe(
      JSON.stringify(evaluate(LINE_CATALOG, loop)),
    );
  });

  it('un couplage passif rebouclé sur lui-même, sans source : aucun signal, pas de blocage', () => {
    const installation = installationOf({
      devices: [device('ring', 'thru')],
      cables: [link('c1', XLR, 'ring.out', 'ring.in')],
    });
    const state = evaluate(LINE_CATALOG, installation);
    for (const text of ['ring.in', 'ring.out']) {
      expect(portOf(state, text).status, text).toBe('absent');
      expect(portOf(state, text).signals, text).toEqual([]);
    }
    expect(state.faults).toEqual([]);
  });
});

describe('boucle active : pas de blocage (partie 7, point 10)', () => {
  // « Une boucle passive ou active ne doit jamais empêcher evaluate de finir. Un signal ne repasse
  // pas deux fois par le même port ; le résultat reste déterministe. » Le contrat ne fixe pas les
  // niveaux d'une boucle active : ces tests contrôlent la fin du calcul, la forme de l'état et sa
  // stabilité, pas des valeurs.
  function expectSoundState(state: InstallationState, expectedPorts: string[]): void {
    expect(portNames(state)).toEqual(expectedPorts);
    for (const port of state.ports) {
      const name = `${port.device}.${port.port}`;
      for (const signal of port.signals) {
        expect(Number.isFinite(signal.peak), `${name} : crête finie`).toBe(true);
        expect(Number.isFinite(signal.mean), `${name} : niveau moyen fini`).toBe(true);
        // Un signal ne repasse pas deux fois par le même port : son chemin ne cite aucun port
        // deux fois.
        const steps = signal.path.map((step) => `${step.device}.${step.port}`);
        expect(new Set(steps).size, `${name} : chemin sans redite`).toBe(steps.length);
      }
    }
    expect(JSON.parse(JSON.stringify(state))).toEqual(state);
  }

  // Un étage actif dont la sortie revient sur sa propre entrée, sans aucune source.
  it('un étage actif rebouclé sur lui-même, sans source : aucun signal, pas de blocage', () => {
    const installation = installationOf({
      devices: [device('stage', 'line-stage')],
      cables: [link('c1', XLR, 'stage.out', 'stage.in')],
    });
    const state = evaluate(LINE_CATALOG, installation);
    expectSoundState(state, ['stage.in', 'stage.out']);
    for (const text of ['stage.in', 'stage.out']) {
      expect(portOf(state, text).status, text).toBe('absent');
      expect(portOf(state, text).signals, text).toEqual([]);
      expect(portOf(state, text).peak, text).toBeNull();
    }
  });

  // Larsen électrique : la source et la sortie de l'étage se rejoignent dans un couplage passif
  // qui alimente l'entrée de ce même étage.
  const feedback = installationOf({
    devices: [device('src', 'player'), device('jn', 'join'), device('stage', 'line-stage')],
    cables: [
      link('c1', XLR, 'src.out', 'jn.a'),
      link('c2', XLR, 'stage.out', 'jn.b'),
      link('c3', XLR, 'jn.out', 'stage.in'),
    ],
  });
  const FEEDBACK_PORTS = ['src.out', 'jn.a', 'jn.b', 'jn.out', 'stage.in', 'stage.out'];

  it('une sortie réinjectée dans sa propre entrée, avec une source : le calcul se termine', () => {
    const state = evaluate(LINE_CATALOG, feedback);
    expectSoundState(state, FEEDBACK_PORTS);
    // Le signal de la source arrive bien à l'entrée de l'étage.
    expect(portOf(state, 'stage.in').signals.map((signal) => signal.origin)).toContain('src');
  });

  it('boucle active : le résultat est le même à chaque appel', () => {
    expect(JSON.stringify(evaluate(LINE_CATALOG, feedback))).toBe(
      JSON.stringify(evaluate(LINE_CATALOG, feedback)),
    );
  });

  // Deux étages actifs en anneau, sans source.
  it('deux étages actifs en anneau, sans source : aucun signal, pas de blocage', () => {
    const installation = installationOf({
      devices: [device('stage-a', 'line-stage'), device('stage-b', 'line-stage')],
      cables: [
        link('c1', XLR, 'stage-a.out', 'stage-b.in'),
        link('c2', XLR, 'stage-b.out', 'stage-a.in'),
      ],
    });
    const state = evaluate(LINE_CATALOG, installation);
    expectSoundState(state, ['stage-a.in', 'stage-a.out', 'stage-b.in', 'stage-b.out']);
    for (const port of state.ports) {
      expect(port.status, `${port.device}.${port.port}`).toBe('absent');
    }
    expect(state.faults).toEqual([]);
  });
});

describe('une installation mécaniquement impossible est calculée telle quelle (contrat, 2.8)', () => {
  it('un câble jack « branché » sur des embases XLR : refusé au branchement, calculé par evaluate', () => {
    const cable = link('c1', JACK_TS, 'src.out', 'stage.in');
    const devices = [device('src', 'player'), device('stage', 'line-stage')];
    // Le contrôle mécanique le refuse...
    expect(checkConnection(LINE_CATALOG, installationOf({ devices }), cable).ok).toBe(false);
    // ... mais une installation chargée telle quelle est calculée.
    const state = evaluate(LINE_CATALOG, installationOf({ devices, cables: [cable] }));
    expectLevel(portOf(state, 'stage.in').peak, 3.1721, 'entrée');
  });

  // Deux câbles dans le même port : les deux entrées de 10 kΩ sont en parallèle.
  //   charge : 10000 × 10000 / 20000 = 5000 Ω
  //   perte : 20 log(5000 / 6000) = 20 × log10(0,833333) = -1,5836 dB
  //   niveau : 4 - 1,5836 = +2,4164 dBu
  it('deux câbles dans le même port : les deux charges sont comptées', () => {
    const installation = installationOf({
      devices: [
        device('src', 'player'),
        device('stage-a', 'line-stage'),
        device('stage-b', 'line-stage'),
      ],
      cables: [link('c1', XLR, 'src.out', 'stage-a.in'), link('c2', XLR, 'src.out', 'stage-b.in')],
    });
    expect(
      checkConnection(
        LINE_CATALOG,
        installationOf({
          devices: installation.devices,
          cables: [link('c1', XLR, 'src.out', 'stage-a.in')],
        }),
        link('c2', XLR, 'src.out', 'stage-b.in'),
      ),
    ).toMatchObject({
      ok: false,
      reason: 'port-occupied',
    });
    const state = evaluate(LINE_CATALOG, installation);
    expectLevel(portOf(state, 'stage-a.in').peak, 2.4164, 'entrée A');
    expectLevel(portOf(state, 'stage-b.in').peak, 2.4164, 'entrée B');
    expect(portOf(state, 'src.out').loadOhm).toBeCloseTo(5000, 6);
  });
});
