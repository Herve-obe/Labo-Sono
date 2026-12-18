// Historique des documents : annuler et rétablir (contrat du lot L2, partie 2.6 ; partie 8, points
// 9 et 23).
//
// Un historique est une valeur : chaque fonction en rend un nouveau, ou celui qu'elle a reçu quand
// rien ne change. Les documents ne sont jamais modifiés, ils passent d'une liste à l'autre.
import { HISTORY_LIMIT } from './domain';
import type { History, ProjectDocument } from './domain';

export function createHistory(document: ProjectDocument): History {
  return { past: [], present: document, future: [], mergeKey: null };
}

// Deux documents sont égaux quand leur écriture JSON est la même (partie 8, point 9).
function sameDocument(a: ProjectDocument, b: ProjectDocument): boolean {
  return JSON.stringify(a) === JSON.stringify(b);
}

// Enregistre un document. Un document égal au présent ne change rien : l'historique reçu est rendu
// tel quel, avenir et clé compris. Deux enregistrements de suite de même clé n'en font qu'un : le
// présent est remplacé, le passé ne grandit pas.
export function commit(history: History, document: ProjectDocument, mergeKey?: string): History {
  if (sameDocument(history.present, document)) {
    return history;
  }
  if (mergeKey !== undefined && history.mergeKey === mergeKey) {
    return { past: [...history.past], present: document, future: [], mergeKey };
  }
  return {
    // Le passé garde au plus HISTORY_LIMIT documents : les plus anciens sont oubliés.
    past: [...history.past, history.present].slice(-HISTORY_LIMIT),
    present: document,
    future: [],
    mergeKey: mergeKey ?? null,
  };
}

// Recule d'un document. Sans passé : l'historique reçu, tel quel.
export function undo(history: History): History {
  const previous = history.past[history.past.length - 1];
  if (previous === undefined) {
    return history;
  }
  return {
    past: history.past.slice(0, -1),
    present: previous,
    // future[0] est le prochain document rétabli.
    future: [history.present, ...history.future],
    mergeKey: null,
  };
}

// Rétablit le document annulé en dernier. Sans avenir : l'historique reçu, tel quel.
export function redo(history: History): History {
  const next = history.future[0];
  if (next === undefined) {
    return history;
  }
  return {
    past: [...history.past, history.present].slice(-HISTORY_LIMIT),
    present: next,
    future: history.future.slice(1),
    mergeKey: null,
  };
}
