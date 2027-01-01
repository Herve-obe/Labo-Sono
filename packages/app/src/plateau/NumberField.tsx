// Champ numérique ou curseur de l'inspecteur (contrat du lot L2, partie 9.3, point 20).
//
// Le champ n'écrit rien lui-même : une valeur part au moteur, et le champ montre la valeur du
// document. Pendant la saisie, il garde le texte tapé (un « brouillon »).
//
// - Une valeur tapée au clavier n'est envoyée qu'à la validation : Entrée, ou sortie du champ.
//   Les valeurs de passage (« 0 », puis « 0,0 », avant « 0,05 ») ne partent donc pas.
// - Les flèches haut et bas et les boutons du champ envoient à chaque pas.
// - Un curseur envoie pendant le geste.
// - La clé de fusion est renouvelée à chaque prise de focus, et à chaque appui du pointeur sur un
//   curseur : un réglage fait en plusieurs pas ne fait qu'une entrée d'historique, deux gestes en
//   font deux.
// - Tant qu'une valeur tapée n'est pas validée, le raccourci d'annulation abandonne la saisie,
//   comme Échap, et celui de rétablissement ne fait rien (partie 9.4, point 33) : ni l'un ni
//   l'autre n'atteint alors l'historique du plateau.
import { useEffect, useRef, useState } from 'react';

let gestureCount = 0;

function parse(text: string): number | null {
  const trimmed = text.trim().replace(',', '.');
  if (trimmed === '') {
    return null;
  }
  const value = Number(trimmed);
  return Number.isFinite(value) ? value : null;
}

interface NumberFieldProps {
  id: string;
  testId: string;
  type: 'number' | 'range';
  // Valeur du document.
  value: number;
  min?: number;
  max?: number;
  step?: number;
  // Ce que règle le champ : début de la clé de fusion.
  scope: string;
  // Envoie la valeur au moteur.
  onCommit: (value: number, mergeKey: string) => Promise<boolean>;
}

export function NumberField({
  id,
  testId,
  type,
  value,
  min,
  max,
  step,
  scope,
  onCommit,
}: NumberFieldProps) {
  const [draft, setDraft] = useState<string | null>(null);
  const mergeKey = useRef<string | null>(null);
  // Valeurs envoyées dont la réponse n'est pas encore arrivée.
  const waiting = useRef(0);
  // Dernière valeur envoyée depuis la dernière frappe : elle ne repart pas une seconde fois
  // (Entrée, puis sortie du champ).
  const lastSent = useRef<number | null>(null);
  // Une flèche haut ou bas est enfoncée : le changement qui suit est un pas, pas une frappe.
  const arrowStep = useRef(false);
  // Le pointeur est enfoncé sur le champ : le changement qui suit vient d'un de ses boutons.
  const pointerHeld = useRef(false);
  // Une valeur a été tapée et n'est pas encore validée : une saisie est en cours.
  const typing = useRef(false);

  // La valeur du document a changé sans que ce champ y soit pour rien (annuler, rétablir) : le
  // brouillon ne vaut plus.
  useEffect(() => {
    if (waiting.current === 0) {
      setDraft((current) => (current !== null && parse(current) !== value ? null : current));
    }
  }, [value]);

  const renewKey = (): string => {
    gestureCount += 1;
    const key = `${scope}:${String(gestureCount)}`;
    mergeKey.current = key;
    return key;
  };

  const send = (next: number): void => {
    typing.current = false;
    lastSent.current = next;
    waiting.current += 1;
    void onCommit(next, mergeKey.current ?? renewKey()).finally(() => {
      waiting.current -= 1;
    });
  };

  // Validation d'une valeur tapée. Un texte qui n'est pas un nombre, une valeur déjà envoyée ou
  // déjà dans le document ne partent pas.
  const validate = (text: string): void => {
    const parsed = parse(text);
    if (parsed === null) {
      return;
    }
    typing.current = false;
    if (parsed !== lastSent.current && parsed !== value) {
      send(parsed);
    }
  };

  // La saisie en cours est abandonnée : le champ revient à la valeur du document.
  const abandon = (): void => {
    typing.current = false;
    setDraft(null);
  };

  return (
    <input
      id={id}
      className={type === 'range' ? 'field field-range' : 'field field-number'}
      data-testid={testId}
      type={type}
      value={draft ?? String(value)}
      min={min}
      max={max}
      step={step ?? 'any'}
      onFocus={() => {
        renewKey();
        lastSent.current = null;
        typing.current = false;
      }}
      onBlur={(event) => {
        if (type === 'number' && draft !== null) {
          validate(event.currentTarget.value);
        }
        mergeKey.current = null;
        arrowStep.current = false;
        pointerHeld.current = false;
        typing.current = false;
        setDraft(null);
      }}
      onPointerDown={() => {
        pointerHeld.current = true;
        if (type === 'range') {
          // Chaque appui sur le curseur commence un geste.
          renewKey();
        }
      }}
      onPointerUp={() => {
        pointerHeld.current = false;
      }}
      onPointerCancel={() => {
        pointerHeld.current = false;
      }}
      onPointerLeave={() => {
        // Bouton relâché hors du champ : l'appui est tenu pour terminé.
        pointerHeld.current = false;
      }}
      onKeyDown={(event) => {
        // Une touche : le changement qui suit vient du clavier, pas d'un bouton du champ.
        pointerHeld.current = false;
        if (type !== 'number') {
          return;
        }
        // Raccourcis d'annulation et de rétablissement, les mêmes que ceux de l'application (voir
        // useShortcuts). Pendant une saisie, ils s'arrêtent ici : le premier abandonne la saisie,
        // le second ne fait rien, et le navigateur ne défait ni ne refait la frappe.
        if ((event.ctrlKey || event.metaKey) && !event.altKey && typing.current) {
          const key = event.key.toLowerCase();
          const isUndo = key === 'z' && !event.shiftKey;
          const isRedo = (key === 'z' && event.shiftKey) || (key === 'y' && event.ctrlKey);
          if (isUndo || isRedo) {
            event.preventDefault();
            event.stopPropagation();
            if (isUndo) {
              abandon();
            }
            return;
          }
        }
        if (event.key === 'ArrowUp' || event.key === 'ArrowDown') {
          arrowStep.current = true;
        } else if (event.key === 'Enter') {
          validate(event.currentTarget.value);
        } else if (event.key === 'Escape' && draft !== null && parse(draft) !== value) {
          // La saisie en cours est abandonnée : le champ revient à la valeur du document, et la
          // touche ne fait rien d'autre.
          event.stopPropagation();
          abandon();
        }
      }}
      onKeyUp={(event) => {
        if (event.key === 'ArrowUp' || event.key === 'ArrowDown') {
          arrowStep.current = false;
        }
      }}
      onChange={(event) => {
        const text = event.target.value;
        setDraft(text);
        const parsed = parse(text);
        // Un pas : flèche, bouton du champ, curseur, ou valeur écrite d'un coup par un outil
        // (l'événement n'est alors pas celui d'une frappe).
        const stepped =
          type === 'range' ||
          arrowStep.current ||
          pointerHeld.current ||
          !(event.nativeEvent instanceof InputEvent);
        if (!stepped) {
          // Frappe : rien ne part avant la validation.
          lastSent.current = null;
          typing.current = true;
          return;
        }
        if (parsed !== null) {
          send(parsed);
        }
      }}
    />
  );
}
