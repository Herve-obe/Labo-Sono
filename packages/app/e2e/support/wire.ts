// Écoute des messages échangés entre la page et le Worker du moteur, et falsification des réponses
// (contrat du lot L1, partie 8, points 44 à 48).
//
// But : prouver que la colonne « Calculé » du banc d'essai vient du moteur. Un banc qui recopierait
// les valeurs attendues n'enverrait aucune requête, et une réponse faussée ne changerait rien à son
// affichage.
//
// Moyen : un script installé avant ceux de la page (page.addInitScript) enveloppe, sur
// Worker.prototype, l'envoi (postMessage) et la réception (addEventListener('message') et
// onmessage). L'application n'est pas modifiée ; la technique vaut pour la PWA comme pour la version
// locale ouverte en file://.
//
// Chaque requête du banc est rattachée à un cas du cahier d'après son contenu (suite de
// conversions, ou installation et modèles d'appareils), lu dans
// packages/content/data/reference-cases.json. Les cas 27 et 28, comme les cas 46 et 47, envoient la
// même installation : ils sont attribués dans l'ordre des numéros, et les parcours évitent de les
// fausser.
import { readFileSync } from 'node:fs';
import path from 'node:path';
import type { Page } from '@playwright/test';

// Racine du dépôt : ce fichier est dans packages/app/e2e/support.
const REPO_DIR = path.resolve(import.meta.dirname, '../../../..');
const REFERENCE_CASES_FILE = path.join(REPO_DIR, 'packages/content/data/reference-cases.json');

export type LevelName = 'peak' | 'mean';

export interface PortRef {
  device: string;
  port: string;
}

// Ce que le script fait d'une réponse du Worker avant de la remettre à l'application.
export type Tamper =
  // Ajoute « db » à tous les niveaux de la réponse (ports et signaux d'un état, valeur d'une
  // conversion).
  | { kind: 'shift'; db: number }
  // Remplace la valeur rendue par une suite de conversions.
  | { kind: 'set-value'; value: number }
  // Donne au niveau d'un port la valeur voulue ; les autres niveaux du port suivent du même écart.
  | { kind: 'set-level'; port: PortRef; level: LevelName; value: number }
  // Remplace la réponse par une réponse « error » du moteur.
  | { kind: 'error'; message: string }
  // Réponse perdue : elle n'est jamais remise.
  | { kind: 'drop' }
  // Retire un port de l'état calculé.
  | { kind: 'remove-port'; port: PortRef }
  // Change l'unité d'un port de l'état calculé.
  | { kind: 'set-unit'; port: PortRef; unit: string };

export interface TamperRule {
  // Numéro du cas du cahier (1 à 50) dont la réponse est touchée.
  caseId: number;
  tamper: Tamper;
  // La réponse n'est remise qu'après celle de cet autre cas (pour inverser l'ordre d'arrivée).
  deliverAfterCase?: number;
}

export interface WireMessage {
  id: number | null;
  type: string;
  // Cas du cahier auquel le message est rattaché ; null pour le « ping » et tout autre message.
  caseId: number | null;
}

export interface WireApplied {
  caseId: number;
  kind: Tamper['kind'];
  // Type de la réponse du Worker avant falsification.
  responseType: string;
  // La falsification a-t-elle trouvé ce qu'elle devait changer ?
  done: boolean;
}

export interface WireLog {
  // Messages envoyés au Worker, dans l'ordre.
  requests: WireMessage[];
  // Messages rendus par le Worker, tels qu'il les a émis, dans l'ordre.
  responses: WireMessage[];
  // Falsifications appliquées.
  applied: WireApplied[];
  // Cas dont la réponse a été remise à l'application, dans l'ordre de remise.
  delivered: number[];
}

type WireCase =
  | { id: number; kind: 'conversion'; steps: unknown }
  | {
      id: number;
      kind: 'installation';
      equipment: unknown;
      cables: unknown;
      sourceProfiles: unknown;
      installation: unknown;
    };

interface WireConfig {
  cases: WireCase[];
  rules: TamperRule[];
}

interface ContentProbe {
  kind: string;
  port: PortRef;
  value: LevelName;
  origin?: string;
}

type ContentCase = WireCase & { probes?: ContentProbe[] };

const CONTENT_CASES: ContentCase[] = (
  JSON.parse(readFileSync(REFERENCE_CASES_FILE, 'utf8')) as { cases: ContentCase[] }
).cases;

// Ce qui permet de reconnaître la requête de chaque cas.
const WIRE_CASES: WireCase[] = CONTENT_CASES.map(
  (entry): WireCase =>
    entry.kind === 'conversion'
      ? { id: entry.id, kind: 'conversion', steps: entry.steps }
      : {
          id: entry.id,
          kind: 'installation',
          equipment: entry.equipment,
          cables: entry.cables,
          sourceProfiles: entry.sourceProfiles,
          installation: entry.installation,
        },
);

// Numéros des cas calculés par une requête « evaluate » (installations) et par un message
// « bench-conversion » (suites de conversions), dans l'ordre.
export const INSTALLATION_CASE_IDS = WIRE_CASES.filter((entry) => entry.kind === 'installation')
  .map((entry) => entry.id)
  .sort((a, b) => a - b);
export const CONVERSION_CASE_IDS = WIRE_CASES.filter((entry) => entry.kind === 'conversion')
  .map((entry) => entry.id)
  .sort((a, b) => a - b);

// Port et niveau lus par la sonde d'un cas d'installation à un seul résultat, lu sans origine.
// Sert à fausser le niveau que le banc va lire.
export function levelProbe(caseId: number): { port: PortRef; level: LevelName } {
  const probes = CONTENT_CASES.find((entry) => entry.id === caseId)?.probes ?? [];
  const probe = probes[0];
  if (
    probes.length !== 1 ||
    probe === undefined ||
    probe.kind !== 'level' ||
    probe.origin !== undefined
  ) {
    throw new Error(`le cas ${caseId} n'est pas lu par une seule sonde de niveau sans origine`);
  }
  return { port: probe.port, level: probe.value };
}

declare global {
  interface Window {
    __laboSonoWire?: WireLog;
  }
}

// Script exécuté dans la page, avant ceux de l'application. Il est recopié tel quel dans la page :
// il ne peut rien utiliser de ce module en dehors de son argument.
function wireScript(config: WireConfig): void {
  type Json = Record<string, unknown>;
  type Listener = (event: Event) => void;

  const log: WireLog = { requests: [], responses: [], applied: [], delivered: [] };
  window.__laboSonoWire = log;

  const isRecord = (value: unknown): value is Json =>
    typeof value === 'object' && value !== null && !Array.isArray(value);

  // « actual » porte-t-il tout ce que porte « reference » ? Les clés en plus sont admises (le
  // schéma du contenu peut en ajouter), l'ordre des clés est indifférent.
  const contains = (actual: unknown, reference: unknown): boolean => {
    if (Array.isArray(reference)) {
      if (!Array.isArray(actual) || actual.length !== reference.length) {
        return false;
      }
      const list: unknown[] = actual;
      return reference.every((item: unknown, index) => contains(list[index], item));
    }
    if (isRecord(reference)) {
      return (
        isRecord(actual) &&
        Object.keys(reference).every((key) => contains(actual[key], reference[key]))
      );
    }
    return actual === reference;
  };

  // Rattachement d'une requête à un cas du cahier. Un cas n'est attribué qu'une fois par passage
  // du banc ; quand les 50 l'ont été, un nouveau passage peut commencer (banc rouvert).
  const claimed = new Set<number>();
  const caseOfRequest = new Map<number, number>();
  const matches = (message: Json, candidate: WireCase): boolean => {
    if (candidate.kind === 'conversion') {
      return message.type === 'bench-conversion' && contains(message.steps, candidate.steps);
    }
    const { catalog } = message;
    return (
      message.type === 'evaluate' &&
      isRecord(catalog) &&
      contains(message.installation, candidate.installation) &&
      contains(catalog.equipment, candidate.equipment) &&
      contains(catalog.cables, candidate.cables) &&
      contains(catalog.sourceProfiles, candidate.sourceProfiles)
    );
  };
  const matchCase = (message: Json): number | null => {
    const found = config.cases.find(
      (candidate) => !claimed.has(candidate.id) && matches(message, candidate),
    );
    if (found === undefined) {
      return null;
    }
    claimed.add(found.id);
    if (claimed.size === config.cases.length) {
      claimed.clear();
    }
    return found.id;
  };

  const describe = (data: unknown): WireMessage => {
    const id = isRecord(data) && typeof data.id === 'number' ? data.id : null;
    const type = isRecord(data) && typeof data.type === 'string' ? data.type : '';
    return { id, type, caseId: id === null ? null : (caseOfRequest.get(id) ?? null) };
  };

  // Falsification d'une réponse : rend ce qui sera remis à l'application à sa place.
  const addTo = (target: Json, key: string, db: number): void => {
    const value = target[key];
    if (typeof value === 'number') {
      target[key] = value + db;
    }
  };
  const shiftPort = (port: Json, db: number): void => {
    addTo(port, 'peak', db);
    addTo(port, 'mean', db);
    const signals: unknown[] = Array.isArray(port.signals) ? port.signals : [];
    for (const signal of signals) {
      if (isRecord(signal)) {
        addTo(signal, 'peak', db);
        addTo(signal, 'mean', db);
      }
    }
  };
  const portsOf = (response: Json): Json[] => {
    const { state } = response;
    const ports: unknown[] = isRecord(state) && Array.isArray(state.ports) ? state.ports : [];
    return ports.filter(isRecord);
  };
  const isPort = (port: Json, ref: PortRef): boolean =>
    port.device === ref.device && port.port === ref.port;

  const tamper = (rule: TamperRule, data: unknown): unknown[] => {
    const action = rule.tamper;
    const responseType = describe(data).type;
    const note = (done: boolean): void => {
      log.applied.push({ caseId: rule.caseId, kind: action.kind, responseType, done });
    };
    if (!isRecord(data)) {
      note(false);
      return [data];
    }
    if (action.kind === 'drop') {
      note(true);
      return [];
    }
    if (action.kind === 'error') {
      note(true);
      return [{ id: data.id, type: 'error', message: action.message }];
    }
    const copy = structuredClone(data);
    if (action.kind === 'shift') {
      if (copy.type === 'bench-conversion-result') {
        addTo(copy, 'value', action.db);
      }
      for (const port of portsOf(copy)) {
        shiftPort(port, action.db);
      }
      note(copy.type === 'bench-conversion-result' || copy.type === 'state');
      return [copy];
    }
    if (action.kind === 'set-value') {
      const done = copy.type === 'bench-conversion-result';
      if (done) {
        copy.value = action.value;
      }
      note(done);
      return [copy];
    }
    if (action.kind === 'remove-port') {
      const { state } = copy;
      const before = portsOf(copy);
      const after = before.filter((port) => !isPort(port, action.port));
      if (isRecord(state)) {
        state.ports = after;
      }
      note(after.length === before.length - 1);
      return [copy];
    }
    const port = portsOf(copy).find((candidate) => isPort(candidate, action.port));
    if (port === undefined) {
      note(false);
      return [copy];
    }
    if (action.kind === 'set-unit') {
      port.unit = action.unit;
      note(true);
      return [copy];
    }
    const current = port[action.level];
    if (typeof current !== 'number') {
      note(false);
      return [copy];
    }
    shiftPort(port, action.value - current);
    // Valeur exacte, sans l'erreur d'arrondi de l'addition.
    port[action.level] = action.value;
    note(true);
    return [copy];
  };

  // Ce qui est remis à l'application pour un message du Worker : rien (réponse perdue ou retenue),
  // la réponse elle-même, sa version faussée, et les réponses retenues qu'elle libère.
  const deliveredCases = new Set<number>();
  const held: { after: number; caseId: number; items: unknown[] }[] = [];
  const plan = (data: unknown): unknown[] => {
    const { caseId } = describe(data);
    if (caseId === null) {
      return [data];
    }
    const rule = config.rules.find((candidate) => candidate.caseId === caseId);
    const items = rule === undefined ? [data] : tamper(rule, data);
    const after = rule?.deliverAfterCase;
    if (after !== undefined && !deliveredCases.has(after)) {
      held.push({ after, caseId, items });
      return [];
    }
    const out = [...items];
    deliveredCases.add(caseId);
    log.delivered.push(caseId);
    let index = held.findIndex((entry) => deliveredCases.has(entry.after));
    while (index !== -1) {
      const [entry] = held.splice(index, 1);
      if (entry !== undefined) {
        out.push(...entry.items);
        deliveredCases.add(entry.caseId);
        log.delivered.push(entry.caseId);
      }
      index = held.findIndex((candidate) => deliveredCases.has(candidate.after));
    }
    return out;
  };
  // Un message n'est traité qu'une fois, quel que soit le nombre d'écouteurs de l'application.
  const planned = new WeakMap<Event, unknown[]>();
  const deliveries = (event: Event): unknown[] => {
    let list = planned.get(event);
    if (list === undefined) {
      const data: unknown = (event as MessageEvent<unknown>).data;
      list = plan(data);
      planned.set(event, list);
    }
    return list;
  };

  const nativePost = Worker.prototype.postMessage;
  const nativeAdd = Worker.prototype.addEventListener;
  const nativeRemove = Worker.prototype.removeEventListener;

  // Réception : l'écouteur de l'application est remplacé par une enveloppe, qui lui remet les
  // messages prévus par « plan ».
  const wrappers = new WeakMap<object, Listener>();
  const wrap = (listener: object): Listener => {
    const known = wrappers.get(listener);
    if (known !== undefined) {
      return known;
    }
    const wrapper = function (this: unknown, event: Event): void {
      for (const data of deliveries(event)) {
        const copy = new MessageEvent('message', { data });
        if (typeof listener === 'function') {
          Reflect.apply(listener, this, [copy]);
        } else {
          (listener as EventListenerObject).handleEvent(copy);
        }
      }
    };
    wrappers.set(listener, wrapper);
    return wrapper;
  };
  const isListener = (value: unknown): value is object =>
    typeof value === 'function' || (typeof value === 'object' && value !== null);

  Worker.prototype.addEventListener = function (this: Worker, ...args: unknown[]): void {
    const listener = args[1];
    if (args[0] === 'message' && isListener(listener)) {
      args[1] = wrap(listener);
    }
    Reflect.apply(nativeAdd, this, args);
  };
  Worker.prototype.removeEventListener = function (this: Worker, ...args: unknown[]): void {
    const listener = args[1];
    if (args[0] === 'message' && isListener(listener)) {
      args[1] = wrappers.get(listener) ?? listener;
    }
    Reflect.apply(nativeRemove, this, args);
  };

  // « worker.onmessage = ... » passe par la même enveloppe.
  const handlers = new WeakMap<Worker, { current: unknown }>();
  Object.defineProperty(Worker.prototype, 'onmessage', {
    configurable: true,
    enumerable: true,
    get(this: Worker): unknown {
      return handlers.get(this)?.current ?? null;
    },
    set(this: Worker, handler: unknown): void {
      let slot = handlers.get(this);
      if (slot === undefined) {
        const created: { current: unknown } = { current: null };
        slot = created;
        handlers.set(this, created);
        this.addEventListener('message', (event) => {
          if (typeof created.current === 'function') {
            Reflect.apply(created.current, this, [event]);
          }
        });
      }
      slot.current = typeof handler === 'function' ? handler : null;
    },
  });

  // Envoi : la requête est notée et rattachée à son cas. Au premier envoi vers un Worker, un
  // écouteur propre à ce script note ses réponses, telles qu'il les émet.
  const recorded = new WeakSet<Worker>();
  const record = (event: Event): void => {
    const data: unknown = (event as MessageEvent<unknown>).data;
    log.responses.push(describe(data));
  };
  Worker.prototype.postMessage = function (this: Worker, ...args: unknown[]): void {
    if (!recorded.has(this)) {
      recorded.add(this);
      Reflect.apply(nativeAdd, this, ['message', record]);
    }
    const message = args[0];
    const entry = describe(message);
    if (isRecord(message) && entry.id !== null) {
      entry.caseId = matchCase(message);
      if (entry.caseId !== null) {
        caseOfRequest.set(entry.id, entry.caseId);
      }
    }
    log.requests.push(entry);
    Reflect.apply(nativePost, this, args);
  };
}

// Installe l'écoute (et les falsifications demandées) ; à appeler avant d'ouvrir la page.
export async function installWire(page: Page, rules: TamperRule[] = []): Promise<void> {
  await page.addInitScript(wireScript, { cases: WIRE_CASES, rules });
}

// Journal des messages échangés depuis le chargement de la page.
export async function readWire(page: Page): Promise<WireLog> {
  return page.evaluate(() => {
    const log = window.__laboSonoWire;
    if (log === undefined) {
      throw new Error("l'écoute du Worker n'est pas installée dans cette page");
    }
    return log;
  });
}

// Nombre de messages d'un type donné.
export function countOfType(messages: WireMessage[], type: string): number {
  return messages.filter((message) => message.type === type).length;
}

// Numéros des cas rattachés aux messages d'un type donné, triés.
export function caseIdsOfType(messages: WireMessage[], type: string): (number | null)[] {
  return messages
    .filter((message) => message.type === type)
    .map((message) => message.caseId)
    .sort((a, b) => (a ?? 0) - (b ?? 0));
}
