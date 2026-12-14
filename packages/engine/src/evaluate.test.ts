// Tests unitaires du calcul : cas que les tests d'acceptation (tests/l1-*.test.ts) laissent
// ouverts, et choix de conception du moteur qui ne sont pas écrits dans le contrat du lot L1.
//
// Les appareils sont des DONNÉES DE TEST, choisies pour le calcul à la main ; ils ne décrivent
// aucun appareil réel.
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
import { evaluate } from './evaluate';

const SETTINGS: Catalog['settings'] = {
  alignmentDbuAt0Dbfs: 18,
  targetPeakDbfs: { min: -18, max: -6 },
  targetPeakDbu: { min: 0, max: 9 },
  lowPeakBelowDbfs: -18,
  unbalancedMaxLengthM: 6,
  minLoadToSourceRatio: 5,
  minDistanceM: 0.05,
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

const WIRE: CableDef = {
  id: 'wire',
  label: 'Câble de test',
  ends: [{ connector: 'xlr3' }, { connector: 'xlr3' }],
  balanced: true,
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
    // Chaque liaison de 100 Ω sur 10 kΩ perd 20 log(10000 / 10100) = -0,0864 dB : 200 liaisons.
    expect(last.peak).toBeCloseTo(4 + count * 20 * Math.log10(10000 / 10100), 6);
    expect(last.signals[0]?.path).toHaveLength(1 + 2 * count);
  });
});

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

  // Chemin analogique vers numérique sans étage « adc » : la conversion est faite à la sortie.
  //   +4 dBu, 100 Ω sur 10 kΩ : 3,9136 dBu, qui correspond à 3,9136 - 18 = -14,0864 dBFS.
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

describe('impédances absentes ou nulles', () => {
  it('une source sans impédance déclarée ne perd rien, et ne porte jamais le défaut d’impédance', () => {
    const state = evaluate(
      catalogOf([source('ideal'), stage('unity')]),
      installationOf([device('s', 'ideal'), device('e', 'unity')], ['s.out > e.in']),
    );
    expect(portOf(state, 'e.in').peak).toBeCloseTo(4, 9);
    expect(portOf(state, 's.out').loadOhm).toBeCloseTo(10000, 6);
    expect(state.faults).toEqual([]);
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
  // tension, le signal de l'autre disparaît. Aucune valeur infinie dans l'état.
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
    // -51,7654 dBu à 94 dB SPL, plus 6,0206 dB.
    expect(out.peak).toBeCloseTo(-45.7448, 3);
  });
});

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
    expect(() => evaluate(catalog, installation)).toThrow(/inutilisable|même identifiant/);
  });

  it('des réglages du moteur incomplets', () => {
    const broken = { ...catalog, settings: {} as Catalog['settings'] };
    expect(() => evaluate(broken, installationOf([device('s', 'player')]))).toThrow(
      /Valeur inutilisable/,
    );
  });
});
