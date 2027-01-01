// Tests d'acceptation du lot L2 : précisions du 17/12/2026 pour le moteur (contrat du lot L2,
// partie 8, point 1 et partie 8.3).
//
//   - Point 1 : le port d'entrée d'un chemin passif peut déclarer une impédance. Elle se met en
//     parallèle avec la charge ramenée par le chemin. Sans impédance déclarée, rien ne change.
//     Cas visé : l'enceinte active (10 kΩ, avec un renvoi en parallèle).
//   - Partie 8.3 (O-18) : deux cas restés sans preuve au lot L1. L'alignement dans la conversion
//     d'un niveau maximal écrit dans l'unité de l'autre domaine ; la polarité d'un chemin passif
//     parcouru à rebours.
//
// Les appareils sont des DONNÉES DE TEST. Les niveaux sont posés à la main : pont diviseur
// 20 log(charge / (source + charge)), deux impédances en parallèle a × b / (a + b), transformateur
// n:1 (tension divisée par n, impédance vue du primaire multipliée par n²).
import { describe, expect, it } from 'vitest';
import { evaluate } from '@labo-sono/engine';
import type {
  Catalog,
  EngineSettings,
  EquipmentDef,
  InstallationState,
  Level,
  PortDef,
} from '@labo-sono/engine';
import {
  XLR,
  XLR_CROSSED,
  activeStage,
  adConverter,
  catalogOf,
  device,
  electricProfile,
  electricSource,
  expectLevel,
  installationOf,
  link,
  passiveBox,
  passiveDi,
  portOf,
  preamp,
  withSettings,
} from './support/l1-fixtures';

// Profils : « tone », +4 dBu à l'effort moyen (+14 à l'effort fort) ; « soft », -10 dBu. Facteur de
// crête nul : la crête vaut le niveau moyen.
const PROFILES = [electricProfile('tone', 4), electricProfile('soft', -10)];

function catalogWith(equipment: EquipmentDef[], overrides: Partial<EngineSettings> = {}): Catalog {
  return withSettings(catalogOf(equipment, PROFILES), overrides);
}

function codesOf(state: InstallationState): string[] {
  return state.faults.map((fault) => fault.code);
}

// Remplace un port d'une description de test.
function withPort(
  def: EquipmentDef,
  portId: string,
  change: (port: PortDef) => PortDef,
): EquipmentDef {
  return { ...def, ports: def.ports.map((port) => (port.id === portId ? change(port) : port)) };
}

// ---------------------------------------------------------------------------------------------
// Partie 8, point 1 : entrée d'un chemin passif qui déclare son impédance
// ---------------------------------------------------------------------------------------------

// Enceinte active de test : entrée ligne « in », renvoi « thru », reliés par un chemin passif
// transparent, sans étage. L'entrée déclare ou non son impédance.
function activeSpeaker(id: string, inOhm?: number): EquipmentDef {
  const input: PortDef = {
    id: 'in',
    label: 'Entrée',
    connector: 'xlr3',
    gender: 'female',
    direction: 'in',
    signal: 'line',
    balanced: true,
  };
  if (inOhm !== undefined) {
    input.impedanceOhm = inOhm;
  }
  return {
    id,
    family: 'loudspeaker',
    label: `Enceinte active de test ${id}`,
    ports: [
      input,
      {
        id: 'thru',
        label: 'Renvoi',
        connector: 'xlr3',
        gender: 'male',
        direction: 'out',
        signal: 'line',
        balanced: true,
      },
    ],
    params: [],
    behavior: 'test-active-speaker',
    paths: [{ from: 'in', to: 'thru', coupling: 'passive', transparent: true, stages: [] }],
    generators: [],
    phantomSupplies: [],
    assumptions: [],
  };
}

describe('entrée d’un chemin passif qui déclare son impédance (partie 8, point 1)', () => {
  const equipment = [
    electricSource({ id: 'source-100', profile: 'tone', impedanceOhm: 100 }),
    electricSource({ id: 'source-200', profile: 'tone', impedanceOhm: 200 }),
    activeSpeaker('spk', 10000),
    activeSpeaker('bare'),
    activeStage({ id: 'stage' }),
  ];

  // Source de +4 dBu (100 Ω) suivie d'une chaîne d'enceintes : la sortie de la source va à l'entrée
  // de la première, le renvoi de chacune à l'entrée de la suivante.
  function chain(defs: string[], source = 'source-100'): InstallationState {
    const names = defs.map((_def, index) => `sp-${index + 1}`);
    return evaluate(
      catalogWith(equipment),
      installationOf({
        devices: [
          device('src', source),
          ...defs.map((def, index) => device(names[index] ?? '', def)),
        ],
        cables: names.map((name, index) =>
          link(
            `c${index + 1}`,
            XLR,
            index === 0 ? 'src.out' : `${names[index - 1] ?? ''}.thru`,
            `${name}.in`,
          ),
        ),
      }),
    );
  }

  // Charge : les 10 kΩ de l'entrée ; rien derrière le renvoi.
  //   niveau : 4 + 20 log(10000 / 10100) = 3,9136 dBu, sur tout le réseau.
  it('enceinte active seule : la source voit les 10 kΩ de l’entrée', () => {
    const state = chain(['spk']);
    expect(portOf(state, 'src.out').loadOhm).toBeCloseTo(10000, 6);
    const expected = 4 + 20 * Math.log10(10000 / 10100);
    expect(expected).toBeCloseTo(3.9136, 4);
    for (const name of ['src.out', 'sp-1.in', 'sp-1.thru']) {
      expectLevel(portOf(state, name).peak, expected, name);
      expect(portOf(state, name).status, name).toBe('ok');
    }
    expect(state.faults).toEqual([]);
  });

  // Deux entrées de 10 kΩ en parallèle : 10000 × 10000 / 20000 = 5000 Ω.
  //   niveau : 4 + 20 log(5000 / 5100) = 3,8280 dBu, sur tout le réseau.
  it('deux enceintes actives chaînées par le renvoi : charge de 5 kΩ vue par la source', () => {
    const state = chain(['spk', 'spk']);
    expect(portOf(state, 'src.out').loadOhm).toBeCloseTo(5000, 6);
    const expected = 4 + 20 * Math.log10(5000 / 5100);
    expect(expected).toBeCloseTo(3.828, 3);
    for (const name of ['src.out', 'sp-1.in', 'sp-1.thru', 'sp-2.in', 'sp-2.thru']) {
      expectLevel(portOf(state, name).peak, expected, name);
      expect(portOf(state, name).status, name).toBe('ok');
    }
    // Le renvoi n'est pas une source : pas de sorties en parallèle ; rapport de 50 : rien à signaler.
    expect(state.faults).toEqual([]);
    expect(portOf(state, 'src.out').warnings).toEqual([]);
    expect(portOf(state, 'sp-2.in').signals.map((signal) => signal.origin)).toEqual(['src']);
  });

  // Trois entrées de 10 kΩ en parallèle : 3333,33 Ω ; 4 + 20 log(3333,33 / 3433,33) = 3,7433 dBu.
  it('trois enceintes chaînées : 3,33 kΩ', () => {
    const state = chain(['spk', 'spk', 'spk']);
    expect(portOf(state, 'src.out').loadOhm).toBeCloseTo(10000 / 3, 6);
    expectLevel(
      portOf(state, 'sp-3.in').peak,
      4 + 20 * Math.log10(10000 / 3 / (10000 / 3 + 100)),
      'sp-3.in',
    );
  });

  it('sans impédance déclarée, rien ne change : l’entrée passive seule ne charge pas la source', () => {
    const state = chain(['bare']);
    expect(portOf(state, 'src.out').loadOhm).toBeNull();
    for (const name of ['src.out', 'sp-1.in', 'sp-1.thru']) {
      expectLevel(portOf(state, name).peak, 4, name);
    }
    expect(state.faults).toEqual([]);
  });

  // Une entrée passive sans impédance, puis un étage ligne de 10 kΩ sur son renvoi : la charge est
  // celle que le chemin ramène, 10 kΩ, comme au lot L1.
  it('sans impédance déclarée, la charge est celle que le chemin ramène', () => {
    const state = evaluate(
      catalogWith(equipment),
      installationOf({
        devices: [device('src', 'source-100'), device('sp', 'bare'), device('st', 'stage')],
        cables: [link('c1', XLR, 'src.out', 'sp.in'), link('c2', XLR, 'sp.thru', 'st.in')],
      }),
    );
    expect(portOf(state, 'src.out').loadOhm).toBeCloseTo(10000, 6);
    expectLevel(portOf(state, 'st.in').peak, 4 + 20 * Math.log10(10000 / 10100), 'st.in');
  });

  // Une entrée passive sans impédance, puis une enceinte active de 10 kΩ sur son renvoi : seule la
  // seconde charge la source.
  it('une entrée sans impédance suivie d’une entrée de 10 kΩ : 10 kΩ', () => {
    const state = chain(['bare', 'spk']);
    expect(portOf(state, 'src.out').loadOhm).toBeCloseTo(10000, 6);
    expectLevel(portOf(state, 'sp-2.in').peak, 4 + 20 * Math.log10(10000 / 10100), 'sp-2.in');
  });

  // Enceinte active (10 kΩ), puis un étage ligne de 10 kΩ sur son renvoi : l'impédance déclarée
  // s'ajoute en parallèle à la charge ramenée par le chemin, 5 kΩ.
  it('l’impédance déclarée se met en parallèle avec la charge branchée sur le renvoi', () => {
    const state = evaluate(
      catalogWith(equipment),
      installationOf({
        devices: [device('src', 'source-100'), device('sp', 'spk'), device('st', 'stage')],
        cables: [link('c1', XLR, 'src.out', 'sp.in'), link('c2', XLR, 'sp.thru', 'st.in')],
      }),
    );
    expect(portOf(state, 'src.out').loadOhm).toBeCloseTo(5000, 6);
    expectLevel(portOf(state, 'st.in').peak, 4 + 20 * Math.log10(5000 / 5100), 'st.in');
    expect(state.faults).toEqual([]);
  });

  // À travers un transformateur. Guitare de -10 dBu et 10 kΩ, boîte de direct 10:1 dont l'entrée
  // déclare 100 kΩ, préampli de 2 kΩ au secondaire :
  //   charge ramenée au primaire : 2000 × 10² = 200 kΩ ;
  //   en parallèle avec 100 kΩ : 200 × 100 / 300 = 66,667 kΩ ;
  //   au primaire : -10 + 20 log(66667 / 76667) = -11,2140 dBu (-11,21396) ;
  //   au secondaire : 20 dB de moins, -31,2140 dBu.
  // Sans impédance déclarée : -10 + 20 log(200 / 210) = -10,4238 dBu, puis -30,4238 dBu.
  it('à travers un transformateur : en parallèle avec la charge ramenée au primaire', () => {
    const run = (di: EquipmentDef): InstallationState =>
      evaluate(
        catalogWith([
          electricSource({ id: 'gtr', profile: 'soft', signal: 'instrument', impedanceOhm: 10000 }),
          di,
          preamp({ id: 'pre' }),
        ]),
        installationOf({
          devices: [device('g', 'gtr'), device('d', 'di'), device('p', 'pre')],
          cables: [link('c1', XLR, 'g.out', 'd.in'), link('c2', XLR, 'd.out', 'p.in')],
        }),
      );
    const declared = run(
      withPort(passiveDi('di', 10), 'in', (port) => ({ ...port, impedanceOhm: 100000 })),
    );
    const parallelOhm = (200000 * 100000) / 300000;
    expect(portOf(declared, 'g.out').loadOhm).toBeCloseTo(parallelOhm, 3);
    const primary = -10 + 20 * Math.log10(parallelOhm / (parallelOhm + 10000));
    expect(primary).toBeCloseTo(-11.214, 3);
    expectLevel(portOf(declared, 'g.out').peak, primary, 'g.out');
    expectLevel(portOf(declared, 'd.in').peak, primary, 'd.in');
    expectLevel(portOf(declared, 'd.out').peak, primary - 20, 'd.out');
    expectLevel(portOf(declared, 'p.in').peak, primary - 20, 'p.in');

    const bare = run(passiveDi('di', 10));
    expect(portOf(bare, 'g.out').loadOhm).toBeCloseTo(200000, 3);
    expectLevel(portOf(bare, 'p.in').peak, -10 + 20 * Math.log10(200 / 210) - 20, 'p.in');
  });

  // Partie 8, point 12 : la charge du rapport « charge / source » est la charge totale, entrées
  // passives comprises. Source de 200 Ω :
  //   entrée passive de 1 kΩ et étage de 4 kΩ sur le renvoi : 800 Ω, rapport de 4 : avertissement ;
  //   entrée passive de 1,5 kΩ et étage de 3 kΩ : 1000 Ω, rapport de 5 exactement : rien ;
  //   entrée passive sans impédance et étage de 4 kΩ : rapport de 20 : rien ;
  //   entrée passive de 100 Ω seule : rapport de 0,5 : défaut « impedance ».
  it('l’impédance déclarée compte dans le rapport de « loaded-source » et du défaut « impedance »', () => {
    const run = (inOhm: number | undefined, stageOhm: number | null): InstallationState =>
      evaluate(
        catalogWith([
          electricSource({ id: 'source-200', profile: 'tone', impedanceOhm: 200 }),
          activeSpeaker('box', inOhm),
          activeStage({ id: 'input', impedanceOhm: stageOhm ?? 10000 }),
        ]),
        installationOf({
          devices: [device('src', 'source-200'), device('b', 'box'), device('dut', 'input')],
          cables: [
            link('c1', XLR, 'src.out', 'b.in'),
            ...(stageOhm === null ? [] : [link('c2', XLR, 'b.thru', 'dut.in')]),
          ],
        }),
      );
    const warned = run(1000, 4000);
    expect(portOf(warned, 'src.out').loadOhm).toBeCloseTo(800, 6);
    expect(portOf(warned, 'src.out').warnings).toContain('loaded-source');
    expect(portOf(warned, 'dut.in').warnings).toContain('loaded-source');
    expect(codesOf(warned)).not.toContain('impedance');

    const exact = run(1500, 3000);
    expect(portOf(exact, 'src.out').loadOhm).toBeCloseTo(1000, 6);
    expect(portOf(exact, 'src.out').warnings).toEqual([]);
    expect(exact.faults).toEqual([]);

    const bare = run(undefined, 4000);
    expect(portOf(bare, 'src.out').warnings).toEqual([]);

    const shorted = run(100, null);
    expect(portOf(shorted, 'src.out').loadOhm).toBeCloseTo(100, 6);
    expect(portOf(shorted, 'src.out').faults).toContain('impedance');
    expect(portOf(shorted, 'src.out').warnings).not.toContain('loaded-source');
  });

  // Partie 8, point 25 : « elle porte les défauts et les avertissements de son réseau comme toute
  // autre entrée ». Source de 200 Ω :
  //   entrée passive de 800 Ω seule : rapport de 4, avertissement « loaded-source » sur la sortie
  //   et sur l'entrée ;
  //   entrée passive de 100 Ω seule : rapport de 0,5, défaut « impedance » sur la sortie et sur
  //   l'entrée ;
  //   entrée passive de 10 kΩ seule : rapport de 50, ni l'un ni l'autre.
  describe('l’entrée passive qui déclare son impédance porte les défauts et avertissements de son réseau', () => {
    const alone = (inOhm: number): InstallationState =>
      evaluate(
        catalogWith([
          electricSource({ id: 'source-200', profile: 'tone', impedanceOhm: 200 }),
          activeSpeaker('box', inOhm),
        ]),
        installationOf({
          devices: [device('src', 'source-200'), device('b', 'box')],
          cables: [link('c1', XLR, 'src.out', 'b.in')],
        }),
      );

    it('rapport de 4 : avertissement « loaded-source » sur la sortie et sur l’entrée passive', () => {
      const state = alone(800);
      expect(portOf(state, 'src.out').loadOhm).toBeCloseTo(800, 6);
      expect(portOf(state, 'src.out').warnings).toContain('loaded-source');
      expect(portOf(state, 'b.in').warnings).toContain('loaded-source');
      expect(portOf(state, 'b.in').faults).not.toContain('impedance');
      expect(codesOf(state)).not.toContain('impedance');
    });

    it('rapport de 0,5 : défaut « impedance » sur la sortie et sur l’entrée passive', () => {
      const state = alone(100);
      expect(portOf(state, 'src.out').faults).toContain('impedance');
      expect(portOf(state, 'b.in').faults).toContain('impedance');
      expect(portOf(state, 'b.in').warnings).not.toContain('loaded-source');
      const report = state.faults.find((fault) => fault.code === 'impedance');
      expect(report?.ports).toContainEqual({ device: 'src', port: 'out' });
      expect(report?.ports).toContainEqual({ device: 'b', port: 'in' });
    });

    it('rapport de 50 : ni défaut ni avertissement sur l’entrée passive', () => {
      const state = alone(10000);
      expect(portOf(state, 'b.in').faults).toEqual([]);
      expect(portOf(state, 'b.in').warnings).toEqual([]);
      expect(state.faults).toEqual([]);
    });

    // Deux enceintes de 1 kΩ chaînées : 500 Ω, rapport de 2,5. Les deux entrées sont sur le même
    // réseau électrique (le renvoi est un fil) : toutes deux portent l'avertissement.
    it('deux entrées passives chaînées : l’avertissement est porté par les deux', () => {
      const state = evaluate(
        catalogWith([
          electricSource({ id: 'source-200', profile: 'tone', impedanceOhm: 200 }),
          activeSpeaker('box', 1000),
        ]),
        installationOf({
          devices: [device('src', 'source-200'), device('b1', 'box'), device('b2', 'box')],
          cables: [link('c1', XLR, 'src.out', 'b1.in'), link('c2', XLR, 'b1.thru', 'b2.in')],
        }),
      );
      expect(portOf(state, 'src.out').loadOhm).toBeCloseTo(500, 6);
      expect(portOf(state, 'src.out').warnings).toContain('loaded-source');
      expect(portOf(state, 'b1.in').warnings).toContain('loaded-source');
      expect(portOf(state, 'b2.in').warnings).toContain('loaded-source');
    });
  });

  it('la description n’est pas refusée : aucune exception pour une entrée passive de 10 kΩ', () => {
    expect(() => chain(['spk', 'bare', 'spk'])).not.toThrow();
  });

  // Partie 8, point 25, seconde phrase : « Une impédance déclarée sur la sortie d'un chemin passif
  // garde le traitement du lot L1. » Seul le port d'entrée du chemin (point 1) devient une charge ;
  // le port de sortie, même s'il déclare une impédance, n'en est pas une.
  //
  // Boîtier passif dont le renvoi « thru » déclare 50 Ω et dont l'entrée ne déclare rien. Source de
  // 100 Ω, +4 dBu à vide. Si les 50 Ω comptaient comme charge, le rapport serait de 0,5 (défaut
  // « impedance ») et le niveau tomberait à 4 + 20 log(50 / 150) = -5,54 dBu.
  describe('la sortie d’un chemin passif qui déclare une impédance n’est pas une charge', () => {
    const outputDeclares = withPort(activeSpeaker('out-z'), 'thru', (port) => ({
      ...port,
      impedanceOhm: 50,
    }));
    const rig = (withStage: boolean): InstallationState =>
      evaluate(
        catalogWith([
          electricSource({ id: 'source-100', profile: 'tone', impedanceOhm: 100 }),
          outputDeclares,
          activeStage({ id: 'stage' }),
        ]),
        installationOf({
          devices: [device('src', 'source-100'), device('b', 'out-z'), device('st', 'stage')],
          cables: [
            link('c1', XLR, 'src.out', 'b.in'),
            ...(withStage ? [link('c2', XLR, 'b.thru', 'st.in')] : []),
          ],
        }),
      );

    // Rien derrière le renvoi : la source ne débite dans rien, elle garde son niveau à vide.
    it('seule derrière la source : aucune charge, niveau à vide, ni défaut ni avertissement', () => {
      const state = rig(false);
      expect(portOf(state, 'src.out').loadOhm).toBeNull();
      for (const name of ['src.out', 'b.in', 'b.thru']) {
        expectLevel(portOf(state, name).peak, 4, name);
        expect(portOf(state, name).faults, name).toEqual([]);
        expect(portOf(state, name).warnings, name).toEqual([]);
      }
      expect(state.faults).toEqual([]);
    });

    // Un étage ligne de 10 kΩ sur le renvoi : la charge est celle que le chemin ramène, 10 kΩ, et
    // non 10 kΩ en parallèle avec 50 Ω (49,75 Ω).
    //   niveau : 4 + 20 log(10000 / 10100) = 3,9136 dBu ; rapport de 100 : rien à signaler.
    it('suivie d’un étage de 10 kΩ : la source voit 10 kΩ, pas 10 kΩ en parallèle avec les 50 Ω', () => {
      const state = rig(true);
      expect(portOf(state, 'src.out').loadOhm).toBeCloseTo(10000, 6);
      const expected = 4 + 20 * Math.log10(10000 / 10100);
      for (const name of ['src.out', 'b.in', 'b.thru', 'st.in']) {
        expectLevel(portOf(state, name).peak, expected, name);
        expect(portOf(state, name).faults, name).toEqual([]);
        expect(portOf(state, name).warnings, name).toEqual([]);
      }
      expect(state.faults).toEqual([]);
    });
  });
});

// ---------------------------------------------------------------------------------------------
// Partie 8.3 (O-18) : alignement dans la conversion d'un niveau maximal
// ---------------------------------------------------------------------------------------------

describe('niveau maximal écrit dans l’unité de l’autre domaine : conversion par l’alignement (O-18)', () => {
  const source = electricSource({ id: 'source-100', profile: 'tone', impedanceOhm: 100 });
  // Niveau présent sur une entrée de 10 kΩ, source de 100 Ω : niveau à vide - 0,0864 dB.
  const inputLoss = 20 * Math.log10(10000 / 10100);

  function run(
    dut: EquipmentDef,
    effort: 'medium' | 'high',
    alignmentDbuAt0Dbfs: number,
  ): InstallationState {
    return evaluate(
      catalogWith([source, dut], { alignmentDbuAt0Dbfs }),
      installationOf({
        devices: [device('src', 'source-100', { effort }), device('dut', dut.id)],
        cables: [link('c1', XLR, 'src.out', 'dut.in')],
      }),
    );
  }

  const withMaxLevel = (def: EquipmentDef, portId: string, maxLevel: Level): EquipmentDef =>
    withPort(def, portId, (port) => ({ ...port, maxLevel }));

  // Entrée ligne analogique dont le niveau maximal est écrit en dBFS : -10 dBFS.
  //   alignement de 18 dBu : limite à -10 + 18 = +8 dBu ; alignement de 24 dBu : +14 dBu.
  // Source à l'effort fort : 14 - 0,0864 = 13,9136 dBu à l'entrée.
  //   limite de +8 dBu : la crête est bornée à +8 dBu, état « clipping » ;
  //   limite de +14 dBu : 13,9136 dBu, sous la limite, pas d'écrêtage.
  it('entrée analogique, maximum de -10 dBFS : +8 dBu à l’alignement de 18, +14 dBu à l’alignement de 24', () => {
    const dut = withMaxLevel(activeStage({ id: 'input' }), 'in', { value: -10, unit: 'dBFS' });
    const at18 = run(dut, 'high', 18);
    expectLevel(portOf(at18, 'dut.in').peak, 8, 'alignement de 18 dBu');
    expect(portOf(at18, 'dut.in').status).toBe('clipping');
    expect(portOf(at18, 'dut.in').signals[0]?.clipped).toBe(true);

    const at24 = run(dut, 'high', 24);
    expectLevel(portOf(at24, 'dut.in').peak, 14 + inputLoss, 'alignement de 24 dBu');
    expect(portOf(at24, 'dut.in').status).toBe('ok');
    expect(portOf(at24, 'dut.in').signals[0]?.clipped).toBe(false);
  });

  // Sortie ligne analogique dont le niveau maximal est écrit en dBFS : 0 dBFS, après un gain de
  // 6 dB. Source à l'effort fort : 13,9136 + 6 = 19,9136 dBu à vide en sortie.
  //   alignement de 18 dBu : limite à +18 dBu, crête bornée, « clipping » ;
  //   alignement de 24 dBu : limite à +24 dBu, 19,9136 dBu, pas d'écrêtage.
  it('sortie analogique, maximum de 0 dBFS : +18 dBu à l’alignement de 18, +24 dBu à l’alignement de 24', () => {
    const dut = withMaxLevel(
      activeStage({ id: 'booster', stages: [{ kind: 'gain', db: 6 }] }),
      'out',
      { value: 0, unit: 'dBFS' },
    );
    const at18 = run(dut, 'high', 18);
    expectLevel(portOf(at18, 'dut.out').peak, 18, 'alignement de 18 dBu');
    expect(portOf(at18, 'dut.out').status).toBe('clipping');

    const at24 = run(dut, 'high', 24);
    expectLevel(portOf(at24, 'dut.out').peak, 14 + inputLoss + 6, 'alignement de 24 dBu');
    expect(portOf(at24, 'dut.out').status).not.toBe('clipping');
    expect(portOf(at24, 'dut.out').signals[0]?.clipped).toBe(false);
  });

  // Sortie numérique d'un convertisseur dont le niveau maximal est écrit en dBu : +12 dBu.
  //   alignement de 18 dBu : limite à 12 - 18 = -6 dBFS ; alignement de 24 dBu : -12 dBFS.
  // Effort fort : 13,9136 dBu, soit -4,0864 dBFS (alignement de 18) ou -10,0864 dBFS (24) : au-
  // dessus de la limite dans les deux cas, la crête est bornée à la limite.
  // Effort moyen, alignement de 18 : 3,9136 - 18 = -14,0864 dBFS, sous la limite de -6 dBFS.
  it('sortie numérique, maximum de +12 dBu : -6 dBFS à l’alignement de 18, -12 dBFS à l’alignement de 24', () => {
    const dut = withMaxLevel(adConverter('adc'), 'out', { value: 12, unit: 'dBu' });
    const at18 = run(dut, 'high', 18);
    expectLevel(portOf(at18, 'dut.out').peak, -6, 'alignement de 18 dBu');
    expect(portOf(at18, 'dut.out').status).toBe('clipping');

    const at24 = run(dut, 'high', 24);
    expectLevel(portOf(at24, 'dut.out').peak, -12, 'alignement de 24 dBu');
    expect(portOf(at24, 'dut.out').status).toBe('clipping');

    const quiet = run(dut, 'medium', 18);
    expectLevel(portOf(quiet, 'dut.out').peak, 4 + inputLoss - 18, 'effort moyen');
    expect(portOf(quiet, 'dut.out').status).toBe('ok');
    expect(portOf(quiet, 'dut.out').signals[0]?.clipped).toBe(false);
  });

  // Le même, écrit en dBV : +10 dBV = 10 + 20 log(1 / 0,775) = 12,2140 dBu.
  //   alignement de 18 dBu : -5,7860 dBFS ; alignement de 24 dBu : -11,7860 dBFS.
  it('sortie numérique, maximum de +10 dBV : -5,786 dBFS à l’alignement de 18, -11,786 dBFS à l’alignement de 24', () => {
    const dut = withMaxLevel(adConverter('adc'), 'out', { value: 10, unit: 'dBV' });
    const limitDbu = 10 + 20 * Math.log10(1 / 0.775);
    expect(limitDbu).toBeCloseTo(12.214, 3);
    expectLevel(portOf(run(dut, 'high', 18), 'dut.out').peak, limitDbu - 18, 'alignement de 18');
    expectLevel(portOf(run(dut, 'high', 24), 'dut.out').peak, limitDbu - 24, 'alignement de 24');
  });

  // Témoin : écrit dans l'unité de son domaine, le niveau maximal ne dépend pas de l'alignement.
  it('témoin : un maximum de +8 dBu sur une entrée analogique borne à +8 dBu, quel que soit l’alignement', () => {
    const dut = activeStage({ id: 'input', inMaxLevelDbu: 8 });
    expectLevel(portOf(run(dut, 'high', 18), 'dut.in').peak, 8, 'alignement de 18');
    expectLevel(portOf(run(dut, 'high', 24), 'dut.in').peak, 8, 'alignement de 24');
  });
});

// ---------------------------------------------------------------------------------------------
// Partie 8.3 (O-18) : polarité d'un chemin passif parcouru à rebours
// ---------------------------------------------------------------------------------------------

describe('polarité d’un chemin passif parcouru à rebours (O-18)', () => {
  // Boîtier passif dont le chemin « in » vers « out » inverse la polarité, sans réglage.
  const inverter = passiveBox({
    id: 'inverter',
    inSignal: 'line',
    transparent: true,
    stages: [{ kind: 'polarity' }],
  });
  const wire = passiveBox({ id: 'wire', inSignal: 'line', transparent: true });
  const equipment = [
    electricSource({ id: 'source-100', profile: 'tone', impedanceOhm: 100 }),
    inverter,
    wire,
    activeStage({ id: 'stage' }),
  ];

  // Le calcul ne refait pas le contrôle mécanique des branchements (lot L1) : la source est posée
  // telle quelle sur la sortie du boîtier, l'étage sur son entrée. Le signal parcourt le chemin de
  // « out » vers « in ».
  function backwards(box: string, cable = XLR): InstallationState {
    return evaluate(
      catalogWith(equipment),
      installationOf({
        devices: [device('src', 'source-100'), device('b', box), device('st', 'stage')],
        cables: [link('c1', cable, 'src.out', 'b.out'), link('c2', XLR, 'b.in', 'st.in')],
      }),
    );
  }

  function forwards(box: string): InstallationState {
    return evaluate(
      catalogWith(equipment),
      installationOf({
        devices: [device('src', 'source-100'), device('b', box), device('st', 'stage')],
        cables: [link('c1', XLR, 'src.out', 'b.in'), link('c2', XLR, 'b.out', 'st.in')],
      }),
    );
  }

  const inverted = (state: InstallationState, name: string): boolean[] =>
    portOf(state, name).signals.map((signal) => signal.polarityInverted);

  it('témoin : dans le sens du chemin, la polarité est inversée après le boîtier', () => {
    const state = forwards('inverter');
    expect(inverted(state, 'b.in')).toEqual([false]);
    expect(inverted(state, 'b.out')).toEqual([true]);
    expect(inverted(state, 'st.in')).toEqual([true]);
  });

  it('à rebours, de « out » vers « in » : la polarité est inversée de la même façon', () => {
    const state = backwards('inverter');
    // Le trajet passe bien par la sortie du boîtier, puis par son entrée.
    expect(portOf(state, 'st.in').signals[0]?.path).toEqual([
      { device: 'src', port: 'out' },
      { device: 'b', port: 'out' },
      { device: 'b', port: 'in' },
      { device: 'st', port: 'in' },
    ]);
    expect(inverted(state, 'src.out')).toEqual([false]);
    expect(inverted(state, 'b.out')).toEqual([false]);
    expect(inverted(state, 'b.in')).toEqual([true]);
    expect(inverted(state, 'st.in')).toEqual([true]);
    // Le niveau, lui, ne dépend pas du sens : 4 + 20 log(10000 / 10100) = 3,9136 dBu.
    expectLevel(portOf(state, 'st.in').peak, 4 + 20 * Math.log10(10000 / 10100), 'st.in');
  });

  it('à rebours : le défaut « polarity-inverted » est porté par les ports atteints après l’inversion', () => {
    const state = backwards('inverter');
    expect(portOf(state, 'b.in').faults).toContain('polarity-inverted');
    expect(portOf(state, 'st.in').faults).toContain('polarity-inverted');
    expect(portOf(state, 'src.out').faults).not.toContain('polarity-inverted');
    expect(portOf(state, 'b.out').faults).not.toContain('polarity-inverted');
    // L'étage actif transmet la polarité reçue.
    expect(inverted(state, 'st.out')).toEqual([true]);
  });

  it('à rebours, un câble croisé en amont rétablit la polarité : deux inversions s’annulent', () => {
    const state = backwards('inverter', XLR_CROSSED);
    expect(inverted(state, 'b.out')).toEqual([true]);
    expect(inverted(state, 'b.in')).toEqual([false]);
    expect(inverted(state, 'st.in')).toEqual([false]);
    expect(portOf(state, 'st.in').faults).not.toContain('polarity-inverted');
  });

  it('témoin : un chemin passif sans étage d’inversion, pris à rebours, n’inverse rien', () => {
    const state = backwards('wire');
    expect(inverted(state, 'b.in')).toEqual([false]);
    expect(inverted(state, 'st.in')).toEqual([false]);
    expect(codesOf(state)).not.toContain('polarity-inverted');
  });
});
