// Tests unitaires de la règle de branchement : cas que les tests d'acceptation
// (tests/l1-connection.test.ts) laissent ouverts. Écrits par l'agent moteur avec son code, relus et
// adoptés par le testeur (contrat du lot L1, partie 8, point 42).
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
      // Lot L2 (contrat du lot L2, partie 2.2) : un câble porte la liste de ses longueurs ; les
      // câbles de ces tests mesurent 2 m.
      lengthsM: [2],
    },
  ],
  sourceProfiles: [],
  // Lot L2 (contrat du lot L2, parties 2.2 et 7.4) : trois réglages ajoutés, et « plans ».
  settings: {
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
  },
  plans: [],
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
  // Contrat, partie 7, point 8, et D-033 : l'interface garantit l'unicité des identifiants ; un
  // câble de même identifiant qu'un câble posé est ce câble lui-même, et ne se prend pas la place.
  it("un câble déjà posé, contrôlé à nouveau, n'est pas gêné par lui-même", () => {
    expect(checkConnection(CATALOG, INSTALLATION, PLACED)).toEqual({ ok: true });
  });

  // Contrat, partie 2.7 : un port ne reçoit qu'un câble.
  it('un autre câble sur les mêmes ports est refusé', () => {
    expect(checkConnection(CATALOG, INSTALLATION, { ...PLACED, id: 'c2' })).toMatchObject({
      ok: false,
      reason: 'port-occupied',
    });
  });

  // Le contrat demande qu'une donnée mal formée ne lève jamais d'exception (partie 7, point 12).
  // Contrat, partie 8, point 55 : « checkConnection sur un câble sans extrémités rend
  // unknown-reference ».
  it('un câble sans ses deux extrémités est refusé, sans exception', () => {
    const broken = { ...PLACED, id: 'c3', ends: [] } as unknown as CableInstance;
    expect(checkConnection(CATALOG, INSTALLATION, broken)).toMatchObject({
      ok: false,
      reason: 'unknown-reference',
    });
  });
});
