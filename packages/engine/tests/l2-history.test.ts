// Tests d'acceptation du lot L2 : historique (contrat du lot L2, partie 2.6).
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

  it('un document égal au présent n’ajoute rien', () => {
    const history = filled(2);
    const same = commit(history, { ...emptyDocument(), seq: 2 });
    expect(shape(same)).toEqual({ past: [0, 1], present: 2, future: [] });
  });

  it('vide l’avenir', () => {
    const back = undo(undo(filled(3)));
    // L'ordre de rangement de l'avenir n'est pas fixé par le contrat : seul son contenu est lu.
    expect({ ...shape(back), future: [...shape(back).future].sort() }).toEqual({
      past: [0],
      present: 1,
      future: [2, 3],
    });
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
    expect(shape(back).present).toBe(1);
    expect(shape(back).past).toEqual([0]);
    expect([...shape(back).future].sort()).toEqual([2, 3, 4]);
    expect(shape(redo(back)).present).toBe(2);
    expect(shape(redo(redo(redo(back))))).toEqual(shape(history));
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
