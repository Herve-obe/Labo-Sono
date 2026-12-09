// Gabarits de scène et exercices guidés. Première version, à enrichir au lot L6.
//
// PRD, section 7, « Génération » : « Un gabarit par module fixe les variables : effectif,
// instruments, nombre de retours, taille de salle, distance régie-scène, gamme de console, matériel
// disponible. »
// PRD, section 7, « Exercices guidés et bacs à sable » : « 6 à 10 exercices rédigés par module ».
//
// Les deux collections sont vides au lot L0. Seul le rattachement à un module existant est déjà
// vérifié.
import { z } from 'zod';
import guidedExercisesJson from '../data/guided-exercises.json';
import stageTemplatesJson from '../data/stage-templates.json';
import { kebabIdSchema, levelNumberSchema, textSchema } from './common';
import { moduleIdSchema } from './modules';
import { parseCollection } from './parse';

export const stageTemplateSchema = z.strictObject({
  id: kebabIdSchema,
  // Identifiant d'un module existant.
  module: moduleIdSchema,
  label: textSchema,
});

export type StageTemplate = z.infer<typeof stageTemplateSchema>;

export const stageTemplates = parseCollection(
  stageTemplateSchema,
  stageTemplatesJson,
  'data/stage-templates.json',
  (entry) => entry.id,
);

export const guidedExerciseSchema = z.strictObject({
  id: kebabIdSchema,
  // Identifiant d'un module existant.
  module: moduleIdSchema,
  level: levelNumberSchema,
  title: textSchema,
  // Situation de départ.
  context: textSchema,
  // Résultat attendu.
  goal: textSchema,
  // Piste donnée par le bouton « Indice », sans la solution.
  hint: textSchema,
  // Correction attendue.
  fix: textSchema,
});

export type GuidedExercise = z.infer<typeof guidedExerciseSchema>;

export const guidedExercises = parseCollection(
  guidedExerciseSchema,
  guidedExercisesJson,
  'data/guided-exercises.json',
  (entry) => entry.id,
);
