// Tests d'acceptation du lot L2 : choix d'un câble (contrat du lot L2, partie 2.5).
//
// Catalogue de test, dans l'ordre : xlr, xlr-crossed, jack-ts, nl2, nl4, bnc, xlr-odd.
// Plateau de base : d1 micro en (2 ; 2), d2 préampli en (5 ; 6), d4 guitare en (10 ; 2), d5 boîte de
// direct en (10 ; 3) ; c6 (XLR) relie d1.out à d2.in, c7 (jack) relie d4.out à d5.in.
import { describe, expect, it } from 'vitest';
import { listCables } from '@labo-sono/engine';
import type { Action, Catalog, CableOption, PortRef, ProjectDocument } from '@labo-sono/engine';
import { deepFreeze } from './support/l1-fixtures';
import {
  EXPECTED_REJECTIONS,
  at,
  baseDocument,
  emptyDocument,
  expectFrenchSentence,
  l2Catalog,
  run,
} from './support/l2-fixtures';

const port = (device: string, portId: string): PortRef => ({ device, port: portId });

function optionsOf(
  catalog: Catalog,
  document: ProjectDocument,
  a: PortRef,
  b: PortRef,
): CableOption[] {
  const choice = listCables(catalog, document, a, b);
  expect(choice.refusal, JSON.stringify(choice.refusal)).toBeNull();
  expect(Object.keys(choice).sort()).toEqual(['options', 'refusal']);
  return choice.options;
}

function expectRefusal(
  catalog: Catalog,
  document: ProjectDocument,
  a: PortRef,
  b: PortRef,
  code: string,
): void {
  const before = JSON.stringify(document);
  const choice = listCables(catalog, document, a, b);
  expect(choice.options).toEqual([]);
  expect(choice.refusal).not.toBeNull();
  expect(choice.refusal?.code).toBe(code);
  expect(EXPECTED_REJECTIONS).toContain(choice.refusal?.code);
  expectFrenchSentence(choice.refusal?.message, 'listCables');
  expect(JSON.stringify(document)).toBe(before);
}

// Micro d1 en (2 ; 2) et préampli d2 à la position donnée, sans câble.
function micAndPreamp(catalog: Catalog, to: [number, number]): ProjectDocument {
  return run(catalog, emptyDocument(), [
    { type: 'add-device', def: 'mic', at: at(2, 2) },
    { type: 'add-device', def: 'pre', at: at(...to) },
  ]);
}

describe('options', () => {
  // d1 en (2 ; 2), d2 en (5 ; 6) : 5 m.
  it('rend les câbles qui relient les deux embases, dans l’ordre du catalogue, avec toutes leurs longueurs', () => {
    const catalog = l2Catalog();
    const options = optionsOf(
      catalog,
      micAndPreamp(catalog, [5, 6]),
      port('d1', 'out'),
      port('d2', 'in'),
    );
    const ends = [port('d1', 'out'), port('d2', 'in')];
    expect(options).toEqual([
      {
        def: 'xlr',
        ends,
        lengths: [
          { lengthM: 1, fits: false },
          { lengthM: 2.5, fits: false },
          { lengthM: 5, fits: true },
          { lengthM: 10, fits: true },
          { lengthM: 20, fits: true },
        ],
        suggestedLengthM: 5,
      },
      {
        def: 'xlr-crossed',
        ends,
        lengths: [
          { lengthM: 1, fits: false },
          { lengthM: 5, fits: true },
        ],
        suggestedLengthM: 5,
      },
      {
        def: 'xlr-odd',
        ends,
        lengths: [
          { lengthM: 1.414213, fits: false },
          { lengthM: 1.4142135623, fits: false },
          { lengthM: 1.5, fits: false },
        ],
        suggestedLengthM: null,
      },
    ]);
  });

  it('les extrémités suivent la description du câble, quel que soit l’ordre des deux ports donnés', () => {
    const catalog = l2Catalog();
    const document = micAndPreamp(catalog, [5, 6]);
    const direct = optionsOf(catalog, document, port('d1', 'out'), port('d2', 'in'));
    const swapped = optionsOf(catalog, document, port('d2', 'in'), port('d1', 'out'));
    // L'extrémité 0 du câble XLR est femelle : elle va sur l'embase mâle de la sortie du micro.
    expect(swapped).toEqual(direct);
    expect(swapped[0]?.ends).toEqual([port('d1', 'out'), port('d2', 'in')]);
  });

  it('un câble qui se branche dans les deux sens n’apparaît qu’une fois, dans le premier sens', () => {
    const catalog = l2Catalog();
    const document = run(catalog, emptyDocument(), [
      { type: 'add-device', def: 'gtr', at: at(10, 2) },
      { type: 'add-device', def: 'di', at: at(10, 3) },
    ]);
    // 1 m entre les deux : toutes les longueurs du jack conviennent.
    const lengths = [1.5, 3, 6, 9].map((lengthM) => ({ lengthM, fits: true }));
    expect(optionsOf(catalog, document, port('d1', 'out'), port('d2', 'in'))).toEqual([
      {
        def: 'jack-ts',
        ends: [port('d1', 'out'), port('d2', 'in')],
        lengths,
        suggestedLengthM: 1.5,
      },
    ]);
    expect(optionsOf(catalog, document, port('d2', 'in'), port('d1', 'out'))).toEqual([
      {
        def: 'jack-ts',
        ends: [port('d2', 'in'), port('d1', 'out')],
        lengths,
        suggestedLengthM: 1.5,
      },
    ]);
  });

  it('la longueur suggérée est la plus courte qui convient ; à distance égale, elle convient', () => {
    const catalog = l2Catalog();
    // 10 m exactement : (2 ; 2) vers (8 ; 10).
    const options = optionsOf(
      catalog,
      micAndPreamp(catalog, [8, 10]),
      port('d1', 'out'),
      port('d2', 'in'),
    );
    expect(options.map((option) => [option.def, option.suggestedLengthM])).toEqual([
      ['xlr', 10],
      ['xlr-crossed', null],
      ['xlr-odd', null],
    ]);
    expect(
      options[0]?.lengths.filter((length) => length.fits).map((length) => length.lengthM),
    ).toEqual([10, 20]);
  });

  it('la marge de 1e-9 m vaut aussi pour « fits » : racine de 2 mètres à couvrir', () => {
    const catalog = l2Catalog();
    const options = optionsOf(
      catalog,
      micAndPreamp(catalog, [3, 3]),
      port('d1', 'out'),
      port('d2', 'in'),
    );
    const odd = options.find((option) => option.def === 'xlr-odd');
    expect(odd?.lengths).toEqual([
      { lengthM: 1.414213, fits: false },
      { lengthM: 1.4142135623, fits: true },
      { lengthM: 1.5, fits: true },
    ]);
    expect(odd?.suggestedLengthM).toBe(1.4142135623);
  });

  it('aucune longueur ne convient : le câble reste proposé, sans longueur suggérée', () => {
    const catalog = l2Catalog();
    // (0,5 ; 0,5) vers (19,5 ; 11,5) : racine(19² + 11²) = 21,95 m, plus que les 20 m du plus long.
    const document = run(catalog, emptyDocument(), [
      { type: 'add-device', def: 'mic', at: at(0.5, 0.5) },
      { type: 'add-device', def: 'pre', at: at(19.5, 11.5) },
    ]);
    const options = optionsOf(catalog, document, port('d1', 'out'), port('d2', 'in'));
    expect(options.map((option) => option.def)).toEqual(['xlr', 'xlr-crossed', 'xlr-odd']);
    for (const option of options) {
      expect(option.suggestedLengthM, option.def).toBeNull();
      expect(
        option.lengths.every((length) => !length.fits),
        option.def,
      ).toBe(true);
    }
  });

  it('une fiche speakON 2 points entre dans une embase 4 points : deux câbles d’enceinte proposés', () => {
    const catalog = l2Catalog();
    // Ampli en (8 ; 10), enceinte en (4 ; 4) : racine(4² + 6²) = 7,211 m.
    const document = run(catalog, emptyDocument(), [
      { type: 'add-device', def: 'amp', at: at(8, 10) },
      { type: 'add-device', def: 'spk', at: at(4, 4) },
    ]);
    const options = optionsOf(catalog, document, port('d1', 'out'), port('d2', 'in'));
    expect(options.map((option) => [option.def, option.suggestedLengthM])).toEqual([
      ['nl2', 10],
      ['nl4', 10],
    ]);
  });

  it('le sens des ports ne compte pas : deux sorties se relient', () => {
    const catalog = l2Catalog();
    const document = run(catalog, emptyDocument(), [
      { type: 'add-device', def: 'gtr', at: at(1, 1) },
      { type: 'add-device', def: 'gtr', at: at(2, 1) },
    ]);
    const options = optionsOf(catalog, document, port('d1', 'out'), port('d2', 'out'));
    expect(options.map((option) => option.def)).toEqual(['jack-ts']);
  });

  it('chaque option proposée avec sa longueur suggérée est acceptée par « add-cable »', () => {
    const catalog = l2Catalog();
    const document = micAndPreamp(catalog, [5, 6]);
    const options = optionsOf(catalog, document, port('d2', 'in'), port('d1', 'out'));
    const usable = options.filter((option) => option.suggestedLengthM !== null);
    expect(usable.length).toBe(2);
    for (const option of usable) {
      const action: Action = {
        type: 'add-cable',
        def: option.def,
        lengthM: option.suggestedLengthM ?? 0,
        ends: option.ends,
      };
      expect(run(catalog, document, [action]).installation.cables).toHaveLength(1);
    }
  });
});

describe('refus', () => {
  it('aucun câble du catalogue ne relie ces deux embases : « no-cable-fits »', () => {
    const catalog = l2Catalog();
    const document = run(catalog, baseDocument(catalog), [
      { type: 'add-device', def: 'spk', at: at(4, 4) },
      { type: 'add-device', def: 'pre', at: at(10, 6) },
      { type: 'add-device', def: 'mic', at: at(3, 2) },
    ]);
    // Sortie XLR de la boîte de direct vers une embase speakON.
    expectRefusal(catalog, document, port('d5', 'out'), port('d8', 'in'), 'no-cable-fits');
    // Deux embases XLR mâles : le câble XLR a une fiche femelle et une fiche mâle.
    expectRefusal(catalog, document, port('d5', 'out'), port('d10', 'out'), 'no-cable-fits');
  });

  it('un port déjà pris : « port-occupied », même si un câble conviendrait', () => {
    const catalog = l2Catalog();
    const document = run(catalog, baseDocument(catalog), [
      { type: 'add-device', def: 'pre', at: at(10, 6) },
    ]);
    // d1.out porte déjà c6.
    expectRefusal(catalog, document, port('d1', 'out'), port('d8', 'in'), 'port-occupied');
    expectRefusal(catalog, document, port('d8', 'in'), port('d1', 'out'), 'port-occupied');
  });

  it('les deux fois le même port : « port-occupied »', () => {
    const catalog = l2Catalog();
    const document = run(catalog, baseDocument(catalog), [
      { type: 'add-device', def: 'pre', at: at(10, 6) },
    ]);
    expectRefusal(catalog, document, port('d8', 'in'), port('d8', 'in'), 'port-occupied');
  });

  it('appareil ou port introuvable : « unknown-reference »', () => {
    const catalog = l2Catalog();
    const document = baseDocument(catalog);
    expectRefusal(catalog, document, port('d99', 'out'), port('d5', 'out'), 'unknown-reference');
    expectRefusal(catalog, document, port('d5', 'out'), port('d5', 'aux'), 'unknown-reference');
  });
});

describe('pureté', () => {
  it('ne modifie ni le catalogue ni le document, même gelés ; deux appels rendent la même réponse', () => {
    const catalog = deepFreeze(l2Catalog());
    const document = deepFreeze(micAndPreamp(catalog, [5, 6]));
    const before = JSON.stringify([catalog, document]);
    const first = listCables(catalog, document, port('d1', 'out'), port('d2', 'in'));
    const second = listCables(catalog, document, port('d1', 'out'), port('d2', 'in'));
    expect(JSON.stringify(second)).toBe(JSON.stringify(first));
    expect(JSON.stringify([catalog, document])).toBe(before);
  });
});
