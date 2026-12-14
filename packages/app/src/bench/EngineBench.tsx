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
import type { CaseOutcome } from './runBench';
import './EngineBench.css';

const CASES = referenceCases.cases;
const TOLERANCE_DB = referenceCases.tolerance.value;

type CaseStatus = 'pending' | 'pass' | 'fail';

const VERDICT_TEXT: Record<CaseStatus, string> = {
  pending: 'En attente',
  pass: 'Retrouvé',
  fail: 'Non retrouvé',
};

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
  // Texte des cellules « calculé » et « écart » quand le moteur n'a pas (encore) de valeur.
  const missing = outcome === undefined ? 'Calcul en cours' : 'Non calculé';

  return (
    <tr data-testid={`bench-case-${id}`} data-status={status}>
      <th scope="row" className="bench-number mono">
        {id}
      </th>
      <td className="bench-title">
        {testCase.title}
        {error === null ? null : <span className="bench-error">Erreur du moteur : {error}</span>}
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

  const all = [...outcomes.values()];
  const passed = all.filter((outcome) => outcome.status === 'pass').length;
  const failed = all.length - passed;
  const waiting = CASES.length - all.length;
  const tolerance = formatPlain(TOLERANCE_DB);

  const summary = `${passed} cas sur ${CASES.length} ${passed > 1 ? 'retrouvés' : 'retrouvé'} à ${tolerance} dB près`;

  let progress = '';
  if (waiting > 0) {
    progress = `Calcul en cours : ${waiting} cas en attente.`;
  } else if (failed > 0) {
    progress = `${failed} cas non ${failed > 1 ? 'retrouvés' : 'retrouvé'} : voir la colonne Verdict.`;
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
        <p role="status" data-testid="bench-summary" data-passed={passed}>
          {summary}
        </p>
        {progress === '' ? null : <p className="bench-progress">{progress}</p>}
      </div>
      <div
        className="bench-scroll"
        role="region"
        aria-label={`Résultats des ${CASES.length} cas`}
        tabIndex={0}
      >
        <table className="bench-table">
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
