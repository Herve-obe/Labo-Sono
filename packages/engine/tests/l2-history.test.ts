// Tests d'acceptation du lot L2 : historique (contrat du lot L2, partie 2.6, et partie 8, point 9).
//
// L'historique ne lit pas le contenu des documents : les documents de test sont des documents vides
// qui ne diffèrent que par leur compteur, écrits à la main (doc(3) porte seq = 3).
import { describe, expect, it } from 'vitest';
import { HISTORY_LIMIT, commit, createHistory, redo, undo } from '@labo-sono/engine';
import type { History, ProjectDocument } from '@labo-sono/engine';
import { deepFreeze } from './support/l1-fixtures';
import { emptyDocument } from './support/l2-fixtures';

function doc(n: number): ProjectDocument {
  return { ...emptyDocument(), seq: n };
}

// Résumé d'un historique : compteurs des documents passés, du présent et des documents à venir.
function shape(history: History): { past: number[]; present: number; future: number[] } {
  return {
    past: history.past.map((document) => document.seq),
    present: history.present.seq,
    future: history.future.map((document) => document.seq),
  };
}

// Enchaîne des enregistrements sans clé de fusion : doc(1), doc(2), ..., doc(count).
function filled(count: number): History {
  let history = createHistory(doc(0));
  for (let n = 1; n <= count; n += 1) {
    history = commit(history, doc(n));
  }
  return history;
}

describe('createHistory', () => {
  it('part du document donné, sans passé, sans avenir, sans clé', () => {
    const history = createHistory(doc(0));
    expect(history).toEqual({ past: [], present: doc(0), future: [], mergeKey: null });
  });
});

describe('commit', () => {
  it('pousse le présent dans le passé, du plus ancien au plus récent', () => {
    expect(shape(filled(3))).toEqual({ past: [0, 1, 2], present: 3, future: [] });
  });

  it('garde la clé du dernier enregistrement ; sans clé : null', () => {
    const keyed = commit(createHistory(doc(0)), doc(1), 'gain:d2');
    expect(keyed.mergeKey).toBe('gain:d2');
    expect(commit(keyed, doc(2)).mergeKey).toBeNull();
    expect(commit(keyed, doc(2), 'volume').mergeKey).toBe('volume');
  });

  // Partie 8, point 9 : deux documents sont égaux quand leur écriture JSON est la même ; « commit »
  // d'un document égal au présent rend l'historique reçu, sans changement.
  it('un document égal au présent n’ajoute rien : l’historique rendu est l’historique reçu', () => {
    const history = filled(2);
    // Un autre objet, de même écriture JSON que le présent.
    const same = commit(history, { ...emptyDocument(), seq: 2 });
    expect(shape(same)).toEqual({ past: [0, 1], present: 2, future: [] });
    expect(same).toEqual(history);
  });

  // Partie 8, point 9 : « rend l'historique reçu ». C'est le même objet, pas une copie : la session
  // s'en sert pour savoir que rien n'a changé.
  it('un document égal au présent rend l’historique reçu lui-même, pas une copie', () => {
    const history = filled(2);
    expect(commit(history, doc(2))).toBe(history);
    expect(commit(history, doc(2), 'gain:d2')).toBe(history);
    // Avec une clé en cours, avec un avenir, et sur un historique gelé.
    const keyed = commit(createHistory(doc(0)), doc(1), 'gain:d2');
    expect(commit(keyed, doc(1), 'gain:d2')).toBe(keyed);
    expect(commit(keyed, doc(1))).toBe(keyed);
    const back = undo(filled(3));
    expect(commit(back, doc(2))).toBe(back);
    const frozen = deepFreeze(filled(2));
    expect(commit(frozen, doc(2))).toBe(frozen);
  });

  it('un document égal au présent ne change pas la clé du dernier enregistrement', () => {
    const keyed = commit(createHistory(doc(0)), doc(1), 'gain:d2');
    expect(commit(keyed, doc(1))).toEqual(keyed);
    expect(commit(keyed, doc(1)).mergeKey).toBe('gain:d2');
    expect(commit(keyed, doc(1), 'volume')).toEqual(keyed);
    expect(commit(keyed, doc(1), 'volume').mergeKey).toBe('gain:d2');
    const plain = filled(2);
    expect(commit(plain, doc(2), 'gain:d2').mergeKey).toBeNull();
  });

  it('un document égal au présent ne vide pas l’avenir', () => {
    const back = undo(filled(3));
    expect(shape(back)).toEqual({ past: [0, 1], present: 2, future: [3] });
    expect(commit(back, doc(2))).toEqual(back);
    expect(shape(redo(commit(back, doc(2))))).toEqual({ past: [0, 1, 2], present: 3, future: [] });
  });

  // Partie 8, point 9 : « future[0] » est le prochain document rétabli.
  it('vide l’avenir', () => {
    const back = undo(undo(filled(3)));
    expect(shape(back)).toEqual({ past: [0], present: 1, future: [2, 3] });
    expect(shape(commit(back, doc(9)))).toEqual({ past: [0, 1], present: 9, future: [] });
  });

  it('ne modifie pas l’historique reçu, même gelé en profondeur', () => {
    const history = deepFreeze(filled(2));
    const before = JSON.stringify(history);
    expect(() => {
      commit(history, doc(5));
      commit(history, doc(6), 'clé');
      undo(history);
      redo(undo(history));
    }).not.toThrow();
    expect(JSON.stringify(history)).toBe(before);
  });
});

describe('fusion par clé', () => {
  it('deux enregistrements de suite de même clé n’en font qu’un : le présent est remplacé', () => {
    let history = createHistory(doc(0));
    history = commit(history, doc(1), 'gain:d2');
    expect(shape(history)).toEqual({ past: [0], present: 1, future: [] });
    history = commit(history, doc(2), 'gain:d2');
    history = commit(history, doc(3), 'gain:d2');
    expect(shape(history)).toEqual({ past: [0], present: 3, future: [] });
    expect(history.mergeKey).toBe('gain:d2');
    // Un seul « annuler » ramène au document d'avant le geste.
    expect(shape(undo(history))).toEqual({ past: [], present: 0, future: [3] });
  });

  it('une clé différente ne fusionne pas', () => {
    let history = createHistory(doc(0));
    history = commit(history, doc(1), 'gain:d2');
    history = commit(history, doc(2), 'gain:d8');
    expect(shape(history)).toEqual({ past: [0, 1], present: 2, future: [] });
  });

  it('sans clé, rien ne fusionne ; un enregistrement sans clé coupe une suite', () => {
    let history = createHistory(doc(0));
    history = commit(history, doc(1), 'gain:d2');
    history = commit(history, doc(2));
    history = commit(history, doc(3), 'gain:d2');
    history = commit(history, doc(4), 'gain:d2');
    expect(shape(history)).toEqual({ past: [0, 1, 2], present: 4, future: [] });
  });

  it('la même clé, reprise après une autre, ouvre une nouvelle entrée', () => {
    let history = createHistory(doc(0));
    history = commit(history, doc(1), 'a');
    history = commit(history, doc(2), 'b');
    history = commit(history, doc(3), 'a');
    expect(shape(history)).toEqual({ past: [0, 1, 2], present: 3, future: [] });
  });

  it('le premier enregistrement d’une clé ne remplace pas le document de départ', () => {
    const history = commit(createHistory(doc(0)), doc(1), 'gain:d2');
    expect(history.past).toEqual([doc(0)]);
  });
});

describe('undo et redo', () => {
  it('undo recule d’un document ; redo le rend', () => {
    const history = filled(3);
    const back = undo(history);
    expect(shape(back)).toEqual({ past: [0, 1], present: 2, future: [3] });
    expect(shape(redo(back))).toEqual({ past: [0, 1, 2], present: 3, future: [] });
  });

  it('plusieurs undo puis autant de redo ramènent au même historique', () => {
    const history = filled(4);
    const back = undo(undo(undo(history)));
    // « future[0] » est le prochain document rétabli (partie 8, point 9).
    expect(shape(back)).toEqual({ past: [0], present: 1, future: [2, 3, 4] });
    expect(back.future[0]).toEqual(doc(2));
    expect(shape(redo(back))).toEqual({ past: [0, 1], present: 2, future: [3, 4] });
    expect(shape(redo(redo(back)))).toEqual({ past: [0, 1, 2], present: 3, future: [4] });
    expect(shape(redo(redo(redo(back))))).toEqual(shape(history));
  });

  // Partie 8, point 9 : « undo » et « redo » remettent la clé à null.
  it('undo et redo remettent la clé de fusion à null', () => {
    let history = createHistory(doc(0));
    history = commit(history, doc(1), 'gain:d2');
    history = commit(history, doc(2), 'gain:d2');
    expect(history.mergeKey).toBe('gain:d2');
    const back = undo(history);
    expect(back.mergeKey).toBeNull();
    const again = redo(back);
    expect(shape(again)).toEqual({ past: [0], present: 2, future: [] });
    expect(again.mergeKey).toBeNull();
  });

  // Le test précédent passe par « undo », qui a déjà remis la clé à null : il ne dit rien de
  // « redo ». Ici l'historique est écrit à la main, avec un document à rétablir ET une clé en
  // cours : c'est « redo » seul qui doit la remettre à null (partie 8, point 9).
  it('redo remet la clé de fusion à null sur un historique qui en porte une', () => {
    const history: History = {
      past: [doc(0)],
      present: doc(1),
      future: [doc(2)],
      mergeKey: 'gain:d2',
    };
    const again = redo(history);
    expect(shape(again)).toEqual({ past: [0, 1], present: 2, future: [] });
    expect(again.mergeKey).toBeNull();
    // Conséquence : un enregistrement de même clé ouvre une nouvelle entrée au lieu de remplacer le
    // document rétabli.
    expect(shape(commit(again, doc(3), 'gain:d2'))).toEqual({
      past: [0, 1, 2],
      present: 3,
      future: [],
    });
    // L'historique reçu garde sa clé : il n'est pas modifié.
    expect(history.mergeKey).toBe('gain:d2');
  });

  // Même montage pour « undo », sans passer par « commit ».
  it('undo remet la clé de fusion à null sur un historique écrit à la main', () => {
    const history: History = {
      past: [doc(0)],
      present: doc(1),
      future: [doc(2)],
      mergeKey: 'gain:d2',
    };
    const back = undo(history);
    expect(shape(back)).toEqual({ past: [], present: 0, future: [1, 2] });
    expect(back.mergeKey).toBeNull();
  });

  it('après annuler puis rétablir, la même clé ne fusionne plus avec le geste d’avant', () => {
    let history = createHistory(doc(0));
    history = commit(history, doc(1), 'gain:d2');
    history = redo(undo(history));
    history = commit(history, doc(2), 'gain:d2');
    // Sans la remise à null, doc(2) remplacerait doc(1) et le passé resterait [0].
    expect(shape(history)).toEqual({ past: [0, 1], present: 2, future: [] });
    expect(history.mergeKey).toBe('gain:d2');
  });

  it('après annuler, un enregistrement de même clé ouvre une nouvelle entrée', () => {
    let history = createHistory(doc(0));
    history = commit(history, doc(1), 'gain:d2');
    history = commit(history, doc(2), 'gain:d2');
    history = undo(history);
    history = commit(history, doc(3), 'gain:d2');
    expect(shape(history)).toEqual({ past: [0], present: 3, future: [] });
    history = commit(history, doc(4), 'gain:d2');
    expect(shape(history)).toEqual({ past: [0], present: 4, future: [] });
  });

  it('undo est sans effet si le passé est vide', () => {
    const history = createHistory(doc(0));
    expect(undo(history)).toEqual(history);
    const drained = undo(undo(undo(filled(2))));
    expect(shape(drained).past).toEqual([]);
    expect(shape(drained).present).toBe(0);
  });

  it('redo est sans effet si l’avenir est vide', () => {
    const history = filled(2);
    expect(redo(history)).toEqual(history);
  });

  // Partie 8, point 23 : « undo et redo sans effet (passé ou futur vide) : l'historique est rendu
  // tel quel, mergeKey comprise ». La remise à null (point 9) ne vaut que pour un undo ou un redo
  // qui change le présent.
  it('undo sans effet garde la clé de fusion', () => {
    // Historique écrit à la main : rien à annuler, une clé en cours.
    const history: History = { past: [], present: doc(0), future: [], mergeKey: 'gain:d2' };
    expect(undo(history)).toEqual(history);
    expect(undo(history).mergeKey).toBe('gain:d2');
    // Avec un avenir : rien à annuler non plus, l'avenir reste.
    const withFuture: History = { past: [], present: doc(0), future: [doc(1)], mergeKey: 'a' };
    expect(undo(withFuture)).toEqual(withFuture);
  });

  it('redo sans effet garde la clé de fusion : le geste en cours continue de fusionner', () => {
    const keyed = commit(commit(createHistory(doc(0)), doc(1)), doc(2), 'gain:d2');
    expect(shape(keyed)).toEqual({ past: [0, 1], present: 2, future: [] });
    const same = redo(keyed);
    expect(same).toEqual(keyed);
    expect(same.mergeKey).toBe('gain:d2');
    // La clé est restée : l'enregistrement suivant de même clé remplace le présent.
    expect(shape(commit(same, doc(3), 'gain:d2'))).toEqual({
      past: [0, 1],
      present: 3,
      future: [],
    });
  });

  it('undo et redo sans effet ne modifient pas l’historique reçu, même gelé en profondeur', () => {
    const empty = deepFreeze<History>({ past: [], present: doc(0), future: [], mergeKey: 'a' });
    expect(() => undo(empty)).not.toThrow();
    expect(() => redo(empty)).not.toThrow();
    expect(redo(empty)).toEqual(empty);
  });

  it('les documents rendus sont ceux qui ont été enregistrés', () => {
    const history = filled(2);
    expect(undo(history).present).toEqual(doc(1));
    expect(redo(undo(history)).present).toEqual(doc(2));
  });
});

describe('limite de l’historique', () => {
  it('le passé garde au plus HISTORY_LIMIT documents ; le plus ancien est oublié', () => {
    // 100 enregistrements : le passé porte doc(0) à doc(99), soit 100 documents.
    const full = filled(100);
    expect(HISTORY_LIMIT).toBe(100);
    expect(full.past).toHaveLength(100);
    expect(full.past[0]?.seq).toBe(0);
    // 105 enregistrements : doc(0) à doc(104) seraient 105 ; les cinq plus anciens sont oubliés.
    const over = filled(105);
    expect(over.past).toHaveLength(100);
    expect(over.past[0]?.seq).toBe(5);
    expect(over.past[99]?.seq).toBe(104);
    expect(over.present.seq).toBe(105);
  });

  it('au-delà de la limite, on n’annule que 100 fois', () => {
    let history = filled(130);
    for (let n = 0; n < 150; n += 1) {
      history = undo(history);
    }
    // doc(130) au présent, passé de doc(30) à doc(129) : cent « annuler » mènent à doc(30).
    expect(history.present.seq).toBe(30);
    expect(history.past).toEqual([]);
  });
});
