// Protocole de messages entre l'interface et le moteur.
//
// Le moteur ignore qu'il tourne dans un Web Worker : il reçoit une requête et renvoie une réponse.
// Requêtes et réponses sont de simples objets de données, sérialisables par postMessage et par
// JSON. Le lot L0 ne connaît qu'une requête, « ping », qui sert à vérifier que le moteur répond.
import { ENGINE_VERSION } from './version';

// Requête envoyée au moteur. « id » sert à apparier la réponse à sa requête.
export type EngineRequest = { id: number; type: 'ping' };

// Réponse du moteur. Le message d'une erreur est en français.
export type EngineResponse =
  | { id: number; type: 'pong'; engineVersion: string }
  | { id: number; type: 'error'; message: string };

// Identifiant renvoyé quand la requête n'en fournit pas d'utilisable.
const NO_REQUEST_ID = -1;

const ERROR_MESSAGES = {
  notAnObject: 'Requête invalide : un objet est attendu.',
  unreadable: 'Requête invalide : la lecture de ses champs a échoué.',
  badId: 'Requête invalide : le champ « id » doit être un nombre fini.',
  badType: 'Requête invalide : le champ « type » doit être un texte.',
  unknownType: 'Requête invalide : ce type de requête est inconnu du moteur.',
} as const;

function errorResponse(id: number, message: string): EngineResponse {
  return { id, type: 'error', message };
}

// Traite une requête et renvoie sa réponse.
//
// La requête vient de l'extérieur du moteur : elle est contrôlée champ par champ. La fonction ne
// lève jamais d'exception ; toute requête invalide donne une réponse de type « error », qui reprend
// l'identifiant de la requête s'il est utilisable, sinon -1. Les champs en trop sont ignorés.
export function handleRequest(request: unknown): EngineResponse {
  let id: unknown;
  let type: unknown;
  try {
    if (typeof request !== 'object' || request === null || Array.isArray(request)) {
      return errorResponse(NO_REQUEST_ID, ERROR_MESSAGES.notAnObject);
    }
    // La lecture d'un champ peut échouer (accesseur ou Proxy qui lève une exception).
    ({ id, type } = request as { id?: unknown; type?: unknown });
  } catch {
    return errorResponse(NO_REQUEST_ID, ERROR_MESSAGES.unreadable);
  }

  // NaN et les infinis sont des nombres que JSON ne sait pas écrire : ils sont refusés, pour que
  // la réponse reste sérialisable.
  if (typeof id !== 'number' || !Number.isFinite(id)) {
    return errorResponse(NO_REQUEST_ID, ERROR_MESSAGES.badId);
  }
  // Le zéro négatif devient 0 : JSON ne conserve pas son signe.
  const requestId = id === 0 ? 0 : id;

  if (typeof type !== 'string') {
    return errorResponse(requestId, ERROR_MESSAGES.badType);
  }
  if (type === 'ping') {
    return { id: requestId, type: 'pong', engineVersion: ENGINE_VERSION };
  }
  return errorResponse(requestId, ERROR_MESSAGES.unknownType);
}
