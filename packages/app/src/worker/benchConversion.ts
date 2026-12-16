// Message provisoire du banc d'essai (lot L1, retiré au lot L2) : une suite de conversions,
// calculée dans le Worker par les fonctions du moteur. Voir src/engine/benchProtocol.ts.
//
// Rien n'est calculé ici : chaque étape appelle une fonction de conversion du moteur, désignée par
// son nom (contrat du lot L1, parties 2.8 et 3).
import {
  dbfsToDbu,
  dbuToDbfs,
  dbuToDbv,
  dbuToVolts,
  dbvToDbu,
  dbvToVolts,
  dividerLossDb,
  parallelOhm,
  pascalToSpl,
  splToPascal,
  voltsToDbu,
  voltsToDbv,
} from '@labo-sono/engine';
import type { EngineResponse } from '@labo-sono/engine';
import type { ConversionName } from '@labo-sono/content';
import type { BenchConversionResponse } from '../engine/benchProtocol';

type ErrorResponse = Extract<EngineResponse, { type: 'error' }>;

// Fonctions de conversion du moteur, par leur nom. La liste suit le type ConversionName.
const CONVERSIONS = {
  voltsToDbu,
  dbuToVolts,
  voltsToDbv,
  dbvToVolts,
  dbvToDbu,
  dbuToDbv,
  dbuToDbfs,
  dbfsToDbu,
  splToPascal,
  pascalToSpl,
  dividerLossDb,
  parallelOhm,
} satisfies Record<ConversionName, (...args: number[]) => number>;

function isConversionName(name: unknown): name is ConversionName {
  return typeof name === 'string' && Object.hasOwn(CONVERSIONS, name);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

// Le message reçu est-il celui du banc d'essai ? Tout autre message est confié au moteur.
export function isBenchConversionRequest(data: unknown): data is Record<string, unknown> {
  return isRecord(data) && data.type === 'bench-conversion';
}

// Calcule la suite de conversions. Ne lève jamais d'exception : un message mal formé donne une
// réponse « error », au message français, comme le fait le moteur pour ses propres requêtes.
export function handleBenchConversion(
  request: Record<string, unknown>,
): BenchConversionResponse | ErrorResponse {
  const id = typeof request.id === 'number' && Number.isFinite(request.id) ? request.id : -1;
  const error = (message: string): ErrorResponse => ({ id, type: 'error', message });

  const { steps } = request;
  if (!Array.isArray(steps) || steps.length === 0) {
    return error('Conversion impossible : au moins une étape est attendue.');
  }
  let previous: number | undefined;
  for (const step of steps as unknown[]) {
    if (!isRecord(step) || !isConversionName(step.fn)) {
      return error('Conversion impossible : cette fonction est inconnue du moteur.');
    }
    const { args } = step;
    if (!Array.isArray(args) || !args.every((arg) => typeof arg === 'number')) {
      return error('Conversion impossible : les arguments doivent être des nombres.');
    }
    const convert: (...values: number[]) => number = CONVERSIONS[step.fn];
    // Le résultat d'une étape devient le premier argument de la suivante.
    previous = previous === undefined ? convert(...args) : convert(previous, ...args);
    if (!Number.isFinite(previous)) {
      return error("Conversion impossible : le résultat n'est pas un nombre fini.");
    }
  }
  if (previous === undefined) {
    return error('Conversion impossible : au moins une étape est attendue.');
  }
  return { id, type: 'bench-conversion-result', value: previous };
}
