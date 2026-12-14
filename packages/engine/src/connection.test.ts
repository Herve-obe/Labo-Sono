// Tests unitaires de la règle de branchement : cas que les tests d'acceptation
// (tests/l1-connection.test.ts) laissent ouverts.
import { describe, expect, it } from 'vitest';
import { checkConnection } from './connection';
import type { CableInstance, Catalog, EquipmentDef, Installation } from './domain';

const PANEL: EquipmentDef = {
  id: 'panel',
  family: 'transport',
  label: 'Platine de test',
  ports: [
    { id: 'a', label: 'A', connector: 'xlr3', gender: 'male', direction: 'out', signal: 'line' },
    { id: 'b', label: 'B', connector: 'xlr3', gender: 'female', direction: 'in', signal: 'line' },
  ],
  params: [],
  behavior: 'test',
  paths: [],
  generators: [],
  phantomSupplies: [],
  assumptions: [],
};

const CATALOG: Catalog = {
  equipment: [PANEL],
  cables: [
    {
      id: 'xlr',
      label: 'Câble XLR de test',
      ends: [
        { connector: 'xlr3', gender: 'female' },
        { connector: 'xlr3', gender: 'male' },
      ],
      balanced: true,
    },
  ],
  sourceProfiles: [],
  settings: {
    alignmentDbuAt0Dbfs: 18,
    targetPeakDbfs: { min: -18, max: -6 },
    targetPeakDbu: { min: 0, max: 9 },
    lowPeakBelowDbfs: -18,
    unbalancedMaxLengthM: 6,
    minLoadToSourceRatio: 5,
    minDistanceM: 0.05,
  },
};

const PLACED: CableInstance = {
  id: 'c1',
  def: 'xlr',
  lengthM: 2,
  ends: [
    { device: 'p1', port: 'a' },
    { device: 'p2', port: 'b' },
  ],
};

const INSTALLATION: Installation = {
  devices: [
    { id: 'p1', def: 'panel', params: {} },
    { id: 'p2', def: 'panel', params: {} },
  ],
  cables: [PLACED],
  acousticSources: [],
  placements: [],
};

describe('checkConnection', () => {
  // L'interface garantit l'unicité des identifiants : un câble de même identifiant qu'un câble posé
  // est ce câble lui-même, et ne se prend pas la place.
  it("un câble déjà posé, contrôlé à nouveau, n'est pas gêné par lui-même", () => {
    expect(checkConnection(CATALOG, INSTALLATION, PLACED)).toEqual({ ok: true });
  });

  it('un autre câble sur les mêmes ports est refusé', () => {
    expect(checkConnection(CATALOG, INSTALLATION, { ...PLACED, id: 'c2' })).toMatchObject({
      ok: false,
      reason: 'port-occupied',
    });
  });

  it('un câble sans ses deux extrémités est refusé, sans exception', () => {
    const broken = { ...PLACED, id: 'c3', ends: [] } as unknown as CableInstance;
    expect(checkConnection(CATALOG, INSTALLATION, broken)).toMatchObject({
      ok: false,
      reason: 'unknown-reference',
    });
  });
});
