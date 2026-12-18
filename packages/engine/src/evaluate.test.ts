// Tests unitaires du calcul : cas que les tests d'acceptation (tests/l1-*.test.ts) laissent
// ouverts. Écrits par l'agent moteur avec son code, relus et adoptés par le testeur (contrat du
// lot L1, partie 8, point 42).
//
// La plupart vérifient une simplification écrite dans le contrat (partie 1.4) et dans
// docs/DECISIONS.md (D-033) ; le commentaire de chaque test la cite. Les autres vérifient
// un choix consigné au point 55 de la partie 8 (entrées invalides) ; leur commentaire y renvoie.
//
// Les appareils sont des DONNÉES DE TEST, choisies pour le calcul à la main ; ils ne décrivent
// aucun appareil réel. Les valeurs attendues sont posées à la main, jamais calculées par le code
// testé.
import { describe, expect, it } from 'vitest';
import type {
  CableDef,
  Catalog,
  DeviceInstance,
  EquipmentDef,
  Installation,
  InstallationState,
  PortDef,
  PortState,
  SignalKind,
  Stage,
} from './domain';
import { EngineError } from './errors';
import { evaluate } from './evaluate';

// Lot L2 (contrat du lot L2, parties 2.2 et 7.4 ; D-041, D-042) : trois réglages s'ajoutent aux
// sept du lot L1. Sans eux, le moteur lève une EngineError pour réglages incomplets (contrat du
// lot L1, partie 8, point 55).
const SETTINGS: Catalog['settings'] = {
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
};

function port(
  id: string,
  direction: 'in' | 'out',
  signal: SignalKind,
  impedanceOhm?: number,
): PortDef {
  const def: PortDef = { id, label: id, connector: 'xlr3', direction, signal, balanced: true };
  if (impedanceOhm !== undefined) {
    def.impedanceOhm = impedanceOhm;
  }
  return def;
}

function equipment(id: string, parts: Partial<EquipmentDef>): EquipmentDef {
  return {
    id,
    family: 'processing',
    label: `Appareil de test ${id}`,
    ports: [],
    params: [],
    behavior: 'test',
    paths: [],
    generators: [],
    phantomSupplies: [],
    assumptions: [],
    ...parts,
  };
}

// Source ligne : niveau à vide de +4 dBu à l'effort moyen, sans facteur de crête.
function source(id: string, impedanceOhm?: number, signal: SignalKind = 'line'): EquipmentDef {
  return equipment(id, {
    ports: [port('out', 'out', signal, impedanceOhm)],
    params: [
      {
        id: 'effort',
        label: 'Niveau de jeu',
        kind: 'enum',
        default: 'medium',
        options: [
          { value: 'low', label: 'Faible' },
          { value: 'medium', label: 'Moyen' },
          { value: 'high', label: 'Fort' },
        ],
      },
    ],
    generators: [{ kind: 'electric', port: 'out', profile: 'tone', effortParam: 'effort' }],
  });
}

// Étage actif : entrée de 10 kΩ, sortie de 100 Ω.
function stage(id: string, stages: Stage[] = [], signal: SignalKind = 'line'): EquipmentDef {
  return equipment(id, {
    ports: [port('in', 'in', signal, 10000), port('out', 'out', signal, 100)],
    paths: [{ from: 'in', to: 'out', coupling: 'active', stages }],
  });
}

// Couplage passif : chaque entrée reliée à chaque sortie par un fil.
function hub(id: string, inputs: string[], outputs: string[]): EquipmentDef {
  return equipment(id, {
    ports: [
      ...inputs.map((input) => port(input, 'in', 'line')),
      ...outputs.map((output) => port(output, 'out', 'line')),
    ],
    paths: inputs.flatMap((from) =>
      outputs.map((to) => ({
        from,
        to,
        coupling: 'passive' as const,
        transparent: true,
        stages: [],
      })),
    ),
  });
}

// Lot L2 (contrat du lot L2, partie 2.2) : un câble porte la liste de ses longueurs. Les câbles de
// ces tests mesurent 3 m.
const WIRE: CableDef = {
  id: 'wire',
  label: 'Câble de test',
  ends: [{ connector: 'xlr3' }, { connector: 'xlr3' }],
  balanced: true,
  lengthsM: [3],
};

function catalogOf(defs: EquipmentDef[]): Catalog {
  return {
    equipment: defs,
    cables: [WIRE],
    sourceProfiles: [
      {
        id: 'tone',
        label: 'Signal de test',
        kind: 'electric',
        unit: 'dBu',
        mean: { low: -6, medium: 4, high: 14 },
        crestDb: 0,
        assumptions: [],
      },
      {
        id: 'voice',
        label: 'Voix de test',
        kind: 'acoustic',
        unit: 'dB SPL',
        mean: { low: 84, medium: 94, high: 104 },
        crestDb: 0,
        assumptions: [],
      },
    ],
    settings: SETTINGS,
    // Lot L2 (contrat du lot L2, partie 2.2) : le catalogue porte « plans » ; evaluate ne les lit
    // pas.
    plans: [],
  };
}

function device(id: string, def: string, params: DeviceInstance['params'] = {}): DeviceInstance {
  return { id, def, params };
}

// Câbles écrits « appareil.port > appareil.port ».
function installationOf(devices: DeviceInstance[], links: string[] = []): Installation {
  return {
    devices,
    cables: links.map((text, index) => {
      const [from = '', to = ''] = text.split(' > ');
      const [fromDevice = '', fromPort = ''] = from.split('.');
      const [toDevice = '', toPort = ''] = to.split('.');
      return {
        id: `c${index + 1}`,
        def: 'wire',
        lengthM: 3,
        ends: [
          { device: fromDevice, port: fromPort },
          { device: toDevice, port: toPort },
        ],
      };
    }),
    acousticSources: [],
    placements: [],
  };
}

function portOf(state: InstallationState, text: string): PortState {
  const found = state.ports.find((candidate) => `${candidate.device}.${candidate.port}` === text);
  if (found === undefined) {
    throw new Error(`port « ${text} » absent de l'état calculé`);
  }
  return found;
}

function expectJsonSafe(state: InstallationState): void {
  expect(JSON.parse(JSON.stringify(state))).toStrictEqual(state);
}

// Mots anglais qui trahissent un message non traduit (même garde-fou que les tests d'acceptation).
const ENGLISH_WORDS =
  /\b(invalid|unknown|request|requests|expected|missing|unsupported|must|should|cannot|not|found|error|already|mismatch)\b/i;

// Contrat, partie 7, point 10 : « une boucle passive ou active ne doit jamais empêcher evaluate de
// finir. Un signal ne repasse pas deux fois par le même port ; le résultat reste déterministe. »
describe('boucles actives : le calcul se termine', () => {
  it("un étage rebouclé sur lui-même, sans source : aucun signal, l'état reste écrivable", () => {
    const state = evaluate(
      catalogOf([stage('boost', [{ kind: 'gain', db: 10 }])]),
      installationOf([device('b', 'boost')], ['b.out > b.in']),
    );
    expect(portOf(state, 'b.in').status).toBe('absent');
    expect(portOf(state, 'b.out').status).toBe('absent');
    expectJsonSafe(state);
  });

  // La sortie de l'étage (gain de 10 dB) revient sur le réseau de son entrée, où se trouve aussi la
  // source : un signal ne repasse pas deux fois par le même port, donc l'étage n'est traversé
  // qu'une fois.
  it("une sortie renvoyée sur sa propre entrée, avec du gain : l'étage n'est traversé qu'une fois", () => {
    const catalog = catalogOf([
      source('player', 100),
      stage('boost', [{ kind: 'gain', db: 10 }]),
      hub('join', ['a', 'b'], ['out']),
    ]);
    const installation = installationOf(
      [device('s', 'player'), device('j', 'join'), device('b', 'boost')],
      ['s.out > j.a', 'j.out > b.in', 'b.out > j.b'],
    );
    const state = evaluate(catalog, installation);
    const output = portOf(state, 'b.out');
    expect(output.signals).toHaveLength(1);
    expect(output.signals[0]?.path.map((step) => `${step.device}.${step.port}`)).toEqual([
      's.out',
      'j.a',
      'j.out',
      'b.in',
      'b.out',
    ]);
    // Deux sorties sur le même réseau : le défaut est signalé.
    expect(output.faults).toContain('outputs-in-parallel');
    expectJsonSafe(state);
    expect(JSON.stringify(evaluate(catalog, installation))).toBe(JSON.stringify(state));
  });

  it('une longue chaîne de 200 étages est calculée', () => {
    const count = 200;
    const devices = [device('s', 'player')];
    const links = ['s.out > e1.in'];
    for (let index = 1; index <= count; index += 1) {
      devices.push(device(`e${index}`, 'unity'));
      if (index < count) {
        links.push(`e${index}.out > e${index + 1}.in`);
      }
    }
    const state = evaluate(
      catalogOf([source('player', 100), stage('unity')]),
      installationOf(devices, links),
    );
    const last = portOf(state, `e${count}.out`);
    // 200 liaisons d'une sortie de 100 Ω sur une entrée de 10 kΩ (la source, puis 199 étages) ; la
    // sortie du dernier étage est à vide. Valeur posée à la main :
    //   une liaison : 20 log(10000 / 10100) = 20 × log10(0,990099) = 20 × -0,00432137 = -0,086427 dB
    //   200 liaisons : 200 × -0,086427 = -17,2855 dB
    //   niveau : 4 - 17,2855 = -13,2855 dBu
    expect(last.peak).toBeCloseTo(-13.2855, 3);
    // Chemin inclusif (partie 7, point 6) : le port de la source, puis deux ports par étage.
    expect(last.signals[0]?.path).toHaveLength(401);
  });
});

// Contrat, partie 1.4 : « sur un chemin passif, une coupure (mute) active ouvre le chemin : rien ne
// passe, et les ports en aval sont à l'état cut ».
describe('coupure sur un chemin passif', () => {
  const breaker = equipment('breaker', {
    ports: [port('in', 'in', 'line'), port('out', 'out', 'line')],
    params: [{ id: 'open', label: 'Coupure', kind: 'boolean', default: false }],
    paths: [
      {
        from: 'in',
        to: 'out',
        coupling: 'passive',
        transparent: true,
        stages: [{ kind: 'mute', when: { param: 'open' } }],
      },
    ],
  });
  const catalog = catalogOf([source('player', 1000), breaker, stage('unity')]);
  const rig = (open: boolean): Installation =>
    installationOf(
      [device('s', 'player'), device('k', 'breaker', { open }), device('e', 'unity')],
      ['s.out > k.in', 'k.out > e.in'],
    );

  // Fermé : c'est un fil. Source de 1 kΩ sur 10 kΩ : 4 + 20 log(10000 / 11000) = +3,1721 dBu.
  it('fermé, le chemin est un fil : la source est chargée par l’entrée', () => {
    const state = evaluate(catalog, rig(false));
    expect(portOf(state, 'e.in').peak).toBeCloseTo(3.1721, 3);
    expect(portOf(state, 's.out').loadOhm).toBeCloseTo(10000, 6);
  });

  // Ouvert : les deux côtés sont deux réseaux. La source n'est plus chargée (+4 dBu à vide) et
  // l'aval est « coupé », pas « absent ».
  it('ouvert, la source n’est plus chargée et l’aval est à l’état « cut »', () => {
    const state = evaluate(catalog, rig(true));
    expect(portOf(state, 's.out').peak).toBeCloseTo(4, 9);
    expect(portOf(state, 's.out').loadOhm).toBeNull();
    for (const text of ['k.out', 'e.in', 'e.out']) {
      expect(portOf(state, text).status, text).toBe('cut');
      expect(portOf(state, text).signals, text).toEqual([]);
      expect(portOf(state, text).peak, text).toBeNull();
    }
  });
});

describe('domaines', () => {
  // Contrat, partie 1.4 : « un câble entre un port analogique et un port numérique, ou vers un port
  // sans niveau audio, ne transporte aucun signal ». La source n'est donc pas chargée : +4 dBu.
  it('un câble entre une sortie analogique et une entrée numérique ne transporte rien', () => {
    const digitalIn = equipment('digital-in', {
      ports: [port('in', 'in', 'digital'), port('out', 'out', 'line', 100)],
      paths: [{ from: 'in', to: 'out', coupling: 'active', stages: [{ kind: 'dac' }] }],
    });
    const state = evaluate(
      catalogOf([source('player', 100), digitalIn]),
      installationOf([device('s', 'player'), device('d', 'digital-in')], ['s.out > d.in']),
    );
    expect(portOf(state, 's.out').peak).toBeCloseTo(4, 9);
    expect(portOf(state, 's.out').loadOhm).toBeNull();
    expect(portOf(state, 'd.in').status).toBe('absent');
    expect(portOf(state, 'd.out').status).toBe('absent');
  });

  // Contrat, partie 1.4 : « un chemin actif qui relie un port analogique à un port numérique sans
  // étage adc ou dac convertit quand même par l'alignement » (le schéma du contenu refuse cette
  // description, partie 8, point 35).
  //   +4 dBu, 100 Ω sur 10 kΩ : 4 - 0,0864 = +3,9136 dBu, ce qui correspond à
  //   3,9136 - 18 = -14,0864 dBFS.
  it('un chemin qui change de domaine sans étage de conversion est converti à sa sortie', () => {
    const converter = equipment('converter', {
      ports: [port('in', 'in', 'line', 10000), port('out', 'out', 'digital')],
      paths: [{ from: 'in', to: 'out', coupling: 'active', stages: [] }],
    });
    const state = evaluate(
      catalogOf([source('player', 100), converter]),
      installationOf([device('s', 'player'), device('c', 'converter')], ['s.out > c.in']),
    );
    expect(portOf(state, 'c.out').unit).toBe('dBFS');
    expect(portOf(state, 'c.out').peak).toBeCloseTo(-14.0864, 3);
  });
});

// Contrat, partie 1.4 : « une sortie sans impédance déclarée est une source de tension parfaite
// (0 Ω) ; une entrée sans impédance déclarée ne charge pas le réseau ».
describe('impédances absentes ou nulles', () => {
  // Source parfaite sur 10 kΩ : aucune perte, +4 dBu. La charge vue reste celle de l'entrée
  // (partie 7, point 4).
  //
  // Lot L2 (contrat du lot L2, partie 2.7 ; D-041) : le défaut « impedance » se lève sous 1 fois
  // l'impédance de la source, l'avertissement « loaded-source » entre 1 et 5 fois. Une charge de
  // 10 kΩ n'est inférieure ni à 1 × 0 Ω ni à 5 × 0 Ω : ni défaut ni avertissement.
  it('une source sans impédance déclarée ne perd rien, et ne porte jamais le défaut d’impédance', () => {
    const state = evaluate(
      catalogOf([source('ideal'), stage('unity')]),
      installationOf([device('s', 'ideal'), device('e', 'unity')], ['s.out > e.in']),
    );
    expect(portOf(state, 'e.in').peak).toBeCloseTo(4, 9);
    expect(portOf(state, 's.out').loadOhm).toBeCloseTo(10000, 6);
    expect(state.faults).toEqual([]);
    expect(portOf(state, 's.out').warnings).not.toContain('loaded-source');
    expect(portOf(state, 'e.in').warnings).not.toContain('loaded-source');
  });

  it('une entrée sans impédance déclarée ne charge pas la source', () => {
    const open = equipment('open-input', { ports: [port('in', 'in', 'line')] });
    const state = evaluate(
      catalogOf([source('player', 1000), open]),
      installationOf([device('s', 'player'), device('e', 'open-input')], ['s.out > e.in']),
    );
    expect(portOf(state, 'e.in').peak).toBeCloseTo(4, 9);
    expect(portOf(state, 's.out').loadOhm).toBeNull();
  });

  // Une source de 100 Ω en parallèle avec une source parfaite (0 Ω) : la source parfaite impose sa
  // tension (+4 dBu), et la source de 100 Ω débite dans 0 Ω (partie 7, point 4 : loadOhm compte
  // l'impédance des autres sorties du réseau).
  //
  // Contrat, partie 8, point 55 : « une source court-circuitée par une source parfaite n'a plus de
  // signal propre (loadOhm : 0) ». Son niveau serait infiniment bas ; l'état reste sérialisable
  // (ni valeur infinie ni NaN).
  it('une source court-circuitée par une source parfaite ne laisse aucun signal', () => {
    const state = evaluate(
      catalogOf([source('player', 100), source('ideal'), hub('join', ['a', 'b'], ['out'])]),
      installationOf(
        [device('a', 'player'), device('b', 'ideal'), device('j', 'join')],
        ['a.out > j.a', 'b.out > j.b'],
      ),
    );
    expect(portOf(state, 'j.out').signals.map((signal) => signal.origin)).toEqual(['b']);
    expect(portOf(state, 'j.out').peak).toBeCloseTo(4, 9);
    expect(portOf(state, 'a.out').loadOhm).toBe(0);
    expectJsonSafe(state);
  });
});

// Contrat, partie 1.4 : « un micro capte une seule source acoustique : placé devant plusieurs
// sources, il capte la plus forte à sa capsule ».
describe('micro placé devant plusieurs sources', () => {
  // Micro de 2 mV/Pa. Voix de 94 dB SPL à 1 m : placée à 1 m (94 dB SPL à la capsule) et à 0,5 m
  // (94 + 6,02 = 100,02 dB SPL). Le micro capte la plus forte : la seconde.
  it('il capte la source la plus forte à sa capsule', () => {
    const microphone = equipment('mic', {
      family: 'microphone',
      ports: [{ ...port('out', 'out', 'mic', 200), sensitivity: { value: 2, unit: 'mV/Pa' } }],
      generators: [{ kind: 'capsule', port: 'out' }],
    });
    const installation: Installation = {
      devices: [device('m', 'mic')],
      cables: [],
      acousticSources: [
        { id: 'far', profile: 'voice', effort: 'medium' },
        { id: 'near', profile: 'voice', effort: 'medium' },
      ],
      placements: [
        { source: 'far', microphone: 'm', distanceM: 1 },
        { source: 'near', microphone: 'm', distanceM: 0.5 },
      ],
    };
    const out = portOf(evaluate(catalogOf([microphone]), installation), 'm.out');
    expect(out.signals.map((signal) => signal.origin)).toEqual(['near']);
    // 2 mV/Pa à 94 dB SPL : 20 log(0,002 / 0,775) = -51,7654 dBu ; à 0,5 m : +20 log(2) =
    // +6,0206 dB ; -51,7654 + 6,0206 = -45,7448 dBu.
    expect(out.peak).toBeCloseTo(-45.7448, 3);
  });
});

// Erreur levée volontairement par le moteur : message en français, sans mot anglais. Le texte
// exact du message n'est pas vérifié : c'est un détail de rédaction du moteur.
function expectEngineError(run: () => unknown): void {
  let caught: unknown;
  try {
    run();
  } catch (error) {
    caught = error;
  }
  expect(caught).toBeInstanceOf(EngineError);
  if (!(caught instanceof EngineError)) {
    throw new Error('une erreur du moteur est attendue');
  }
  expect(caught.message.trim().length).toBeGreaterThan(0);
  expect(caught.message).not.toMatch(ENGLISH_WORDS);
}

// Contrat, partie 2.8 : « evaluate lève une erreur au message français si l'installation cite un
// appareil, un port, un câble, un profil ou un paramètre inconnu ». Partie 8, point 29 : une
// longueur de câble non finie est refusée.
//
// Contrat, partie 8, point 55 : « le moteur lève une EngineError pour deux appareils de même
// identifiant, un niveau de jeu hors liste ou des réglages incomplets ».
describe('valeurs inutilisables : erreur en français', () => {
  const catalog = catalogOf([source('player', 100), stage('unity')]);

  it.each([
    ['un niveau de jeu hors liste', installationOf([device('s', 'player', { effort: 'loud' })])],
    [
      'deux appareils de même identifiant',
      installationOf([device('s', 'player'), device('s', 'player')]),
    ],
    [
      'une longueur de câble qui est un texte',
      {
        ...installationOf([device('s', 'player'), device('e', 'unity')], ['s.out > e.in']),
        cables: [
          {
            id: 'c1',
            def: 'wire',
            lengthM: 'trois' as unknown as number,
            ends: [
              { device: 's', port: 'out' },
              { device: 'e', port: 'in' },
            ],
          },
        ],
      } satisfies Installation,
    ],
  ])('%s', (_what, installation) => {
    expectEngineError(() => evaluate(catalog, installation));
  });

  it('des réglages du moteur incomplets', () => {
    const broken = { ...catalog, settings: {} as Catalog['settings'] };
    expectEngineError(() => evaluate(broken, installationOf([device('s', 'player')])));
  });
});
