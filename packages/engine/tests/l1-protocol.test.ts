// Tests d'acceptation du lot L1 : protocole du Web Worker (contrat du lot L1, partie 2.9).
//
// « Deux requêtes s'ajoutent à ping. Les règles du lot L0 restent : handleRequest ne lève jamais
// d'exception, toute requête invalide donne une réponse error. »
//
//   evaluate          -> { id, type: 'state', state }
//   check-connection  -> { id, type: 'connection', result }
//   sinon             -> { id, type: 'error', message }   (message en français)
import { describe, expect, it } from 'vitest';
import { ENGINE_VERSION, checkConnection, evaluate, handleRequest } from '@labo-sono/engine';
import type {
  CableInstance,
  Catalog,
  EngineRequest,
  EngineResponse,
  Installation,
} from '@labo-sono/engine';
import {
  ENGLISH_WORDS,
  XLR,
  activeStage,
  catalogOf,
  deepFreeze,
  device,
  electricProfile,
  electricSource,
  expectLevel,
  installationOf,
  link,
  messyRig,
  portOf,
} from './support/l1-fixtures';

// Source ligne de 1 kΩ à +4 dBu sur une entrée de 10 kΩ : +3,1721 dBu (4 - 0,8279).
const CATALOG: Catalog = catalogOf(
  [electricSource({ id: 'player', profile: 'tone' }), activeStage({ id: 'line-stage' })],
  [electricProfile('tone', 4)],
);
const INSTALLATION: Installation = installationOf({
  devices: [device('src', 'player'), device('stage', 'line-stage'), device('spare', 'line-stage')],
  cables: [link('c1', XLR, 'src.out', 'stage.in')],
});
// Câble libre : sortie de « stage » vers l'entrée de « spare ».
const FREE_CABLE: CableInstance = link('c2', XLR, 'stage.out', 'spare.in');
// Câble refusé : l'entrée de « stage » est déjà prise par c1.
const BLOCKED_CABLE: CableInstance = link('c3', XLR, 'spare.out', 'stage.in');

function expectErrorResponse(response: EngineResponse, id: number): void {
  expect(response.type, JSON.stringify(response)).toBe('error');
  expect(response.id).toBe(id);
  expect(Object.keys(response).sort()).toEqual(['id', 'message', 'type']);
  if (response.type !== 'error') {
    throw new Error('une réponse « error » est attendue');
  }
  expect(typeof response.message).toBe('string');
  expect(response.message.trim().length).toBeGreaterThan(0);
  expect(response.message).not.toMatch(ENGLISH_WORDS);
  expect(JSON.parse(JSON.stringify(response))).toStrictEqual(response);
}

// Appelle handleRequest en vérifiant qu'aucune exception ne sort.
function safeHandle(request: unknown): EngineResponse {
  let response: EngineResponse | undefined;
  expect(() => {
    response = handleRequest(request);
  }).not.toThrow();
  if (response === undefined) {
    throw new Error('handleRequest doit rendre une réponse');
  }
  return response;
}

describe('requête « evaluate »', () => {
  it("rend une réponse « state » qui reprend l'identifiant de la requête", () => {
    const request: EngineRequest = {
      id: 12,
      type: 'evaluate',
      catalog: CATALOG,
      installation: INSTALLATION,
    };
    const response = safeHandle(request);
    expect(response.type).toBe('state');
    expect(response.id).toBe(12);
    expect(Object.keys(response).sort()).toEqual(['id', 'state', 'type']);
  });

  it("l'état rendu est celui de la fonction evaluate", () => {
    const response = safeHandle({
      id: 1,
      type: 'evaluate',
      catalog: CATALOG,
      installation: INSTALLATION,
    });
    if (response.type !== 'state') {
      throw new Error(`réponse « state » attendue, « ${response.type} » reçue`);
    }
    expect(response.state).toStrictEqual(evaluate(CATALOG, INSTALLATION));
    expectLevel(portOf(response.state, 'stage.in').peak, 3.1721, 'entrée ligne');
  });

  it('la réponse survit à un aller-retour JSON et à un clonage structuré', () => {
    const { catalog, installation } = messyRig();
    const response = safeHandle({ id: 2, type: 'evaluate', catalog, installation });
    expect(response.type).toBe('state');
    expect(JSON.parse(JSON.stringify(response))).toStrictEqual(response);
    expect(structuredClone(response)).toStrictEqual(response);
  });

  it('une requête passée par postMessage (clonage structuré) donne la même réponse', () => {
    const { catalog, installation } = messyRig();
    const request = { id: 3, type: 'evaluate', catalog, installation };
    expect(safeHandle(structuredClone(request))).toStrictEqual(safeHandle(request));
  });

  it('des données gelées sont acceptées et ne sont pas modifiées', () => {
    const { catalog, installation } = messyRig();
    const before = JSON.stringify({ catalog, installation });
    deepFreeze(catalog);
    deepFreeze(installation);
    const response = safeHandle({ id: 4, type: 'evaluate', catalog, installation });
    expect(response.type).toBe('state');
    expect(JSON.stringify({ catalog, installation })).toBe(before);
  });

  it('deux requêtes identiques donnent deux réponses identiques', () => {
    const { catalog, installation } = messyRig();
    const request = { id: 5, type: 'evaluate', catalog, installation };
    expect(JSON.stringify(safeHandle(request))).toBe(JSON.stringify(safeHandle(request)));
  });

  it('les champs en trop sont ignorés et ne sont pas repris dans la réponse', () => {
    const response = safeHandle({
      id: 6,
      type: 'evaluate',
      catalog: CATALOG,
      installation: INSTALLATION,
      extra: 'valeur',
      message: 'x',
    });
    expect(Object.keys(response).sort()).toEqual(['id', 'state', 'type']);
  });

  // « evaluate lève une erreur au message français si l'installation cite un appareil [...]
  // inconnu » ; handleRequest, lui, ne lève jamais : l'erreur devient une réponse.
  it('une référence inconnue donne une réponse « error » en français, pas une exception', () => {
    const installation = installationOf({ devices: [device('ghost-1', 'ghost-model')] });
    expect(() => evaluate(CATALOG, installation)).toThrow();
    expectErrorResponse(safeHandle({ id: 7, type: 'evaluate', catalog: CATALOG, installation }), 7);
  });
});

describe('requête « check-connection »', () => {
  it("rend une réponse « connection » qui reprend l'identifiant : branchement accepté", () => {
    const request: EngineRequest = {
      id: 21,
      type: 'check-connection',
      catalog: CATALOG,
      installation: INSTALLATION,
      cable: FREE_CABLE,
    };
    expect(safeHandle(request)).toStrictEqual({ id: 21, type: 'connection', result: { ok: true } });
  });

  it('un branchement refusé est une réponse « connection », pas une erreur', () => {
    const response = safeHandle({
      id: 22,
      type: 'check-connection',
      catalog: CATALOG,
      installation: INSTALLATION,
      cable: BLOCKED_CABLE,
    });
    expect(response.type).toBe('connection');
    expect(response.id).toBe(22);
    expect(Object.keys(response).sort()).toEqual(['id', 'result', 'type']);
    if (response.type !== 'connection') {
      throw new Error(`réponse « connection » attendue, « ${response.type} » reçue`);
    }
    expect(response.result).toMatchObject({ ok: false, reason: 'port-occupied' });
    expect(response.result).toStrictEqual(checkConnection(CATALOG, INSTALLATION, BLOCKED_CABLE));
  });

  it('un câble qui cite un port inconnu : refus « unknown-reference », en français', () => {
    const cable = link('c4', XLR, 'stage.out', 'spare.ghost-port');
    const response = safeHandle({
      id: 23,
      type: 'check-connection',
      catalog: CATALOG,
      installation: INSTALLATION,
      cable,
    });
    if (response.type !== 'connection' || response.result.ok) {
      throw new Error(`refus attendu, reçu : ${JSON.stringify(response)}`);
    }
    expect(response.result.reason).toBe('unknown-reference');
    expect(response.result.message.trim().length).toBeGreaterThan(0);
    expect(response.result.message).not.toMatch(ENGLISH_WORDS);
  });

  it('la réponse survit à un aller-retour JSON', () => {
    for (const cable of [FREE_CABLE, BLOCKED_CABLE]) {
      const response = safeHandle({
        id: 24,
        type: 'check-connection',
        catalog: CATALOG,
        installation: INSTALLATION,
        cable,
      });
      expect(JSON.parse(JSON.stringify(response))).toStrictEqual(response);
    }
  });

  it("la requête ne pose pas le câble : l'installation n'est pas modifiée", () => {
    const installation = structuredClone(INSTALLATION);
    const before = JSON.stringify(installation);
    safeHandle({
      id: 25,
      type: 'check-connection',
      catalog: CATALOG,
      installation,
      cable: FREE_CABLE,
    });
    expect(JSON.stringify(installation)).toBe(before);
  });
});

describe('requêtes invalides : réponse « error », jamais une exception', () => {
  const garbage: [string, unknown][] = [
    ['absent', undefined],
    ['nul', null],
    ['un texte', 'catalogue'],
    ['un nombre', 42],
    ['un booléen', true],
    ['une liste', []],
    ['un objet vide', {}],
  ];

  it.each(garbage)('evaluate : catalogue %s', (_description, catalog) => {
    const request =
      catalog === undefined
        ? { id: 31, type: 'evaluate', installation: INSTALLATION }
        : { id: 31, type: 'evaluate', catalog, installation: INSTALLATION };
    expectErrorResponse(safeHandle(request), 31);
  });

  it.each(garbage)('evaluate : installation %s', (_description, installation) => {
    const request =
      installation === undefined
        ? { id: 32, type: 'evaluate', catalog: CATALOG }
        : { id: 32, type: 'evaluate', catalog: CATALOG, installation };
    expectErrorResponse(safeHandle(request), 32);
  });

  it.each(garbage)('check-connection : câble %s', (_description, cable) => {
    const request =
      cable === undefined
        ? { id: 33, type: 'check-connection', catalog: CATALOG, installation: INSTALLATION }
        : { id: 33, type: 'check-connection', catalog: CATALOG, installation: INSTALLATION, cable };
    expectErrorResponse(safeHandle(request), 33);
  });

  it.each(garbage)('check-connection : catalogue %s', (_description, catalog) => {
    const base = {
      id: 34,
      type: 'check-connection',
      installation: INSTALLATION,
      cable: FREE_CABLE,
    };
    expectErrorResponse(safeHandle(catalog === undefined ? base : { ...base, catalog }), 34);
  });

  it.each(garbage)('check-connection : installation %s', (_description, installation) => {
    const base = { id: 35, type: 'check-connection', catalog: CATALOG, cable: FREE_CABLE };
    expectErrorResponse(
      safeHandle(installation === undefined ? base : { ...base, installation }),
      35,
    );
  });

  it.each([
    ['equipment', { ...CATALOG, equipment: 'x' }],
    ['cables', { ...CATALOG, cables: null }],
    ['sourceProfiles', { ...CATALOG, sourceProfiles: 7 }],
    ['settings', { ...CATALOG, settings: null }],
  ])('evaluate : champ « %s » du catalogue de mauvaise forme', (_field, catalog) => {
    expectErrorResponse(
      safeHandle({ id: 36, type: 'evaluate', catalog, installation: INSTALLATION }),
      36,
    );
  });

  it.each([
    ['devices', { ...INSTALLATION, devices: 'x' }],
    ['cables', { ...INSTALLATION, cables: null }],
    ['acousticSources', { ...INSTALLATION, acousticSources: 7 }],
    ['placements', { ...INSTALLATION, placements: {} }],
  ])('evaluate : champ « %s » de l’installation de mauvaise forme', (_field, installation) => {
    expectErrorResponse(
      safeHandle({ id: 37, type: 'evaluate', catalog: CATALOG, installation }),
      37,
    );
  });

  it('un identifiant inutilisable donne -1, même pour une requête evaluate bien formée', () => {
    expectErrorResponse(
      safeHandle({ id: 'douze', type: 'evaluate', catalog: CATALOG, installation: INSTALLATION }),
      -1,
    );
  });

  it('un type voisin mais inconnu (« evaluer », « checkConnection ») reste refusé', () => {
    for (const type of ['evaluer', 'checkConnection', 'check_connection', 'EVALUATE', 'state']) {
      expectErrorResponse(
        safeHandle({
          id: 38,
          type,
          catalog: CATALOG,
          installation: INSTALLATION,
          cable: FREE_CABLE,
        }),
        38,
      );
    }
  });

  it("un catalogue dont la lecture lève une exception donne une erreur qui garde l'identifiant", () => {
    const request = {
      id: 39,
      type: 'evaluate',
      get catalog(): Catalog {
        throw new Error('lecture impossible');
      },
      installation: INSTALLATION,
    };
    const response = safeHandle(request);
    expect(response.type).toBe('error');
    expect(response.id === 39 || response.id === -1).toBe(true);
  });

  it('une installation remplacée par un Proxy révoqué donne une erreur', () => {
    const { proxy, revoke } = Proxy.revocable(structuredClone(INSTALLATION), {});
    revoke();
    const response = safeHandle({
      id: 40,
      type: 'evaluate',
      catalog: CATALOG,
      installation: proxy,
    });
    expect(response.type).toBe('error');
  });
});

// Données mal formées en profondeur : le contrat demande que handleRequest ne lève jamais
// d'exception. La réponse est une erreur en français ; à défaut (valeur tolérée par le calcul),
// c'est une réponse normale, entièrement écrivable en JSON.
describe('données mal formées en profondeur : jamais une exception', () => {
  const broken: [string, unknown][] = [
    ['un appareil nul', { ...INSTALLATION, devices: [null] }],
    ['un appareil sans modèle', { ...INSTALLATION, devices: [{ id: 'src' }] }],
    ['un appareil sans réglages', { ...INSTALLATION, devices: [{ id: 'src', def: 'player' }] }],
    ['un câble nul', { ...INSTALLATION, cables: [null] }],
    [
      'un câble sans extrémités',
      { ...INSTALLATION, cables: [{ id: 'c1', def: 'xlr', lengthM: 3 }] },
    ],
    [
      'un câble à une seule extrémité',
      {
        ...INSTALLATION,
        cables: [{ id: 'c1', def: 'xlr', lengthM: 3, ends: [{ device: 'src', port: 'out' }] }],
      },
    ],
    [
      'une extrémité de câble nulle',
      { ...INSTALLATION, cables: [{ id: 'c1', def: 'xlr', lengthM: 3, ends: [null, null] }] },
    ],
    [
      'une longueur de câble qui est un texte',
      {
        ...INSTALLATION,
        cables: [
          {
            id: 'c1',
            def: 'xlr',
            lengthM: 'trois',
            ends: [
              { device: 'src', port: 'out' },
              { device: 'stage', port: 'in' },
            ],
          },
        ],
      },
    ],
    ['un placement nul', { ...INSTALLATION, placements: [null] }],
    ['une source acoustique nulle', { ...INSTALLATION, acousticSources: [null] }],
  ];

  it.each(broken)('evaluate : %s', (_description, installation) => {
    const response = safeHandle({ id: 51, type: 'evaluate', catalog: CATALOG, installation });
    expect(['error', 'state']).toContain(response.type);
    expect(response.id).toBe(51);
    expect(JSON.parse(JSON.stringify(response))).toStrictEqual(response);
    if (response.type === 'error') {
      expectErrorResponse(response, 51);
    }
  });

  it.each([
    ['un équipement nul', { ...CATALOG, equipment: [null] }],
    ['un équipement sans ports', { ...CATALOG, equipment: [{ id: 'player' }] }],
    ['un câble de catalogue nul', { ...CATALOG, cables: [null] }],
    ['un profil nul', { ...CATALOG, sourceProfiles: [null] }],
    ['des réglages vides', { ...CATALOG, settings: {} }],
  ])('evaluate : %s dans le catalogue', (_description, catalog) => {
    const response = safeHandle({
      id: 52,
      type: 'evaluate',
      catalog,
      installation: INSTALLATION,
    });
    expect(['error', 'state']).toContain(response.type);
    expect(response.id).toBe(52);
    expect(JSON.parse(JSON.stringify(response))).toStrictEqual(response);
    if (response.type === 'error') {
      expectErrorResponse(response, 52);
    }
  });

  it.each([
    ['sans extrémités', { id: 'c9', def: 'xlr', lengthM: 3 }],
    ['aux extrémités nulles', { id: 'c9', def: 'xlr', lengthM: 3, ends: [null, null] }],
    ['à trois extrémités mal formées', { id: 'c9', def: 'xlr', lengthM: 3, ends: [1, 2, 3] }],
    ['sans modèle', { id: 'c9', lengthM: 3, ends: FREE_CABLE.ends }],
  ])('check-connection : câble %s', (_description, cable) => {
    const response = safeHandle({
      id: 53,
      type: 'check-connection',
      catalog: CATALOG,
      installation: INSTALLATION,
      cable,
    });
    expect(['error', 'connection']).toContain(response.type);
    expect(response.id).toBe(53);
    expect(JSON.parse(JSON.stringify(response))).toStrictEqual(response);
    // Un câble mal formé n'est jamais « accepté ».
    if (response.type === 'connection') {
      expect(response.result.ok).toBe(false);
    }
  });
});

describe('la requête « ping » du lot L0 reste servie', () => {
  it('ping donne pong, avec la version du moteur', () => {
    expect(safeHandle({ id: 1, type: 'ping' })).toStrictEqual({
      id: 1,
      type: 'pong',
      engineVersion: ENGINE_VERSION,
    });
  });

  it("un ping n'a besoin ni de catalogue ni d'installation", () => {
    expect(safeHandle({ id: 2, type: 'ping', catalog: null, installation: null }).type).toBe(
      'pong',
    );
  });
});
