// Banc d'essai provisoire du moteur (D-025 ; contrat du lot L1, partie 4). Retiré au lot L2.
//
// Il envoie les 50 cas du cahier au moteur, dans le Worker, et affiche pour chacun : numéro,
// intitulé, grandeur, valeur attendue, valeur calculée, écart et verdict. Le verdict est écrit en
// toutes lettres ; la pastille qui le précède change de forme avec lui, pas seulement de couleur.
import { useEffect, useRef, useState } from 'react';
import { referenceCases } from '@labo-sono/content';
import type { ReferenceCase } from '@labo-sono/content';
import { getEngine } from '../engine/startEngine';
import { formatPlain, formatValue } from './format';
import { runCase } from './runBench';
import type { CaseOutcome, ErrorOrigin } from './runBench';
import './EngineBench.css';

const CASES = referenceCases.cases;
const TOLERANCE_DB = referenceCases.tolerance.value;

type CaseStatus = 'pending' | 'pass' | 'fail';

const VERDICT_TEXT: Record<CaseStatus, string> = {
  pending: 'En attente',
  pass: 'Retrouvé',
  fail: 'Non retrouvé',
};

// Préfixe d'un cas non calculé, selon l'origine de l'erreur (contrat, partie 8, points 47 et 58).
// « Erreur du moteur : » est réservé aux réponses « error » du moteur.
const ERROR_PREFIX: Record<ErrorOrigin, string> = {
  engine: 'Erreur du moteur :',
  bench: 'Lecture impossible :',
};

// « 2 cas non retrouvés : 9, 41. » (contrat, partie 8, point 48). Numéros en ordre croissant.
function failedSentence(ids: readonly number[]): string {
  return `${ids.length} cas non ${ids.length > 1 ? 'retrouvés' : 'retrouvé'} : ${ids.join(', ')}.`;
}

interface EngineBenchProps {
  onClose: () => void;
}

interface BenchRowProps {
  testCase: ReferenceCase;
  outcome: CaseOutcome | undefined;
}

// Une ligne par cas. Un cas à plusieurs résultats empile ses valeurs, une par ligne de texte,
// alignées d'une colonne à l'autre.
function BenchRow({ testCase, outcome }: BenchRowProps) {
  const { id } = testCase;
  const status: CaseStatus = outcome === undefined ? 'pending' : outcome.status;
  const values = outcome !== undefined && 'values' in outcome ? outcome.values : null;
  const error = outcome !== undefined && 'error' in outcome ? outcome.error : null;
  // Texte des cellules « calculé » et « écart » tant qu'il n'y a pas de valeur à afficher.
  const missing = outcome === undefined ? 'Calcul en cours' : 'Non calculé';

  return (
    <tr data-testid={`bench-case-${id}`} data-status={status}>
      <th scope="row" className="bench-number mono">
        {id}
      </th>
      <td className="bench-title">
        {testCase.title}
        {error === null ? null : (
          <span
            className="bench-error"
            data-testid={`bench-case-${id}-error`}
            data-origin={error.origin}
          >
            {ERROR_PREFIX[error.origin]} {error.message}
          </span>
        )}
      </td>
      <td className="bench-quantity">
        {testCase.expected.map((expected, index) => (
          <span key={index} className="bench-line">
            {expected.label}
          </span>
        ))}
      </td>
      <td className="bench-value mono" data-testid={`bench-case-${id}-expected`}>
        {testCase.expected.map((expected, index) => (
          <span key={index} className="bench-line">
            {formatValue(expected.value, expected.unit)}
          </span>
        ))}
      </td>
      <td className="bench-value mono" data-testid={`bench-case-${id}-computed`}>
        {values === null ? (
          <span className="bench-line bench-missing">{missing}</span>
        ) : (
          values.map((value, index) => (
            <span key={index} className="bench-line">
              {formatValue(value.computed, value.unit)}
            </span>
          ))
        )}
      </td>
      <td className="bench-value mono" data-testid={`bench-case-${id}-delta`}>
        {values === null ? (
          <span className="bench-line bench-missing">{missing}</span>
        ) : (
          values.map((value, index) => (
            <span key={index} className="bench-line">
              {formatValue(value.delta, 'dB')}
            </span>
          ))
        )}
      </td>
      <td className="bench-verdict" data-testid={`bench-case-${id}-verdict`}>
        {VERDICT_TEXT[status]}
      </td>
    </tr>
  );
}

export function EngineBench({ onClose }: EngineBenchProps) {
  const [outcomes, setOutcomes] = useState<ReadonlyMap<number, CaseOutcome>>(() => new Map());
  const headingRef = useRef<HTMLHeadingElement>(null);

  // À l'ouverture, le focus va au titre du banc : la suite de la tabulation part de là.
  useEffect(() => {
    headingRef.current?.focus();
  }, []);

  // Les 50 cas partent ensemble ; chaque ligne se remplit quand le moteur répond.
  useEffect(() => {
    let cancelled = false;
    const engine = getEngine();
    for (const testCase of CASES) {
      void runCase(engine, testCase, TOLERANCE_DB).then((outcome) => {
        if (!cancelled) {
          setOutcomes((previous) => new Map(previous).set(testCase.id, outcome));
        }
      });
    }
    return () => {
      cancelled = true;
    };
  }, []);

  // Cas non retrouvés, dans l'ordre d'arrivée des réponses (ordre d'insertion). Un cas en erreur
  // en fait partie (contrat, partie 8, point 57).
  const failedByArrival = [...outcomes]
    .filter(([, outcome]) => outcome.status === 'fail')
    .map(([id]) => id);
  const failedIds = [...failedByArrival].sort((a, b) => a - b);
  const passed = outcomes.size - failedIds.length;
  const waiting = CASES.length - outcomes.size;
  const tolerance = formatPlain(TOLERANCE_DB);

  const summary = `${passed} cas sur ${CASES.length} ${passed > 1 ? 'retrouvés' : 'retrouvé'} à ${tolerance} dB près`;
  const failedText = failedIds.length === 0 ? null : failedSentence(failedIds);
  // Cette ligne garde sa place du début à la fin : le bilan ne change pas de hauteur (point 60).
  const progress = waiting > 0 ? `Calcul en cours : ${waiting} cas en attente.` : 'Calcul terminé.';

  // Annonce aux lecteurs d'écran. Le bilan affiché change à chaque réponse, jusqu'à 50 fois : il
  // n'est pas annoncé. Seuls le premier échec, puis le bilan final, le sont. Le premier échec est
  // le premier arrivé : son texte ne change plus quand d'autres cas échouent.
  let announcement = '';
  if (waiting === 0) {
    announcement = failedText === null ? `${summary}.` : `${summary}. ${failedText}`;
  } else if (failedByArrival[0] !== undefined) {
    announcement = `Premier cas non retrouvé : cas ${failedByArrival[0]}.`;
  }

  return (
    <div className="bench" data-testid="bench">
      <header className="bench-head">
        <div>
          <h1 ref={headingRef} tabIndex={-1}>
            Banc d&apos;essai du moteur (provisoire)
          </h1>
          <p className="lead">
            Le moteur calcule les {CASES.length} cas du cahier de référence. Un cas est retrouvé
            quand l&apos;écart avec la valeur attendue ne dépasse pas {tolerance} dB.
          </p>
        </div>
        <button type="button" className="button" data-testid="bench-close" onClick={onClose}>
          Fermer le banc d&apos;essai
        </button>
      </header>
      <div className="bench-summary">
        <p className="bench-count" data-testid="bench-summary" data-passed={passed}>
          {summary}
        </p>
        {failedText === null ? null : (
          <p className="bench-failed" data-testid="bench-failed" data-failed={failedIds.length}>
            {failedText}
          </p>
        )}
        <p className="bench-progress">{progress}</p>
        <p className="sr-only" role="status">
          {announcement}
        </p>
      </div>
      <div
        className="bench-scroll"
        role="region"
        aria-label={`Résultats des ${CASES.length} cas`}
        tabIndex={0}
      >
        <table className="bench-table">
          {/* Largeurs fixées par colonne : le tableau ne bouge pas quand les valeurs arrivent. */}
          <colgroup>
            <col className="bench-col-number" />
            <col />
            <col className="bench-col-quantity" />
            <col className="bench-col-expected" />
            <col className="bench-col-computed" />
            <col className="bench-col-computed" />
            <col className="bench-col-verdict" />
          </colgroup>
          <thead>
            <tr>
              <th scope="col" className="bench-number">
                N°
              </th>
              <th scope="col">Intitulé</th>
              <th scope="col">Grandeur</th>
              <th scope="col" className="bench-value">
                Attendu
              </th>
              <th scope="col" className="bench-value">
                Calculé
              </th>
              <th scope="col" className="bench-value">
                Écart
              </th>
              <th scope="col">Verdict</th>
            </tr>
          </thead>
          <tbody>
            {CASES.map((testCase) => (
              <BenchRow key={testCase.id} testCase={testCase} outcome={outcomes.get(testCase.id)} />
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
