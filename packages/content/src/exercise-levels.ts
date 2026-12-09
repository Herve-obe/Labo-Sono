// Niveaux d'exercice.
//
// PRD, section 7, tableau des 5 niveaux : Niveau, Intitulé, Point de départ, Travail demandé.
import { z } from 'zod';
import exerciseLevelsJson from '../data/exercise-levels.json';
import { levelNumberSchema, textSchema } from './common';
import { parseCollection } from './parse';

export const exerciseLevelSchema = z.strictObject({
  level: levelNumberSchema,
  // Colonne « Intitulé ».
  title: textSchema,
  // Colonne « Point de départ ».
  start: textSchema,
  // Colonne « Travail demandé ».
  task: textSchema,
});

export type ExerciseLevel = z.infer<typeof exerciseLevelSchema>;

export const exerciseLevels = parseCollection(
  exerciseLevelSchema,
  exerciseLevelsJson,
  'data/exercise-levels.json',
  (entry) => entry.level,
);
