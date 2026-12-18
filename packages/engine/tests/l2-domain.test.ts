// Tests d'acceptation du lot L2 : constantes du domaine ajoutées ou étendues (contrat du lot L2,
// parties 2.1, 2.2 et 2.6, et partie 8, point 3). Les valeurs attendues sont recopiées du contrat.
import { describe, expect, it } from 'vitest';
import * as engine from '@labo-sono/engine';
import { EXPECTED_REJECTIONS } from './support/l2-fixtures';

describe('constantes du lot L2', () => {
  it('ACTION_REJECTIONS porte les onze motifs du contrat, dans l’ordre', () => {
    expect(engine.ACTION_REJECTIONS).toEqual([...EXPECTED_REJECTIONS]);
    expect(EXPECTED_REJECTIONS).toHaveLength(11);
  });

  it('« invalid-document » est le dernier motif (partie 8, point 3)', () => {
    expect(engine.ACTION_REJECTIONS?.at(-1)).toBe('invalid-document');
  });

  it('chaque motif de CONNECTION_REFUSALS est aussi un motif de refus d’une action', () => {
    expect(engine.ACTION_REJECTIONS).toBeDefined();
    for (const refusal of engine.CONNECTION_REFUSALS) {
      expect(engine.ACTION_REJECTIONS).toContain(refusal);
    }
  });

  it('CONNECTION_REFUSALS garde ses quatre noms du lot L1', () => {
    expect(engine.CONNECTION_REFUSALS).toEqual([
      'unknown-reference',
      'port-occupied',
      'connector-mismatch',
      'gender-mismatch',
    ]);
  });

  it('WARNING_CODES reçoit « loaded-source », à la fin', () => {
    expect(engine.WARNING_CODES).toEqual(['reduced-headroom', 'loaded-source']);
  });

  it('FAULT_CODES et PORT_STATUSES ne changent pas', () => {
    expect(engine.FAULT_CODES).toEqual([
      'level-mismatch',
      'impedance',
      'phantom-missing',
      'phantom-danger',
      'unbalanced-long',
      'polarity-inverted',
      'outputs-in-parallel',
    ]);
    expect(engine.PORT_STATUSES).toEqual(['absent', 'ok', 'low', 'clipping', 'cut']);
  });

  it('PLAN_ZONE_KINDS : scène, salle, régie', () => {
    expect(engine.PLAN_ZONE_KINDS).toEqual(['stage', 'audience', 'control']);
  });

  it('format et version du document', () => {
    expect(engine.DOCUMENT_FORMAT).toBe('labo-sono-installation');
    expect(engine.DOCUMENT_VERSION).toBe(1);
  });

  it('HISTORY_LIMIT vaut 100', () => {
    expect(engine.HISTORY_LIMIT).toBe(100);
  });

  it.each([
    'applyAction',
    'createDocument',
    'validateDocument',
    'listCables',
    'createHistory',
    'commit',
    'undo',
    'redo',
    'readProbes',
    'reduceSession',
    'handleRequest',
    'evaluate',
    'checkConnection',
  ])('le paquet exporte la fonction « %s »', (name) => {
    expect(typeof (engine as Record<string, unknown>)[name]).toBe('function');
  });
});
