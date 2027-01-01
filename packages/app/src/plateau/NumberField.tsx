// Champ numérique ou curseur de l'inspecteur.
//
// Le champ n'écrit rien lui-même : chaque valeur saisie part au moteur, et le champ montre la
// valeur du document. Pendant la saisie, il garde le texte tapé (un « brouillon ») pour ne pas
// gêner la frappe ; il revient à la valeur du document quand on le quitte, ou quand elle change
// par ailleurs (annuler, rétablir).
//
// Toutes les valeurs envoyées depuis une même prise de focus portent la même clé de fusion : un
// réglage fait en plusieurs pas ne fait qu'une entrée d'historique (contrat du lot L2, partie 4.3).
import { useEffect, useRef, useState } from 'react';

let focusCount = 0;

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

  // La valeur du document a changé sans que ce champ y soit pour rien : le brouillon ne vaut plus.
  useEffect(() => {
    if (waiting.current === 0) {
      setDraft((current) => (current !== null && parse(current) !== value ? null : current));
    }
  }, [value]);

  const renewKey = (): string => {
    focusCount += 1;
    const key = `${scope}:${focusCount}`;
    mergeKey.current = key;
    return key;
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
      onFocus={renewKey}
      onBlur={() => {
        mergeKey.current = null;
        setDraft(null);
      }}
      onChange={(event) => {
        const text = event.target.value;
        setDraft(text);
        const parsed = parse(text);
        if (parsed === null) {
          return;
        }
        waiting.current += 1;
        void onCommit(parsed, mergeKey.current ?? renewKey()).finally(() => {
          waiting.current -= 1;
        });
      }}
    />
  );
}
