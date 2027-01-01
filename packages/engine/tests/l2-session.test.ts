// Tests d'acceptation du lot L2 : session et protocole du Web Worker (contrat du lot L2, partie
// 2.9, et partie 8, point 10).
//
// Le moteur reste sans mémoire : la session est une valeur, rendue par reduceSession et redonnée à
// l'appel suivant, comme le fera le Worker.
import { describe, expect, it } from 'vitest';
import {
  applyAction,
  evaluate,
  handleRequest,
  listCables,
  readProbes,
  reduceSession,
  validateDocument,
} from '@labo-sono/engine';
import type {
  Action,
  Catalog,
  EngineRequest,
  EngineResponse,
  ProjectDocument,
  Session,
} from '@labo-sono/engine';
import { ENGLISH_WORDS, activeStage, deepFreeze } from './support/l1-fixtures';
import {
  BASE_ACTIONS,
  EXPECTED_REJECTIONS,
  accepted,
  at,
  baseDocument,
  clone,
  emptyDocument,
  expectFrenchSentence,
  l2Catalog,
} from './support/l2-fixtures';

type SessionResponse = Extract<EngineResponse, { type: 'session' }>;

interface Step {
  session: Session;
  response: SessionResponse;
}

// Envoie une requête et attend une réponse « session ».
function send(session: Session | null, request: EngineRequest): Step {
  const result = reduceSession(session, request);
  expect(Object.keys(result).sort()).toEqual(['response', 'session']);
  expect(result.response.id).toBe(request.id);
  if (result.response.type !== 'session') {
    throw new Error(`réponse « session » attendue, « ${result.response.type} » reçue`);
  }
  if (result.session === null) {
    throw new Error('une session ouverte est attendue');
  }
  expect(Object.keys(result.response).sort()).toEqual([
    'canRedo',
    'canUndo',
    'document',
    'id',
    'probes',
    'rejection',
    'state',
    'type',
  ]);
  return { session: result.session, response: result.response };
}

function open(catalog: Catalog, document: ProjectDocument | null = null, plan = 'hall'): Step {
  return send(null, { id: 1, type: 'open-session', catalog, document, plan });
}

function dispatch(step: Step, action: Action, mergeKey?: string): Step {
  const request: EngineRequest =
    mergeKey === undefined
      ? { id: 2, type: 'dispatch', action }
      : { id: 2, type: 'dispatch', action, mergeKey };
  return send(step.session, request);
}

// Joue le plateau de base, action par action.
function played(catalog: Catalog): Step {
  return BASE_ACTIONS.reduce((step, action) => dispatch(step, action), open(catalog));
}

// La réponse décrit le document : état calculé par evaluate, sondes lues par readProbes.
function expectConsistent(catalog: Catalog, response: SessionResponse): void {
  const state = evaluate(catalog, response.document.installation);
  expect(response.state).toEqual(state);
  expect(response.probes).toEqual(readProbes(response.document, state));
}

describe('« open-session »', () => {
  it('sans document : ouvre un document neuf du plan demandé, sans rien à annuler', () => {
    const catalog = l2Catalog();
    const { session, response } = open(catalog, null, 'club');
    expect(response.document).toEqual(emptyDocument('club'));
    expect(response.state).toEqual({ ports: [], faults: [] });
    expect(response.probes).toEqual([]);
    expect(response.canUndo).toBe(false);
    expect(response.canRedo).toBe(false);
    expect(response.rejection).toBeNull();
    expect(Object.keys(session).sort()).toEqual(['catalog', 'history']);
    expect(session.catalog).toEqual(catalog);
    expect(session.history).toEqual({
      past: [],
      present: emptyDocument('club'),
      future: [],
      mergeKey: null,
    });
  });

  it('avec un document valide : la session s’ouvre dessus, sans refus', () => {
    const catalog = l2Catalog();
    const document = baseDocument(catalog);
    const { session, response } = open(catalog, document, 'club');
    expect(response.document).toEqual(document);
    expect(response.rejection).toBeNull();
    expect(response.canUndo).toBe(false);
    expect(response.canRedo).toBe(false);
    expect(session.history.present).toEqual(document);
    expectConsistent(catalog, response);
    // Le micro, visé par la voix, porte un signal.
    expect(response.state.ports.length).toBeGreaterThan(0);
  });

  // Partie 8, point 22 : « le plan n'est lu que s'il faut créer un document neuf. Avec un document
  // valide, un plan inconnu est sans effet. »
  it('avec un document valide et un plan inconnu : la session s’ouvre sur le document, sans erreur', () => {
    const catalog = l2Catalog();
    const document = baseDocument(catalog);
    const { session, response } = open(catalog, document, 'stadium');
    expect(response.document).toEqual(document);
    expect(response.document.plan).toBe('hall');
    expect(response.rejection).toBeNull();
    expect(response.canUndo).toBe(false);
    expect(session.history.present).toEqual(document);
    expectConsistent(catalog, response);
  });

  // Le plan sert quand il faut un document neuf : document invalide et plan inconnu, aucun document
  // ne peut être ouvert (partie 8, point 10).
  it('avec un document invalide et un plan inconnu : réponse « error », aucune session', () => {
    const catalog = l2Catalog();
    const document = { ...baseDocument(catalog), seq: 0 };
    const result = reduceSession(null, {
      id: 6,
      type: 'open-session',
      catalog,
      document,
      plan: 'stadium',
    });
    expect(result.response.type).toBe('error');
    expect(result.session).toBeNull();
  });

  it('avec un document invalide : document neuf du plan demandé, et le refus dit pourquoi', () => {
    const catalog = l2Catalog();
    const invalid = clone(baseDocument(catalog));
    // c6 raccourci à 2,5 m pour 5 m à couvrir.
    invalid.installation.cables.forEach((cable) => {
      cable.lengthM = cable.id === 'c6' ? 2.5 : cable.lengthM;
    });
    expect(validateDocument(catalog, invalid).ok).toBe(false);
    const { session, response } = open(catalog, invalid, 'club');
    expect(response.document).toEqual(emptyDocument('club'));
    expect(response.rejection?.code).toBe('cable-too-short');
    expectFrenchSentence(response.rejection?.message, 'open-session');
    expect(Object.keys(response.rejection ?? {}).sort()).toEqual(['code', 'message']);
    expect(response.canUndo).toBe(false);
    expect(session.history.past).toEqual([]);
  });

  // Partie 8, point 3 : un format inattendu porte le motif « invalid-document ».
  it('avec un document d’un autre format : document neuf, refus « invalid-document »', () => {
    const catalog = l2Catalog();
    const invalid = { ...clone(baseDocument(catalog)), format: 'autre-format' };
    const { response } = open(catalog, invalid as unknown as ProjectDocument, 'hall');
    expect(response.document).toEqual(emptyDocument('hall'));
    expect(response.rejection?.code).toBe('invalid-document');
    expectFrenchSentence(response.rejection?.message, 'open-session');
  });

  // Partie 8, point 10 : plan inconnu, réponse « error », session inchangée.
  it('avec un plan inconnu, sans session : réponse « error » en français, toujours aucune session', () => {
    const catalog = l2Catalog();
    const result = reduceSession(null, {
      id: 7,
      type: 'open-session',
      catalog,
      document: null,
      plan: 'stadium',
    });
    expect(result.session).toBeNull();
    expect(result.response.id).toBe(7);
    expect(result.response.type).toBe('error');
    if (result.response.type !== 'error') {
      throw new Error('réponse « error » attendue');
    }
    expect(Object.keys(result.response).sort()).toEqual(['id', 'message', 'type']);
    expect(result.response.message.trim().length).toBeGreaterThan(0);
    expect(result.response.message).not.toMatch(ENGLISH_WORDS);
  });

  it('avec un plan inconnu, par-dessus une session : réponse « error », la session reste telle quelle', () => {
    const catalog = l2Catalog();
    const first = played(catalog);
    const before = JSON.stringify(first.session);
    const result = reduceSession(first.session, {
      id: 8,
      type: 'open-session',
      catalog,
      document: null,
      plan: 'stadium',
    });
    expect(result.response.type).toBe('error');
    expect(result.session).toEqual(first.session);
    expect(JSON.stringify(result.session)).toBe(before);
    // La session d'avant répond toujours.
    if (result.session === null) {
      throw new Error('la session d’avant est attendue');
    }
    expect(send(result.session, { id: 9, type: 'undo' }).response.canRedo).toBe(true);
  });

  it('ouvrir une session par-dessus une autre repart de zéro', () => {
    const catalog = l2Catalog();
    const first = played(catalog);
    expect(first.response.canUndo).toBe(true);
    const again = send(first.session, {
      id: 9,
      type: 'open-session',
      catalog,
      document: null,
      plan: 'hall',
    });
    expect(again.response.document).toEqual(emptyDocument('hall'));
    expect(again.response.canUndo).toBe(false);
    expect(again.response.canRedo).toBe(false);
  });
});

describe('« dispatch »', () => {
  it('action acceptée : nouveau document, état recalculé, rien de refusé, une entrée à annuler', () => {
    const catalog = l2Catalog();
    const step = dispatch(open(catalog), { type: 'add-device', def: 'pre', at: at(5, 6) });
    expect(step.response.rejection).toBeNull();
    expect(step.response.document.installation.devices.map((d) => d.id)).toEqual(['d1']);
    expect(step.response.state.ports.map((port) => `${port.device}.${port.port}`)).toEqual([
      'd1.in',
      'd1.out',
    ]);
    expect(step.response.canUndo).toBe(true);
    expect(step.response.canRedo).toBe(false);
    expect(step.session.history.past).toEqual([emptyDocument()]);
    expect(step.session.history.present).toEqual(step.response.document);
  });

  it('rejoue le plateau de base : même document que par applyAction, état et sondes cohérents', () => {
    const catalog = l2Catalog();
    const step = dispatch(played(catalog), { type: 'add-probe', cable: 'c6' });
    const expected = clone(baseDocument(catalog));
    expected.seq = 8;
    expected.probes = [{ id: 'p8', cable: 'c6' }];
    expect(step.response.document).toEqual(expected);
    expectConsistent(catalog, step.response);
    expect(step.response.probes.map((reading) => reading.probe)).toEqual(['p8']);
    expect(step.session.history.past).toHaveLength(BASE_ACTIONS.length + 1);
  });

  it('action refusée : le document et l’historique ne changent pas, le refus porte le motif', () => {
    const catalog = l2Catalog();
    const before = played(catalog);
    const after = dispatch(before, { type: 'set-param', device: 'd2', param: 'gain', value: 500 });
    expect(after.response.rejection?.code).toBe('invalid-value');
    expect(EXPECTED_REJECTIONS).toContain(after.response.rejection?.code);
    expectFrenchSentence(after.response.rejection?.message, 'dispatch');
    expect(after.response.document).toEqual(before.response.document);
    expect(after.response.state).toEqual(before.response.state);
    expect(after.response.canUndo).toBe(before.response.canUndo);
    expect(after.response.canRedo).toBe(before.response.canRedo);
    expect(after.session.history).toEqual(before.session.history);
  });

  it('un refus après un « annuler » ne vide pas ce qui reste à rétablir', () => {
    const catalog = l2Catalog();
    const undone = send(played(catalog).session, { id: 3, type: 'undo' });
    expect(undone.response.canRedo).toBe(true);
    const refused = dispatch(undone, { type: 'add-device', def: 'theremin', at: at(1, 1) });
    expect(refused.response.rejection?.code).toBe('unknown-reference');
    expect(refused.response.canRedo).toBe(true);
  });

  it('une action acceptée après un « annuler » vide ce qui restait à rétablir', () => {
    const catalog = l2Catalog();
    const undone = send(played(catalog).session, { id: 3, type: 'undo' });
    const after = dispatch(undone, { type: 'add-device', def: 'spk', at: at(4, 4) });
    expect(after.response.canRedo).toBe(false);
    expect(after.response.canUndo).toBe(true);
  });

  it('clé de fusion : un geste continu ne fait qu’une entrée dans l’historique', () => {
    const catalog = l2Catalog();
    const before = played(catalog);
    const gain = (value: number): Action => ({
      type: 'set-param',
      device: 'd2',
      param: 'gain',
      value,
    });
    const moved = [10, 11, 12, 13].reduce(
      (step, value) => dispatch(step, gain(value), 'gain:d2'),
      before,
    );
    expect(moved.response.document.installation.devices[1]?.params.gain).toBe(13);
    expect(moved.session.history.past).toHaveLength(before.session.history.past.length + 1);
    // Un seul « annuler » ramène au document d'avant le geste.
    const undone = send(moved.session, { id: 3, type: 'undo' });
    expect(undone.response.document).toEqual(before.response.document);
  });

  // Partie 8, point 9 : « undo » et « redo » remettent la clé à null.
  it('après annuler puis rétablir, la même clé de fusion ouvre une nouvelle entrée', () => {
    const catalog = l2Catalog();
    const before = played(catalog);
    const gain = (value: number): Action => ({
      type: 'set-param',
      device: 'd2',
      param: 'gain',
      value,
    });
    const first = dispatch(dispatch(before, gain(10), 'gain:d2'), gain(11), 'gain:d2');
    const undone = send(first.session, { id: 3, type: 'undo' });
    expect(undone.session.history.mergeKey).toBeNull();
    const redone = send(undone.session, { id: 4, type: 'redo' });
    expect(redone.session.history.mergeKey).toBeNull();
    expect(redone.response.document).toEqual(first.response.document);
    const second = dispatch(redone, gain(20), 'gain:d2');
    expect(second.session.history.past).toHaveLength(before.session.history.past.length + 2);
    // Un « annuler » ramène au gain de 11 dB, pas au document d'avant le premier geste.
    expect(send(second.session, { id: 5, type: 'undo' }).response.document).toEqual(
      first.response.document,
    );
  });

  it('une action sans effet ne fait pas d’entrée dans l’historique', () => {
    const catalog = l2Catalog();
    const before = played(catalog);
    // Le préampli d2 est déjà en (5 ; 6).
    const after = dispatch(before, {
      type: 'move-device',
      device: 'd2',
      part: 'main',
      to: at(5, 6),
    });
    expect(after.response.rejection).toBeNull();
    expect(after.session.history).toEqual(before.session.history);
  });

  it('sans clé de fusion, chaque action fait son entrée', () => {
    const catalog = l2Catalog();
    const before = played(catalog);
    const gain = (value: number): Action => ({
      type: 'set-param',
      device: 'd2',
      param: 'gain',
      value,
    });
    const moved = [10, 11, 12].reduce((step, value) => dispatch(step, gain(value)), before);
    expect(moved.session.history.past).toHaveLength(before.session.history.past.length + 3);
  });
});

// D-044 : « Erreur du calcul après une action acceptée : réponse error, session inchangée. »
//
// Le cas se provoque par l'API publique avec un modèle mal décrit. Contrat du lot L1, partie 8,
// points 30 et 50 : un transformateur sur un chemin actif lève une EngineError au calcul, pour un
// appareil posé seulement ; « un modèle fautif présent au catalogue mais non posé ne gêne pas ».
// La session s'ouvre donc avec ce catalogue ; l'action « add-device » de ce modèle est acceptée (une
// action ne lit pas les chemins internes) ; c'est le calcul de l'état du nouveau document qui échoue.
describe('erreur du calcul après une action acceptée (D-044)', () => {
  function faultyCatalog(): Catalog {
    const base = l2Catalog();
    return {
      ...base,
      equipment: [
        ...base.equipment,
        activeStage({ id: 'faulty', stages: [{ kind: 'transformer', ratio: 2 }] }),
      ],
    };
  }
  const addFaulty: Action = { type: 'add-device', def: 'faulty', at: at(4, 4) };

  it('prémisses : le modèle fautif n’empêche ni l’ouverture ni l’action, seul le calcul échoue', () => {
    const catalog = faultyCatalog();
    const before = played(catalog);
    expect(before.response.rejection).toBeNull();
    const after = accepted(applyAction(catalog, before.response.document, addFaulty));
    expect(after.installation.devices.map((device) => device.def)).toContain('faulty');
    expect(() => evaluate(catalog, after.installation)).toThrow();
  });

  it('réponse « error » en français, session inchangée, qui répond toujours', () => {
    const catalog = faultyCatalog();
    const before = played(catalog);
    const snapshot = JSON.stringify(before.session);
    let result: ReturnType<typeof reduceSession> | undefined;
    expect(() => {
      result = reduceSession(before.session, { id: 31, type: 'dispatch', action: addFaulty });
    }).not.toThrow();
    if (result === undefined) {
      throw new Error('une réponse est attendue');
    }
    expect(result.response.id).toBe(31);
    expect(result.response.type).toBe('error');
    if (result.response.type !== 'error') {
      throw new Error('réponse « error » attendue');
    }
    expect(Object.keys(result.response).sort()).toEqual(['id', 'message', 'type']);
    expect(result.response.message.trim().length).toBeGreaterThan(0);
    expect(result.response.message).not.toMatch(ENGLISH_WORDS);
    // La session rendue est celle d'avant : ni document, ni historique nouveaux.
    expect(result.session).toEqual(before.session);
    expect(JSON.stringify(result.session)).toBe(snapshot);
    expect(JSON.stringify(before.session)).toBe(snapshot);
    if (result.session === null) {
      throw new Error('la session d’avant est attendue');
    }
    // Elle répond toujours : le document présent est celui d'avant, l'appareil fautif n'y est pas,
    // et une action saine s'enchaîne sur le même historique.
    const next = dispatch(
      { session: result.session, response: before.response },
      { type: 'add-device', def: 'spk', at: at(4, 4) },
    );
    expect(next.response.rejection).toBeNull();
    expect(next.response.document.installation.devices.map((device) => device.def)).not.toContain(
      'faulty',
    );
    expect(next.session.history.past).toHaveLength(before.session.history.past.length + 1);
    expect(next.session.history.past.at(-1)).toEqual(before.response.document);
  });

  it('avec une clé de fusion : l’action fautive ne laisse pas de clé en cours', () => {
    const catalog = faultyCatalog();
    const before = played(catalog);
    const result = reduceSession(before.session, {
      id: 32,
      type: 'dispatch',
      action: addFaulty,
      mergeKey: 'pose',
    });
    expect(result.response.type).toBe('error');
    expect(result.session).toEqual(before.session);
    expect(result.session?.history.mergeKey).toBe(before.session.history.mergeKey);
  });

  it('sur une session neuve : rien à annuler après l’erreur', () => {
    const catalog = faultyCatalog();
    const start = open(catalog);
    const result = reduceSession(start.session, { id: 33, type: 'dispatch', action: addFaulty });
    expect(result.response.type).toBe('error');
    expect(result.session).toEqual(start.session);
    if (result.session === null) {
      throw new Error('la session d’avant est attendue');
    }
    const undone = send(result.session, { id: 34, type: 'undo' });
    expect(undone.response.canUndo).toBe(false);
    expect(undone.response.document).toEqual(emptyDocument());
  });
});

describe('« undo » et « redo »', () => {
  it('annule puis rétablit la dernière action ; canUndo et canRedo suivent', () => {
    const catalog = l2Catalog();
    const one = dispatch(open(catalog), { type: 'add-device', def: 'pre', at: at(5, 6) });
    const two = dispatch(one, { type: 'add-device', def: 'mic', at: at(2, 2) });
    const back = send(two.session, { id: 3, type: 'undo' });
    expect(back.response.document).toEqual(one.response.document);
    expect(back.response.state).toEqual(one.response.state);
    expect(back.response.canUndo).toBe(true);
    expect(back.response.canRedo).toBe(true);
    expect(back.response.rejection).toBeNull();
    const start = send(back.session, { id: 4, type: 'undo' });
    expect(start.response.document).toEqual(emptyDocument());
    expect(start.response.canUndo).toBe(false);
    expect(start.response.canRedo).toBe(true);
    const forward = send(send(start.session, { id: 5, type: 'redo' }).session, {
      id: 6,
      type: 'redo',
    });
    expect(forward.response.document).toEqual(two.response.document);
    expect(forward.response.canUndo).toBe(true);
    expect(forward.response.canRedo).toBe(false);
    expectConsistent(catalog, forward.response);
  });

  it('sans rien à annuler ni à rétablir : la réponse rend le même document', () => {
    const catalog = l2Catalog();
    const start = open(catalog);
    const undone = send(start.session, { id: 3, type: 'undo' });
    expect(undone.response.document).toEqual(emptyDocument());
    expect(undone.response.canUndo).toBe(false);
    const redone = send(start.session, { id: 4, type: 'redo' });
    expect(redone.response.document).toEqual(emptyDocument());
    expect(redone.response.canRedo).toBe(false);
  });

  // Partie 8, point 23 : un « annuler » ou un « rétablir » sans effet rend l'historique tel quel,
  // clé de fusion comprise. Un « rétablir » sans effet au milieu d'un geste continu ne le coupe pas.
  it('« redo » sans effet : la session reste telle quelle, le geste en cours continue de fusionner', () => {
    const catalog = l2Catalog();
    const before = played(catalog);
    const gain = (value: number): Action => ({
      type: 'set-param',
      device: 'd2',
      param: 'gain',
      value,
    });
    const first = dispatch(before, gain(10), 'gain:d2');
    expect(first.session.history.mergeKey).toBe('gain:d2');
    const redone = send(first.session, { id: 4, type: 'redo' });
    expect(redone.session).toEqual(first.session);
    expect(redone.session.history.mergeKey).toBe('gain:d2');
    const second = dispatch(redone, gain(11), 'gain:d2');
    expect(second.session.history.past).toHaveLength(before.session.history.past.length + 1);
    expect(send(second.session, { id: 5, type: 'undo' }).response.document).toEqual(
      before.response.document,
    );
  });

  it('« undo » sans effet : la session reste telle quelle', () => {
    const catalog = l2Catalog();
    const start = open(catalog);
    const undone = send(start.session, { id: 3, type: 'undo' });
    expect(undone.session).toEqual(start.session);
    expect(JSON.stringify(undone.session)).toBe(JSON.stringify(start.session));
  });

  it('« new-document » et « replace-document » s’annulent comme les autres actions', () => {
    const catalog = l2Catalog();
    const before = played(catalog);
    const fresh = dispatch(before, { type: 'new-document', plan: 'club' });
    expect(fresh.response.document).toEqual(emptyDocument('club'));
    expect(send(fresh.session, { id: 3, type: 'undo' }).response.document).toEqual(
      before.response.document,
    );
    const other = clone(emptyDocument('club'));
    const replaced = dispatch(before, { type: 'replace-document', document: other });
    expect(replaced.response.document).toEqual(other);
    expect(replaced.response.canUndo).toBe(true);
    expect(send(replaced.session, { id: 3, type: 'undo' }).response.document).toEqual(
      before.response.document,
    );
  });
});

describe('« list-cables »', () => {
  it('rend le choix de câbles du document de la session, sans toucher à la session', () => {
    const catalog = l2Catalog();
    const step = dispatch(played(catalog), { type: 'add-device', def: 'pre', at: at(10, 6) });
    const a = { device: 'd5', port: 'out' };
    const b = { device: 'd8', port: 'in' };
    const result = reduceSession(step.session, { id: 12, type: 'list-cables', a, b });
    expect(result.response).toEqual({
      id: 12,
      type: 'cables',
      choice: listCables(catalog, step.response.document, a, b),
    });
    expect(result.session).toEqual(step.session);
    if (result.response.type !== 'cables') {
      throw new Error('réponse « cables » attendue');
    }
    // d5 en (10 ; 3), d8 en (10 ; 6) : 3 m ; le premier câble est le XLR, 5 m suggérés.
    expect(result.response.choice.options[0]?.def).toBe('xlr');
    expect(result.response.choice.options[0]?.suggestedLengthM).toBe(5);
  });

  it('un refus de câblage est une réponse « cables », pas une erreur', () => {
    const catalog = l2Catalog();
    const step = played(catalog);
    const a = { device: 'd1', port: 'out' };
    const result = reduceSession(step.session, { id: 13, type: 'list-cables', a, b: a });
    if (result.response.type !== 'cables') {
      throw new Error('réponse « cables » attendue');
    }
    expect(result.response.choice.options).toEqual([]);
    expect(result.response.choice.refusal?.code).toBe('port-occupied');
  });
});

describe('sans session ouverte', () => {
  it.each<[string, EngineRequest]>([
    ['dispatch', { id: 21, type: 'dispatch', action: { type: 'new-document', plan: 'hall' } }],
    ['undo', { id: 22, type: 'undo' }],
    ['redo', { id: 23, type: 'redo' }],
    [
      'list-cables',
      {
        id: 24,
        type: 'list-cables',
        a: { device: 'd1', port: 'out' },
        b: { device: 'd2', port: 'in' },
      },
    ],
  ])('« %s » : réponse « error » en français, aucune session', (_type, request) => {
    const result = reduceSession(null, request);
    expect(result.session).toBeNull();
    expect(result.response.id).toBe(request.id);
    expect(result.response.type).toBe('error');
    if (result.response.type !== 'error') {
      throw new Error('réponse « error » attendue');
    }
    expect(result.response.message.trim().length).toBeGreaterThan(0);
    expect(result.response.message).not.toMatch(ENGLISH_WORDS);
  });
});

// Partie 8, point 10 : « ping », « evaluate » et « check-connection » sont traitées comme par
// handleRequest, et laissent la session telle quelle.
describe('requêtes du lot L1', () => {
  function l1Requests(catalog: Catalog): EngineRequest[] {
    const installation = baseDocument(catalog).installation;
    return [
      { id: 31, type: 'ping' },
      { id: 32, type: 'evaluate', catalog, installation },
      {
        id: 33,
        type: 'check-connection',
        catalog,
        installation,
        // d5.out (boîte de direct) vers d2.in (préampli) : d2.in porte déjà le câble c6.
        cable: {
          id: 'essai',
          def: 'xlr',
          lengthM: 10,
          ends: [
            { device: 'd5', port: 'out' },
            { device: 'd2', port: 'in' },
          ],
        },
      },
      // Requête « evaluate » mal formée : handleRequest répond « error ».
      {
        id: 34,
        type: 'evaluate',
        catalog,
        installation: null as unknown as ProjectDocument['installation'],
      },
    ];
  }

  it('sans session : même réponse que handleRequest, toujours aucune session', () => {
    const catalog = l2Catalog();
    const types: string[] = [];
    for (const request of l1Requests(catalog)) {
      const result = reduceSession(null, request);
      expect(result.session, request.type).toBeNull();
      expect(result.response, request.type).toEqual(handleRequest(request));
      types.push(result.response.type);
    }
    expect(types).toEqual(['pong', 'state', 'connection', 'error']);
  });

  it('avec une session : même réponse que handleRequest, la session reste telle quelle', () => {
    const catalog = l2Catalog();
    // La session porte un autre plateau que les requêtes : seules les données de la requête sont
    // lues.
    const step = dispatch(open(catalog), { type: 'add-device', def: 'spk', at: at(4, 4) });
    const before = JSON.stringify(step.session);
    for (const request of l1Requests(catalog)) {
      const result = reduceSession(step.session, request);
      expect(result.response, request.type).toEqual(handleRequest(request));
      expect(result.response.id).toBe(request.id);
      expect(result.session, request.type).toEqual(step.session);
      expect(JSON.stringify(result.session), request.type).toBe(before);
    }
  });

  it('« evaluate » rend l’état de l’installation de la requête ; « check-connection » son refus', () => {
    const catalog = l2Catalog();
    const [, evaluateRequest, checkRequest] = l1Requests(catalog);
    if (evaluateRequest === undefined || checkRequest === undefined) {
      throw new Error('requêtes attendues');
    }
    const state = reduceSession(null, evaluateRequest).response;
    expect(state).toEqual({
      id: 32,
      type: 'state',
      state: evaluate(catalog, baseDocument(catalog).installation),
    });
    const connection = reduceSession(null, checkRequest).response;
    if (connection.type !== 'connection') {
      throw new Error('réponse « connection » attendue');
    }
    expect(connection.result.ok).toBe(false);
    if (connection.result.ok) {
      throw new Error('refus attendu');
    }
    expect(connection.result.reason).toBe('port-occupied');
  });
});

describe('pureté de reduceSession', () => {
  it('ne modifie ni la session ni la requête reçues, même gelées en profondeur', () => {
    const catalog = l2Catalog();
    const session = deepFreeze(played(catalog).session);
    const before = JSON.stringify(session);
    const requests: EngineRequest[] = [
      { id: 41, type: 'dispatch', action: { type: 'add-device', def: 'spk', at: at(4, 4) } },
      {
        id: 42,
        type: 'dispatch',
        action: { type: 'set-param', device: 'd2', param: 'gain', value: 500 },
      },
      {
        id: 43,
        type: 'dispatch',
        action: { type: 'set-param', device: 'd2', param: 'gain', value: 5 },
        mergeKey: 'gain',
      },
      { id: 44, type: 'undo' },
      { id: 45, type: 'redo' },
      {
        id: 46,
        type: 'list-cables',
        a: { device: 'd5', port: 'out' },
        b: { device: 'd2', port: 'in' },
      },
    ];
    for (const request of requests) {
      const frozen = deepFreeze(request);
      expect(() => reduceSession(session, frozen), request.type).not.toThrow();
      expect(JSON.stringify(session), request.type).toBe(before);
    }
  });

  it('même session et même requête : même réponse, à l’octet près', () => {
    const catalog = l2Catalog();
    const request: EngineRequest = {
      id: 51,
      type: 'dispatch',
      action: { type: 'add-probe', cable: 'c7' },
    };
    const first = reduceSession(played(catalog).session, request);
    const second = reduceSession(played(l2Catalog()).session, clone(request));
    expect(JSON.stringify(second)).toBe(JSON.stringify(first));
  });
});

// ---------------------------------------------------------------------------------------------
// Requête illisible (D-044)
// ---------------------------------------------------------------------------------------------

// D-044 : « Action ou requête illisible : refus invalid-value ou réponse error, jamais
// d'exception ». Une requête arrive d'un message du Worker : rien ne garantit sa forme.
function sendUnreadable(session: Session | null, given: unknown): ReturnType<typeof reduceSession> {
  try {
    return reduceSession(session, given as EngineRequest);
  } catch (error) {
    throw new Error(`exception au lieu d'une réponse : ${String(error)}`, { cause: error });
  }
}

function expectError(response: EngineResponse, what: string): void {
  if (response.type !== 'error') {
    throw new Error(`${what} : réponse « error » attendue, « ${response.type} » reçue`);
  }
  expect(Object.keys(response).sort(), what).toEqual(['id', 'message', 'type']);
  expect(response.message.trim().length, what).toBeGreaterThan(0);
  expect(response.message, what).not.toMatch(ENGLISH_WORDS);
}

const UNREADABLE_REQUESTS: [string, unknown][] = [
  ['null', null],
  ['undefined', undefined],
  ['un nombre', 42],
  ['un texte', 'undo'],
  ['une liste', [{ id: 60, type: 'undo' }]],
  ['un objet vide', {}],
  ['un objet sans « type »', { id: 61 }],
  ['un « type » null', { id: 62, type: null }],
  ['un « type » qui est un nombre', { id: 63, type: 7 }],
  ['un « type » inconnu', { id: 64, type: 'rewind' }],
  ['un « type » qui est une action, pas une requête', { id: 65, type: 'add-device' }],
  ['un objet sans « id »', { type: 'undo' }],
  ['un « id » en texte', { id: '66', type: 'undo' }],
  ['un « id » null', { id: null, type: 'undo' }],
];

describe('requête illisible : une réponse « error », jamais une exception', () => {
  it.each(UNREADABLE_REQUESTS)(
    '%s, session ouverte : « error », la session reste',
    (what, given) => {
      const catalog = l2Catalog();
      const session = deepFreeze(played(catalog).session);
      const before = JSON.stringify(session);
      const result = sendUnreadable(session, given);
      expect(Object.keys(result).sort()).toEqual(['response', 'session']);
      expectError(result.response, what);
      expect(result.session).toEqual(session);
      expect(JSON.stringify(result.session)).toBe(before);
    },
  );

  it.each(UNREADABLE_REQUESTS)(
    '%s, sans session : « error », toujours aucune session',
    (what, given) => {
      const result = sendUnreadable(null, given);
      expectError(result.response, what);
      expect(result.session).toBeNull();
    },
  );

  // La réponse porte l'identifiant de la requête quand il est lisible.
  it('un « type » inconnu avec un « id » lisible : la réponse « error » porte cet identifiant', () => {
    const catalog = l2Catalog();
    const result = sendUnreadable(played(catalog).session, { id: 64, type: 'rewind' });
    expectError(result.response, 'type inconnu');
    expect(result.response.id).toBe(64);
  });

  // L'enveloppe est lisible, l'action ne l'est pas : la réponse est une réponse « session », et le
  // refus porte « invalid-value » (D-044). Le document et l'historique ne changent pas (contrat,
  // partie 2.9 : « action refusée, le document et l'historique ne changent pas »).
  it.each<[string, Record<string, unknown>]>([
    ['sans action', {}],
    ['action null', { action: null }],
    ['action en texte', { action: 'add-device' }],
    ['action en liste', { action: [] }],
    ['action vide', { action: {} }],
    ['action d’un genre inconnu', { action: { type: 'paint-device', device: 'd1' } }],
  ])('« dispatch », %s : refus « invalid-value », rien ne change', (what, fields) => {
    const catalog = l2Catalog();
    const before = played(catalog);
    const frozen = deepFreeze(before.session);
    const result = sendUnreadable(frozen, { id: 67, type: 'dispatch', ...fields });
    if (result.response.type !== 'session') {
      throw new Error(`${what} : réponse « session » attendue, « ${result.response.type} » reçue`);
    }
    expect(result.response.id).toBe(67);
    expect(result.response.rejection?.code).toBe('invalid-value');
    expectFrenchSentence(result.response.rejection?.message, what);
    expect(result.response.document).toEqual(before.response.document);
    expect(result.response.canUndo).toBe(before.response.canUndo);
    expect(result.response.canRedo).toBe(before.response.canRedo);
    expect(result.session?.history).toEqual(before.session.history);
  });

  // Une requête du bon genre dont un champ manque. Le contrat ne dit pas si la réponse est
  // « error » (requête illisible, D-044) ou la réponse ordinaire porteuse d'un refus : le test exige
  // ce qui est sûr, aucune exception, une réponse du protocole au même identifiant, et un plateau
  // qui ne change pas.
  it.each<[string, Record<string, unknown>]>([
    ['« list-cables » sans ports', { type: 'list-cables' }],
    ['« list-cables », ports null', { type: 'list-cables', a: null, b: null }],
    ['« list-cables », un seul port', { type: 'list-cables', a: { device: 'd5', port: 'out' } }],
    ['« dispatch », action sans ses champs', { type: 'dispatch', action: { type: 'add-device' } }],
    ['« dispatch », clé de fusion en nombre', { type: 'dispatch', action: null, mergeKey: 3 }],
  ])('%s : une réponse, pas d’exception, le plateau reste', (what, fields) => {
    const catalog = l2Catalog();
    const before = played(catalog);
    const result = sendUnreadable(deepFreeze(before.session), { id: 68, ...fields });
    expect(result.response.id, what).toBe(68);
    expect(['cables', 'error', 'session'], what).toContain(result.response.type);
    expect(result.session?.history.present, what).toEqual(before.response.document);
    expect(result.session?.history.past, what).toEqual(before.session.history.past);
  });
});

describe('« open-session » illisible', () => {
  it.each<[string, Record<string, unknown>]>([
    ['sans catalogue', { document: null, plan: 'hall' }],
    ['catalogue null', { catalog: null, document: null, plan: 'hall' }],
    ['catalogue vide', { catalog: {}, document: null, plan: 'hall' }],
    ['catalogue en texte', { catalog: 'catalogue', document: null, plan: 'hall' }],
  ])('%s : réponse « error », aucune session', (what, fields) => {
    const result = sendUnreadable(null, { id: 69, type: 'open-session', ...fields });
    expectError(result.response, what);
    expect(result.response.id).toBe(69);
    expect(result.session).toBeNull();
  });

  it('sans plan et sans document : réponse « error », aucune session', () => {
    const result = sendUnreadable(null, { id: 70, type: 'open-session', catalog: l2Catalog() });
    expectError(result.response, 'open-session sans plan');
    expect(result.session).toBeNull();
  });

  // D-044, « Document importé » : « un objet manquant ou mal typé donne invalid-document ». Comme
  // tout document refusé, il est écarté et la session s'ouvre sur un document neuf (contrat,
  // partie 2.9).
  it.each<[string, unknown]>([
    ['un texte', '{"format":"labo-sono-installation"}'],
    ['un nombre', 12],
    ['une liste', []],
    ['un objet vide', {}],
  ])('document qui est %s : document neuf, refus « invalid-document »', (what, document) => {
    const catalog = l2Catalog();
    const result = sendUnreadable(null, {
      id: 71,
      type: 'open-session',
      catalog,
      document,
      plan: 'club',
    });
    if (result.response.type !== 'session') {
      throw new Error(`${what} : réponse « session » attendue, « ${result.response.type} » reçue`);
    }
    expect(result.response.document).toEqual(emptyDocument('club'));
    expect(result.response.rejection?.code).toBe('invalid-document');
    expectFrenchSentence(result.response.rejection?.message, what);
    expect(result.session?.history.past).toEqual([]);
  });

  // Le plateau gardé par le navigateur est relu d'un texte JSON, où un nombre non fini est devenu
  // « null » (D-044 : « un nombre illisible donne invalid-value »).
  it('document relu de JSON avec une coordonnée « null » : document neuf, refus « invalid-value »', () => {
    const catalog = l2Catalog();
    const damaged = clone(baseDocument(catalog));
    damaged.layout.sources.s3 = { xM: Number.NaN, yM: 1 };
    const reread = JSON.parse(JSON.stringify(damaged)) as ProjectDocument;
    // Contrôle du test : le passage par JSON a bien écrit « null ».
    expect(reread.layout.sources.s3?.xM).toBeNull();
    const { session, response } = open(catalog, reread, 'club');
    expect(response.document).toEqual(emptyDocument('club'));
    expect(response.rejection?.code).toBe('invalid-value');
    expectFrenchSentence(response.rejection?.message, 'open-session');
    expect(session.history.past).toEqual([]);
  });
});
