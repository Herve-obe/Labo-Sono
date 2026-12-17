// Tests d'acceptation du lot L2 : déterminisme (contrat du lot L2, partie 5, point 1 : « même suite
// d'actions, même document, à l'octet près en JSON »).
import { describe, expect, it } from 'vitest';
import {
  applyAction,
  evaluate,
  readProbes,
  reduceSession,
  validateDocument,
} from '@labo-sono/engine';
import type { Action, EngineRequest, ProjectDocument, Session } from '@labo-sono/engine';
import { BASE_ACTIONS, at, clone, emptyDocument, l2Catalog } from './support/l2-fixtures';

const port = (device: string, portId: string): { device: string; port: string } => ({
  device,
  port: portId,
});

// Une longue suite d'actions, acceptées et refusées, qui passe par tous les genres d'objets.
const SCRIPT: Action[] = [
  ...BASE_ACTIONS,
  { type: 'add-device', def: 'box', at: at(4, 8) },
  { type: 'move-device', device: 'd8', part: 'fan', to: at(9, 8) },
  { type: 'add-device', def: 'theremin', at: at(1, 1) }, // refusée
  { type: 'set-param', device: 'd2', param: 'gain', value: 37.5 },
  { type: 'set-param', device: 'd2', param: 'gain', value: 500 }, // refusée
  { type: 'add-device', def: 'pre', at: at(10, 6) },
  { type: 'add-cable', def: 'xlr', lengthM: 5, ends: [port('d5', 'out'), port('d9', 'in')] },
  { type: 'add-probe', cable: 'c10' },
  { type: 'add-probe', cable: 'c6' },
  { type: 'set-cable-length', cable: 'c6', lengthM: 10 },
  { type: 'move-device', device: 'd2', part: 'main', to: at(5.1, 7.9) },
  { type: 'move-device', device: 'd2', part: 'main', to: at(19, 11.5) }, // refusée : câble trop court
  { type: 'add-source', profile: 'voice', effort: 'high', at: at(6.3, 1.2) },
  { type: 'add-device', def: 'cond', at: at(6, 2) },
  { type: 'aim-microphone', microphone: 'd14', source: 's13', distanceM: 0.35 },
  { type: 'set-source-effort', source: 's3', effort: 'low' },
  { type: 'move-source', source: 's13', to: at(7, 1) },
  { type: 'remove-probe', probe: 'p11' },
  { type: 'remove-device', device: 'd4' },
  { type: 'unaim-microphone', microphone: 'd1' },
  { type: 'aim-microphone', microphone: 'd1', source: 's13', distanceM: 2 },
  { type: 'remove-source', source: 's3' },
  { type: 'add-device', def: 'amp', at: at(8, 10) },
  { type: 'add-device', def: 'spk', at: at(4, 5) },
  { type: 'add-cable', def: 'nl4', lengthM: 10, ends: [port('d15', 'out'), port('d16', 'in')] },
  { type: 'remove-cable', cable: 'c10' },
];

interface Played {
  document: ProjectDocument;
  outcomes: boolean[];
}

function play(script: Action[]): Played {
  const catalog = l2Catalog();
  const outcomes: boolean[] = [];
  let document = emptyDocument();
  for (const action of script) {
    const result = applyAction(catalog, document, action);
    outcomes.push(result.ok);
    if (result.ok) {
      document = result.document;
    }
  }
  return { document, outcomes };
}

describe('déterminisme', () => {
  it('la suite d’actions se déroule comme prévu : trois refus, les autres acceptées', () => {
    const { outcomes, document } = play(SCRIPT);
    const refused = outcomes.flatMap((ok, index) => (ok ? [] : [index]));
    expect(refused.map((index) => SCRIPT[index]?.type)).toEqual([
      'add-device',
      'set-param',
      'move-device',
    ]);
    expect(refused).toEqual([10, 12, 19]);
    // Identifiants créés : d1 à c7, puis d8, d9, c10, p11, p12, s13, d14, d15, d16, c17.
    expect(document.seq).toBe(17);
    expect(document.installation.devices.map((d) => d.id)).toEqual([
      'd1',
      'd2',
      'd5',
      'd8',
      'd9',
      'd14',
      'd15',
      'd16',
    ]);
    expect(document.installation.cables.map((c) => c.id)).toEqual(['c6', 'c17']);
    expect(document.probes).toEqual([{ id: 'p12', cable: 'c6' }]);
    expect(document.installation.acousticSources.map((s) => s.id)).toEqual(['s13']);
  });

  it('la même suite d’actions rend le même document, à l’octet près en JSON', () => {
    const first = JSON.stringify(play(SCRIPT).document);
    const second = JSON.stringify(play(clone(SCRIPT)).document);
    expect(second).toBe(first);
    expect(first.length).toBeGreaterThan(200);
  });

  it('chaque document intermédiaire est le même d’une exécution à l’autre', () => {
    for (let length = 1; length <= SCRIPT.length; length += 1) {
      const a = play(SCRIPT.slice(0, length));
      const b = play(SCRIPT.slice(0, length));
      expect(JSON.stringify(b.document), `après ${length} actions`).toBe(
        JSON.stringify(a.document),
      );
    }
  });

  it('une action refusée ne laisse aucune trace', () => {
    const withRefusals = play(SCRIPT);
    const withoutRefusals = play(
      SCRIPT.filter((_action, index) => withRefusals.outcomes[index] === true),
    );
    expect(JSON.stringify(withoutRefusals.document)).toBe(JSON.stringify(withRefusals.document));
  });

  it('le document passe par JSON sans rien perdre, et reste valide', () => {
    const catalog = l2Catalog();
    const { document } = play(SCRIPT);
    const copy = clone(document);
    expect(copy).toEqual(document);
    expect(validateDocument(catalog, copy).ok).toBe(true);
    // Rejoué sur la copie, la suite d'après rend le même document que sur l'original.
    const next: Action = { type: 'add-device', def: 'mic', at: at(1, 1) };
    expect(JSON.stringify(applyAction(catalog, copy, next))).toBe(
      JSON.stringify(applyAction(catalog, document, next)),
    );
  });

  it('le document ne porte aucune valeur calculée : ses clés sont celles du contrat', () => {
    const { document } = play(SCRIPT);
    expect(Object.keys(document).sort()).toEqual([
      'format',
      'installation',
      'layout',
      'plan',
      'probes',
      'seq',
      'version',
    ]);
    expect(Object.keys(document.installation).sort()).toEqual([
      'acousticSources',
      'cables',
      'devices',
      'placements',
    ]);
    expect(Object.keys(document.layout).sort()).toEqual(['devices', 'sources']);
    for (const cable of document.installation.cables) {
      expect(Object.keys(cable).sort()).toEqual(['def', 'ends', 'id', 'lengthM']);
    }
    for (const device of document.installation.devices) {
      expect(Object.keys(device).sort()).toEqual(['def', 'id', 'params']);
    }
  });

  it('état et sondes : même document, même résultat, à l’octet près', () => {
    const { document } = play(SCRIPT);
    const read = (): string => {
      const catalog = l2Catalog();
      const state = evaluate(catalog, clone(document).installation);
      return JSON.stringify([state, readProbes(document, state)]);
    };
    expect(read()).toBe(read());
  });

  it('par la session comme par applyAction : même document', () => {
    const catalog = l2Catalog();
    let session: Session | null = null;
    const requests: EngineRequest[] = [
      { id: 0, type: 'open-session', catalog, document: null, plan: 'hall' },
      ...SCRIPT.map((action, index): EngineRequest => ({
        id: index + 1,
        type: 'dispatch',
        action,
      })),
    ];
    let last: ProjectDocument | null = null;
    for (const request of requests) {
      const result = reduceSession(session, request);
      session = result.session;
      if (result.response.type === 'session') {
        last = result.response.document;
      }
    }
    expect(JSON.stringify(last)).toBe(JSON.stringify(play(SCRIPT).document));
  });
});
