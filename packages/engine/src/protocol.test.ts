// Tests unitaires du protocole : cas que les tests d'acceptation (tests/engine.test.ts) laissent
// ouverts ou ne couvrent pas.
import { describe, expect, it } from 'vitest';
import { handleRequest } from './protocol';
import { ENGINE_VERSION } from './version';

describe('handleRequest : identifiants que JSON ne sait pas écrire', () => {
  it.each([
    ['NaN', Number.NaN],
    ['plus infini', Number.POSITIVE_INFINITY],
    ['moins infini', Number.NEGATIVE_INFINITY],
  ])('un identifiant %s est refusé, avec -1 dans la réponse', (_description, id) => {
    const response = handleRequest({ id, type: 'ping' });
    expect(response.type).toBe('error');
    expect(response.id).toBe(-1);
  });

  it('un identifiant -0 est repris sous la forme 0', () => {
    const response = handleRequest({ id: -0, type: 'ping' });
    expect(response).toStrictEqual({ id: 0, type: 'pong', engineVersion: ENGINE_VERSION });
    expect(Object.is(response.id, 0)).toBe(true);
    expect(JSON.parse(JSON.stringify(response))).toEqual(response);
  });
});

describe('handleRequest : objets dont la lecture lève une exception', () => {
  it('un accesseur « id » qui lève une exception donne une erreur', () => {
    const request = {
      get id(): number {
        throw new Error('lecture impossible');
      },
      type: 'ping',
    };
    expect(() => handleRequest(request)).not.toThrow();
    expect(handleRequest(request)).toMatchObject({ id: -1, type: 'error' });
  });

  it('un accesseur « type » qui lève une exception donne une erreur', () => {
    const request = {
      id: 4,
      get type(): string {
        throw new Error('lecture impossible');
      },
    };
    expect(() => handleRequest(request)).not.toThrow();
    expect(handleRequest(request)).toMatchObject({ id: -1, type: 'error' });
  });

  it('un Proxy révoqué donne une erreur', () => {
    const { proxy, revoke } = Proxy.revocable({ id: 1, type: 'ping' }, {});
    revoke();
    expect(() => handleRequest(proxy)).not.toThrow();
    expect(handleRequest(proxy)).toMatchObject({ id: -1, type: 'error' });
  });
});

describe('handleRequest : forme de la requête', () => {
  it('les champs en trop sont ignorés et ne sont pas repris dans la réponse', () => {
    const response = handleRequest({ id: 3, type: 'ping', extra: 'valeur', message: 'x' });
    expect(response).toStrictEqual({ id: 3, type: 'pong', engineVersion: ENGINE_VERSION });
  });

  it('une requête figée est acceptée et reste inchangée', () => {
    const request = Object.freeze({ id: 5, type: 'ping' });
    expect(handleRequest(request)).toStrictEqual({
      id: 5,
      type: 'pong',
      engineVersion: ENGINE_VERSION,
    });
    expect(request).toStrictEqual({ id: 5, type: 'ping' });
  });

  it('un objet sans prototype est accepté', () => {
    const request: unknown = Object.assign(Object.create(null), { id: 6, type: 'ping' });
    expect(handleRequest(request)).toStrictEqual({
      id: 6,
      type: 'pong',
      engineVersion: ENGINE_VERSION,
    });
  });
});

describe('handleRequest : réponses indépendantes', () => {
  it('modifier une réponse ne change pas la suivante', () => {
    const first = handleRequest({ id: 1, type: 'ping' });
    first.id = 999;
    expect(handleRequest({ id: 1, type: 'ping' })).toStrictEqual({
      id: 1,
      type: 'pong',
      engineVersion: ENGINE_VERSION,
    });

    const firstError = handleRequest(null);
    const untouched = { ...firstError };
    firstError.id = 999;
    expect(handleRequest(null)).toStrictEqual(untouched);
  });

  it('chaque cause de refus a son propre message', () => {
    const messages = [null, { type: 'ping' }, { id: 1 }, { id: 1, type: 'inexistant' }].map(
      (request) => {
        const response = handleRequest(request);
        return response.type === 'error' ? response.message : '';
      },
    );
    expect(messages.every((message) => message.length > 0)).toBe(true);
    expect(new Set(messages).size).toBe(messages.length);
  });
});
