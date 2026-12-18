// Session du Web Worker (contrat du lot L2, partie 2.9 ; partie 8, points 10 et 22).
//
// Le moteur reste sans mémoire : la session est une valeur, rendue par reduceSession et redonnée à
// l'appel suivant. Elle porte le catalogue, donné une fois à l'ouverture, et l'historique des
// documents.
import { applyAction } from './actions';
import { listCables } from './cables';
import { createDocument, findPlan, isRecord, validateDocument } from './document';
import type {
  Action,
  Catalog,
  History,
  PortRef,
  ProjectDocument,
  Rejection,
  Session,
} from './domain';
import { EngineError } from './errors';
import { evaluate } from './evaluate';
import { commit, createHistory, redo, undo } from './history';
import { readProbes } from './probes';
import { handleRequest } from './protocol';
import type { EngineRequest, EngineResponse } from './protocol';

interface Reduction {
  session: Session | null;
  response: EngineResponse;
}

const ERROR_MESSAGES = {
  noSession: 'Aucune session ouverte : la requête « open-session » est attendue en premier.',
  badCatalog:
    'Requête invalide : le champ « catalog » doit être un catalogue (équipements, câbles, profils de source, réglages et plans).',
  unknownPlan: 'Ouverture impossible : ce plan est absent du catalogue.',
  malformed:
    'Calcul impossible : les données reçues sont mal formées (catalogue, document ou action incomplets).',
} as const;

function errorResponse(id: number, message: string): EngineResponse {
  return { id, type: 'error', message };
}

// Message d'une erreur attrapée. Une erreur levée par le moteur porte un message français ; toute
// autre vient de données mal formées, et son message d'origine n'est pas repris.
function messageOf(error: unknown): string {
  return error instanceof EngineError ? error.message : ERROR_MESSAGES.malformed;
}

function isCatalog(value: unknown): value is Catalog {
  return (
    isRecord(value) &&
    Array.isArray(value.equipment) &&
    Array.isArray(value.cables) &&
    Array.isArray(value.sourceProfiles) &&
    isRecord(value.settings) &&
    Array.isArray(value.plans)
  );
}

// Réponse « session » : le document présent, son état calculé, ses sondes.
function sessionResponse(
  id: number,
  catalog: Catalog,
  history: History,
  rejection: Rejection | null,
): EngineResponse {
  const document = history.present;
  const state = evaluate(catalog, document.installation);
  return {
    id,
    type: 'session',
    document,
    state,
    probes: readProbes(document, state),
    canUndo: history.past.length > 0,
    canRedo: history.future.length > 0,
    rejection,
  };
}

// Ouvre une session. Une ouverture impossible rend une réponse « error » et la session d'avant.
function openSession(
  previous: Session | null,
  id: number,
  catalog: unknown,
  document: unknown,
  plan: unknown,
): Reduction {
  if (!isCatalog(catalog)) {
    return { session: previous, response: errorResponse(id, ERROR_MESSAGES.badCatalog) };
  }
  let present: ProjectDocument | null = null;
  let rejection: Rejection | null = null;
  if (document !== null && document !== undefined) {
    // Le document vient d'une sauvegarde ou d'un fichier : validateDocument le lit sans confiance.
    const checked = validateDocument(catalog, document as ProjectDocument);
    if (checked.ok) {
      present = checked.document;
    } else {
      rejection = { code: checked.code, message: checked.message };
    }
  }
  if (present === null) {
    // Le plan n'est lu que s'il faut créer un document neuf (partie 8, point 22).
    if (typeof plan !== 'string' || findPlan(catalog, plan) === undefined) {
      return { session: previous, response: errorResponse(id, ERROR_MESSAGES.unknownPlan) };
    }
    present = createDocument(catalog, plan);
  }
  const history = createHistory(present);
  return {
    session: { catalog, history },
    response: sessionResponse(id, catalog, history, rejection),
  };
}

// Traite une requête dans une session et rend la session suivante et la réponse.
//
// La fonction ne lève jamais d'exception et ne modifie ni la session ni la requête reçues. Les
// requêtes du lot L1 (« ping », « evaluate », « check-connection ») et toute requête illisible sont
// traitées comme par handleRequest ; elles laissent la session telle quelle. Une requête refusée
// par une réponse « error » laisse aussi la session telle quelle.
export function reduceSession(session: Session | null, request: EngineRequest): Reduction {
  const keep = (response: EngineResponse): Reduction => ({ session, response });
  let id: unknown;
  let type: unknown;
  try {
    if (isRecord(request)) {
      ({ id, type } = request as { id?: unknown; type?: unknown });
    }
  } catch {
    return keep(handleRequest(request));
  }
  if (
    typeof id !== 'number' ||
    !Number.isFinite(id) ||
    (type !== 'open-session' &&
      type !== 'dispatch' &&
      type !== 'undo' &&
      type !== 'redo' &&
      type !== 'list-cables')
  ) {
    return keep(handleRequest(request));
  }
  // Le zéro négatif devient 0 : JSON ne conserve pas son signe.
  const requestId = id === 0 ? 0 : id;

  try {
    const fields = request as {
      catalog?: unknown;
      document?: unknown;
      plan?: unknown;
      action?: unknown;
      mergeKey?: unknown;
      a?: unknown;
      b?: unknown;
    };
    if (type === 'open-session') {
      return openSession(session, requestId, fields.catalog, fields.document, fields.plan);
    }
    if (session === null) {
      return keep(errorResponse(requestId, ERROR_MESSAGES.noSession));
    }
    const { catalog, history } = session;
    if (type === 'list-cables') {
      return keep({
        id: requestId,
        type: 'cables',
        choice: listCables(catalog, history.present, fields.a as PortRef, fields.b as PortRef),
      });
    }
    if (type === 'undo' || type === 'redo') {
      const moved = type === 'undo' ? undo(history) : redo(history);
      return {
        session: moved === history ? session : { catalog, history: moved },
        response: sessionResponse(requestId, catalog, moved, null),
      };
    }
    // « dispatch » : une action refusée laisse le document et l'historique tels quels.
    const result = applyAction(catalog, history.present, fields.action as Action);
    if (!result.ok) {
      return keep(
        sessionResponse(requestId, catalog, history, {
          code: result.code,
          message: result.message,
        }),
      );
    }
    const mergeKey = typeof fields.mergeKey === 'string' ? fields.mergeKey : undefined;
    const committed = commit(history, result.document, mergeKey);
    return {
      session: committed === history ? session : { catalog, history: committed },
      response: sessionResponse(requestId, catalog, committed, null),
    };
  } catch (error) {
    return keep(errorResponse(requestId, messageOf(error)));
  }
}
