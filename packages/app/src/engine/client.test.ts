/// <reference lib="dom" />
// Client du Worker durci (contrat du lot L2, partie 4.1 ; clôt O-17).
//
// « Une réponse vide, illisible ou d'identifiant inconnu ne laisse aucune requête en attente sans
// fin ; délai de garde de 10 s par requête ; une panne du Worker passe la barre d'état en erreur.
// Le client a des tests unitaires. »
//
// Ces tests visent l'interface publique du client : createEngineClient(), send() et dispose(). Le
// Worker est remplacé par un faux, rendu par le module ./spawnWorker (le seul point par lequel le
// client obtient son Worker, pour la PWA comme pour la version locale). Le temps est celui de
// Vitest : aucun test n'attend réellement 10 s.
//
// La directive « reference lib="dom" » en tête de fichier : ce test est aussi compilé par
// tsconfig.tests.json, sans la bibliothèque DOM, alors que le client emploie le type Worker.
//
// Lecture retenue pour « vide » et « illisible », à l'écriture de la partie 4.1 : le client pouvait
// ignorer une telle réponse ou la traiter comme une panne. La partie 9.2, point 10, a tranché
// depuis : elle est ignorée, ne rejette aucune requête et ne prévient pas les écouteurs de panne.
// Les tests de la fin du fichier (« réponse ignorée ») le vérifient ; les premiers, plus larges,
// restent vrais.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createEngineClient } from './client';
import type { EngineClient } from './client';

// Délai de garde d'une requête (contrat, partie 4.1) : 10 s.
const GUARD_DELAY_MS = 10_000;

const fake = vi.hoisted(() => {
  type Listener = (event: unknown) => void;
  type EventName = 'message' | 'error' | 'messageerror';

  // Faux Worker : retient les messages postés, et fait arriver les événements voulus.
  class FakeWorker {
    posted: unknown[] = [];
    terminated = false;
    // Si renseignée, postMessage lève cette erreur (donnée que le navigateur ne sait pas copier).
    postFailure: Error | null = null;
    onmessage: Listener | null = null;
    onerror: Listener | null = null;
    onmessageerror: Listener | null = null;
    private readonly listeners = new Map<string, Set<Listener>>();

    addEventListener(type: string, listener: Listener): void {
      const set = this.listeners.get(type) ?? new Set<Listener>();
      set.add(listener);
      this.listeners.set(type, set);
    }

    removeEventListener(type: string, listener: Listener): void {
      this.listeners.get(type)?.delete(listener);
    }

    postMessage(message: unknown): void {
      if (this.postFailure !== null) {
        throw this.postFailure;
      }
      this.posted.push(message);
    }

    terminate(): void {
      this.terminated = true;
    }

    // Fait arriver un événement, comme le ferait le navigateur. Une exception levée par un
    // écouteur remonte à l'appelant : le test la voit.
    emit(type: EventName, fields: Record<string, unknown> = {}): void {
      const event = {
        type,
        target: this,
        currentTarget: this,
        preventDefault: (): void => undefined,
        stopPropagation: (): void => undefined,
        stopImmediatePropagation: (): void => undefined,
        ...fields,
      };
      for (const listener of this.listeners.get(type) ?? []) {
        listener(event);
      }
      const handler = {
        message: this.onmessage,
        error: this.onerror,
        messageerror: this.onmessageerror,
      }[type];
      handler?.(event);
    }

    // Réponse du Worker : événement « message » qui porte la donnée.
    respond(data: unknown): void {
      this.emit('message', { data });
    }
  }

  const workers: FakeWorker[] = [];
  return { FakeWorker, workers };
});

vi.mock('./spawnWorker', () => ({
  spawnEngineWorker: () => {
    const worker = new fake.FakeWorker();
    fake.workers.push(worker);
    return worker;
  },
}));

type FakeWorker = InstanceType<typeof fake.FakeWorker>;

interface Tracked {
  state: 'pending' | 'fulfilled' | 'rejected';
  value: unknown;
  error: unknown;
}

// Suit une promesse sans l'attendre : son état se lit après avoir laissé passer le temps.
function track(promise: Promise<unknown>): Tracked {
  const tracked: Tracked = { state: 'pending', value: undefined, error: undefined };
  promise.then(
    (value) => {
      tracked.state = 'fulfilled';
      tracked.value = value;
    },
    (error: unknown) => {
      tracked.state = 'rejected';
      tracked.error = error;
    },
  );
  return tracked;
}

// Laisse passer du temps simulé, et les suites des promesses avec lui.
async function elapse(ms: number): Promise<void> {
  await vi.advanceTimersByTimeAsync(ms);
}

function start(): { client: EngineClient; worker: FakeWorker } {
  const client = createEngineClient();
  const worker = fake.workers.at(-1);
  if (worker === undefined) {
    throw new Error("le client n'a pas demandé son Worker à ./spawnWorker");
  }
  return { client, worker };
}

// Identifiant de la requête postée au rang donné.
function postedId(worker: FakeWorker, index: number): number {
  const message = worker.posted[index];
  if (typeof message !== 'object' || message === null || !('id' in message)) {
    throw new Error(`aucune requête postée au rang ${index}`);
  }
  if (typeof message.id !== 'number') {
    throw new Error("l'identifiant d'une requête doit être un nombre");
  }
  return message.id;
}

// Envoie un « ping » et rend sa promesse suivie, avec l'identifiant que le client lui a donné.
function ping(client: EngineClient, worker: FakeWorker): { tracked: Tracked; id: number } {
  const index = worker.posted.length;
  const tracked = track(client.send({ type: 'ping' }));
  return { tracked, id: postedId(worker, index) };
}

function pong(id: number): { id: number; type: 'pong'; engineVersion: string } {
  return { id, type: 'pong', engineVersion: '9.9.9' };
}

function expectTransportError(tracked: Tracked): void {
  expect(tracked.state).toBe('rejected');
  expect(tracked.error).toBeInstanceOf(Error);
  // Un message pour l'utilisateur, en français : une phrase, pas un code.
  expect((tracked.error as Error).message.length).toBeGreaterThan(10);
  // Ce n'est pas une réponse « error » du moteur : le moteur n'a rien dit.
  expect((tracked.error as Error).name).not.toBe('EngineResponseError');
}

beforeEach(() => {
  fake.workers.length = 0;
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
});

describe('échange ordinaire', () => {
  it('poste la requête avec un identifiant, et tient la promesse à la réponse du même identifiant', async () => {
    const { client, worker } = start();
    const { tracked, id } = ping(client, worker);
    expect(worker.posted).toEqual([{ id, type: 'ping' }]);
    await elapse(0);
    expect(tracked.state).toBe('pending');

    worker.respond(pong(id));
    await elapse(0);
    expect(tracked.state).toBe('fulfilled');
    expect(tracked.value).toEqual(pong(id));
  });

  it('donne un identifiant différent à chaque requête, et apparie des réponses arrivées dans le désordre', async () => {
    const { client, worker } = start();
    const first = ping(client, worker);
    const second = ping(client, worker);
    const third = ping(client, worker);
    expect(new Set([first.id, second.id, third.id]).size).toBe(3);

    worker.respond({ ...pong(third.id), engineVersion: 'trois' });
    worker.respond({ ...pong(first.id), engineVersion: 'un' });
    await elapse(0);
    expect(first.tracked.value).toMatchObject({ id: first.id, engineVersion: 'un' });
    expect(third.tracked.value).toMatchObject({ id: third.id, engineVersion: 'trois' });
    expect(second.tracked.state).toBe('pending');

    worker.respond({ ...pong(second.id), engineVersion: 'deux' });
    await elapse(0);
    expect(second.tracked.value).toMatchObject({ id: second.id, engineVersion: 'deux' });
  });

  it('une réponse arrivée à temps arrête son délai de garde : rien ne se passe à 10 s', async () => {
    const { client, worker } = start();
    const { tracked, id } = ping(client, worker);
    await elapse(3_000);
    worker.respond(pong(id));
    await elapse(0);
    expect(tracked.state).toBe('fulfilled');

    await elapse(GUARD_DELAY_MS);
    expect(tracked.state).toBe('fulfilled');
    expect(tracked.value).toEqual(pong(id));
    // Le client sert toujours.
    const next = ping(client, worker);
    worker.respond(pong(next.id));
    await elapse(0);
    expect(next.tracked.state).toBe('fulfilled');
  });
});

describe('délai de garde de 10 s par requête', () => {
  it('sans réponse, la requête attend encore à 9 999 ms et est rompue à 10 000 ms', async () => {
    const { client, worker } = start();
    const { tracked } = ping(client, worker);
    await elapse(GUARD_DELAY_MS - 1);
    expect(tracked.state).toBe('pending');
    await elapse(1);
    expectTransportError(tracked);
  });

  it('chaque requête a son propre délai, compté depuis son envoi', async () => {
    const { client, worker } = start();
    const first = ping(client, worker);
    await elapse(4_000);
    const second = ping(client, worker);

    // À 10 s : la première est rompue, la seconde n'a attendu que 6 s.
    await elapse(6_000);
    expectTransportError(first.tracked);
    expect(second.tracked.state).toBe('pending');

    // À 13,999 s, la seconde attend encore ; à 14 s, elle est rompue.
    await elapse(3_999);
    expect(second.tracked.state).toBe('pending');
    await elapse(1);
    expectTransportError(second.tracked);
  });

  it('une réponse arrivée après le délai est ignorée, sans exception', async () => {
    const { client, worker } = start();
    const { tracked, id } = ping(client, worker);
    await elapse(GUARD_DELAY_MS);
    expectTransportError(tracked);
    const error = tracked.error;

    expect(() => {
      worker.respond(pong(id));
    }).not.toThrow();
    await elapse(0);
    expect(tracked.state).toBe('rejected');
    expect(tracked.error).toBe(error);
  });

  it('le délai rompt la requête muette, pas celle qui a reçu sa réponse', async () => {
    const { client, worker } = start();
    const answered = ping(client, worker);
    const silent = ping(client, worker);
    worker.respond(pong(answered.id));
    await elapse(GUARD_DELAY_MS);
    expect(answered.tracked.state).toBe('fulfilled');
    expectTransportError(silent.tracked);
  });
});

describe('réponse vide', () => {
  for (const [name, data] of [
    ['undefined', undefined],
    ['null', null],
  ] as const) {
    it(`une réponse ${name} ne lève pas d'exception`, () => {
      const { client, worker } = start();
      ping(client, worker);
      expect(() => {
        worker.respond(data);
      }).not.toThrow();
    });

    it(`après une réponse ${name}, la requête n'attend pas sans fin`, async () => {
      const { client, worker } = start();
      const { tracked } = ping(client, worker);
      worker.respond(data);
      await elapse(GUARD_DELAY_MS);
      expect(tracked.state).not.toBe('pending');
    });
  }

  it("une réponse vide n'est jamais prise pour la réponse d'une requête", async () => {
    const { client, worker } = start();
    const { tracked } = ping(client, worker);
    worker.respond(undefined);
    worker.respond(null);
    await elapse(0);
    // Ignorée (la requête attend encore) ou traitée comme une panne (la requête est rompue) :
    // dans aucun cas la promesse n'est tenue avec une réponse vide.
    expect(tracked.state).not.toBe('fulfilled');
    if (tracked.state === 'rejected') {
      expectTransportError(tracked);
    }
  });
});

describe('réponse illisible', () => {
  // Données qui ne sont pas une réponse du protocole.
  const UNREADABLE: [string, unknown][] = [
    ['un texte', 'pong'],
    ['un nombre', 42],
    ['un booléen', true],
    ['un tableau', [1, 2, 3]],
    ['un objet vide', {}],
    ['un objet sans identifiant', { type: 'pong', engineVersion: '9.9.9' }],
    ['un identifiant qui n’est pas un nombre', { id: '1', type: 'pong', engineVersion: '9.9.9' }],
  ];

  for (const [name, data] of UNREADABLE) {
    it(`${name} : pas d'exception, et la requête n'attend pas sans fin`, async () => {
      const { client, worker } = start();
      const { tracked } = ping(client, worker);
      expect(() => {
        worker.respond(data);
      }).not.toThrow();
      await elapse(0);
      expect(tracked.state).not.toBe('fulfilled');
      await elapse(GUARD_DELAY_MS);
      expect(tracked.state).not.toBe('pending');
    });
  }

  it('une réponse du bon identifiant mais sans type ne tient pas la promesse', async () => {
    const { client, worker } = start();
    const { tracked, id } = ping(client, worker);
    expect(() => {
      worker.respond({ id });
    }).not.toThrow();
    await elapse(GUARD_DELAY_MS);
    // Sans type, ce n'est pas une réponse du protocole : la requête est rompue, tout de suite ou
    // au délai de garde.
    expectTransportError(tracked);
  });

  it('un événement « messageerror » (donnée que le navigateur ne sait pas relire) ne laisse aucune requête en attente', async () => {
    const { client, worker } = start();
    const first = ping(client, worker);
    const second = ping(client, worker);
    expect(() => {
      worker.emit('messageerror', { data: null });
    }).not.toThrow();
    await elapse(GUARD_DELAY_MS);
    expectTransportError(first.tracked);
    expectTransportError(second.tracked);
  });
});

describe("réponse d'identifiant inconnu", () => {
  it("est ignorée : pas d'exception, la requête en attente n'est ni tenue ni rompue par elle", async () => {
    const { client, worker } = start();
    const { tracked, id } = ping(client, worker);
    expect(() => {
      worker.respond(pong(id + 1000));
      worker.respond({ id: id + 1001, type: 'error', message: 'réponse sans requête' });
      worker.respond(pong(-1));
    }).not.toThrow();
    await elapse(0);
    expect(tracked.state).toBe('pending');

    // Sa vraie réponse la tient ensuite.
    worker.respond(pong(id));
    await elapse(0);
    expect(tracked.state).toBe('fulfilled');
    expect(tracked.value).toEqual(pong(id));
  });

  it('une seconde réponse du même identifiant est ignorée : la promesse garde la première', async () => {
    const { client, worker } = start();
    const { tracked, id } = ping(client, worker);
    worker.respond({ ...pong(id), engineVersion: 'première' });
    await elapse(0);
    expect(() => {
      worker.respond({ ...pong(id), engineVersion: 'seconde' });
    }).not.toThrow();
    await elapse(0);
    expect(tracked.value).toMatchObject({ engineVersion: 'première' });
  });

  it('sans autre réponse, la requête tombe à son délai de garde', async () => {
    const { client, worker } = start();
    const { tracked, id } = ping(client, worker);
    worker.respond(pong(id + 1000));
    await elapse(GUARD_DELAY_MS - 1);
    expect(tracked.state).toBe('pending');
    await elapse(1);
    expectTransportError(tracked);
  });
});

describe('panne du Worker', () => {
  it('un événement « error » rompt toutes les requêtes en attente, sans attendre le délai', async () => {
    const { client, worker } = start();
    const first = ping(client, worker);
    const second = ping(client, worker);
    expect(() => {
      worker.emit('error', { message: 'Uncaught Error: panne simulée' });
    }).not.toThrow();
    await elapse(0);
    expectTransportError(first.tracked);
    expectTransportError(second.tracked);
  });

  it('après la panne, une nouvelle requête est rompue elle aussi, sans attendre 10 s', async () => {
    const { client, worker } = start();
    worker.emit('error', { message: 'Uncaught Error: panne simulée' });
    const late = track(client.send({ type: 'ping' }));
    await elapse(0);
    expectTransportError(late);
  });

  it('après la panne, une réponse tardive ne lève pas d’exception et ne change rien', async () => {
    const { client, worker } = start();
    const { tracked, id } = ping(client, worker);
    worker.emit('error', { message: 'Uncaught Error: panne simulée' });
    await elapse(0);
    const error = tracked.error;
    expect(() => {
      worker.respond(pong(id));
    }).not.toThrow();
    await elapse(GUARD_DELAY_MS);
    expect(tracked.state).toBe('rejected');
    expect(tracked.error).toBe(error);
  });

  it('une requête que postMessage refuse est rompue, et le client sert encore', async () => {
    const { client, worker } = start();
    worker.postFailure = new Error('DataCloneError');
    const refused = track(client.send({ type: 'ping' }));
    await elapse(0);
    expectTransportError(refused);
    expect(worker.posted).toEqual([]);

    worker.postFailure = null;
    const next = ping(client, worker);
    worker.respond(pong(next.id));
    await elapse(0);
    expect(next.tracked.state).toBe('fulfilled');
    // Le délai de la requête refusée ne revient pas rompre autre chose.
    await elapse(GUARD_DELAY_MS);
    expect(next.tracked.state).toBe('fulfilled');
  });
});

describe('arrêt du client', () => {
  it('dispose() arrête le Worker et rompt les requêtes en attente', async () => {
    const { client, worker } = start();
    const { tracked } = ping(client, worker);
    client.dispose();
    await elapse(0);
    expect(worker.terminated).toBe(true);
    expectTransportError(tracked);
  });

  it('après dispose(), une nouvelle requête est rompue sans attendre 10 s', async () => {
    const { client } = start();
    client.dispose();
    const late = track(client.send({ type: 'ping' }));
    await elapse(0);
    expectTransportError(late);
  });
});

describe('aucune requête en attente sans fin', () => {
  it('cinq requêtes, cinq sorts différents : à 10 s, plus aucune n’attend', async () => {
    const { client, worker } = start();
    const answered = ping(client, worker);
    const emptied = ping(client, worker);
    const stranger = ping(client, worker);
    const garbled = ping(client, worker);
    const silent = ping(client, worker);

    expect(() => {
      // Une vraie réponse, une réponse vide, une réponse d'identifiant inconnu, une réponse
      // illisible ; la cinquième requête ne reçoit rien.
      worker.respond(pong(answered.id));
      worker.respond(undefined);
      worker.respond(pong(silent.id + 1000));
      worker.respond('illisible');
    }).not.toThrow();

    await elapse(GUARD_DELAY_MS);
    const states = [answered, emptied, stranger, garbled, silent].map(
      (request) => request.tracked.state,
    );
    expect(states).not.toContain('pending');
    // Aucune des quatre requêtes sans vraie réponse n'a été tenue par erreur.
    expect(states.slice(1)).toEqual(['rejected', 'rejected', 'rejected', 'rejected']);
  });

  it('cent requêtes sans réponse : toutes rompues à 10 s', async () => {
    const { client, worker } = start();
    const requests = Array.from({ length: 100 }, () => ping(client, worker));
    await elapse(GUARD_DELAY_MS - 1);
    expect(requests.every((request) => request.tracked.state === 'pending')).toBe(true);
    await elapse(1);
    expect(requests.every((request) => request.tracked.state === 'rejected')).toBe(true);
  });
});

// Contrat, partie 9.2, point 10 : « Une réponse vide, illisible ou d'identifiant inconnu est
// ignorée : elle ne rejette aucune requête et ne met pas la barre d'état en erreur. »
describe('réponse ignorée (contrat, partie 9.2, point 10)', () => {
  const IGNORED: [string, (id: number) => unknown][] = [
    ['undefined', () => undefined],
    ['null', () => null],
    ['un texte', () => 'pong'],
    ['un nombre', () => 42],
    ['un tableau', () => [1, 2, 3]],
    ['un objet vide', () => ({})],
    ['un objet sans identifiant', () => ({ type: 'pong', engineVersion: '9.9.9' })],
    ['un identifiant qui n’est pas un nombre', (id) => ({ id: String(id), type: 'pong' })],
    ['le bon identifiant, sans type', (id) => ({ id })],
    ['un identifiant inconnu', (id) => pong(id + 1000)],
  ];

  for (const [name, build] of IGNORED) {
    it(`${name} : la requête en attente n'est ni tenue ni rompue, et aboutit ensuite`, async () => {
      const { client, worker } = start();
      const failures: Error[] = [];
      client.onFailure((error) => failures.push(error));
      const { tracked, id } = ping(client, worker);

      worker.respond(build(id));
      await elapse(0);
      expect(tracked.state).toBe('pending');
      // Pas une panne : les écouteurs ne sont pas prévenus, le Worker n'est pas arrêté.
      expect(failures).toEqual([]);
      expect(worker.terminated).toBe(false);

      // La vraie réponse est encore attendue, et prise.
      worker.respond(pong(id));
      await elapse(0);
      expect(tracked.state).toBe('fulfilled');
      expect(tracked.value).toEqual(pong(id));
    });
  }

  it('sans vraie réponse ensuite, la requête est rompue à 10 000 ms, pas avant', async () => {
    const { client, worker } = start();
    const { tracked, id } = ping(client, worker);
    worker.respond(undefined);
    worker.respond({ id });
    await elapse(GUARD_DELAY_MS - 1);
    expect(tracked.state).toBe('pending');
    await elapse(1);
    expectTransportError(tracked);
  });
});

// Contrat, partie 2.9 : requête { id, type: 'dispatch', action, mergeKey? }. La clé de fusion est
// ce qui fait d'un geste continu une seule entrée d'historique (partie 2.7) : si le client ne la
// transmet pas, chaque pas du geste devient une entrée.
describe('dispatch : action et clé de fusion', () => {
  const ACTION = {
    type: 'set-param',
    device: 'd1',
    param: 'gain',
    value: 35,
  } as const;

  it('transmet l’action et la clé de fusion reçues, telles quelles', () => {
    const { client, worker } = start();
    track(client.dispatch(ACTION, 'gain-d1-geste-7'));
    expect(worker.posted).toEqual([
      { id: postedId(worker, 0), type: 'dispatch', action: ACTION, mergeKey: 'gain-d1-geste-7' },
    ]);
  });

  it('deux envois de clés différentes partent chacun avec la sienne', () => {
    const { client, worker } = start();
    track(client.dispatch(ACTION, 'geste-1'));
    track(client.dispatch({ ...ACTION, value: 36 }, 'geste-2'));
    expect(worker.posted.map((message) => (message as { mergeKey?: unknown }).mergeKey)).toEqual([
      'geste-1',
      'geste-2',
    ]);
  });

  it('sans clé de fusion, la requête n’en porte pas', () => {
    const { client, worker } = start();
    track(client.dispatch(ACTION));
    expect(worker.posted).toEqual([{ id: postedId(worker, 0), type: 'dispatch', action: ACTION }]);
    expect(Object.keys(worker.posted[0] as object)).not.toContain('mergeKey');
  });
});

// Contrat, partie 9.2, point 10 : « Une panne du Worker (événement d'erreur) rejette toutes les
// requêtes en attente et passe la barre d'état en erreur : le client expose pour cela un écouteur
// de panne. »
describe('écouteur de panne', () => {
  function failWorker(worker: FakeWorker): void {
    worker.emit('error', { message: 'Uncaught Error: panne simulée' });
  }

  it('une panne prévient chaque écouteur, une fois, avec une erreur lisible', async () => {
    const { client, worker } = start();
    const first: Error[] = [];
    const second: Error[] = [];
    client.onFailure((error) => first.push(error));
    client.onFailure((error) => second.push(error));
    expect(first).toEqual([]);

    failWorker(worker);
    await elapse(0);
    expect(first).toHaveLength(1);
    expect(second).toHaveLength(1);
    expect(first[0]).toBeInstanceOf(Error);
    // Un message pour l'utilisateur : une phrase, pas un code.
    expect(first[0]?.message.length).toBeGreaterThan(10);
  });

  it('sans panne, l’écouteur n’est jamais appelé : ni à la réponse, ni au délai de garde', async () => {
    const { client, worker } = start();
    const failures: Error[] = [];
    client.onFailure((error) => failures.push(error));
    const answered = ping(client, worker);
    worker.respond(pong(answered.id));
    const silent = ping(client, worker);
    await elapse(GUARD_DELAY_MS);
    expect(answered.tracked.state).toBe('fulfilled');
    expect(silent.tracked.state).toBe('rejected');
    // Le délai de garde rompt la requête ; le client, lui, reste utilisable : ce n'est pas une
    // panne du Worker.
    expect(failures).toEqual([]);
  });

  it('un écouteur retiré n’est plus prévenu ; les autres le sont toujours', async () => {
    const { client, worker } = start();
    const removed: Error[] = [];
    const kept: Error[] = [];
    const remove = client.onFailure((error) => removed.push(error));
    client.onFailure((error) => kept.push(error));
    remove();

    failWorker(worker);
    await elapse(0);
    expect(removed).toEqual([]);
    expect(kept).toHaveLength(1);
  });

  it('retirer deux fois le même écouteur ne lève pas d’exception', () => {
    const { client } = start();
    const remove = client.onFailure(() => undefined);
    remove();
    expect(() => {
      remove();
    }).not.toThrow();
  });

  it('une seconde panne ne prévient pas de nouveau', async () => {
    const { client, worker } = start();
    const failures: Error[] = [];
    client.onFailure((error) => failures.push(error));
    failWorker(worker);
    await elapse(0);
    failWorker(worker);
    worker.emit('error', { message: 'Uncaught Error: autre panne' });
    await elapse(GUARD_DELAY_MS);
    expect(failures).toHaveLength(1);
  });
});
