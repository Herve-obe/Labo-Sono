// Modules : les types de prestation simulés.
//
// PRD, section 3, tableau des modules : Module, Version, Scénarios types, Compétences spécifiques.
// « Chaque type de prestation est un module : un jeu d'équipements, des gabarits de scène et des
// règles métier propres. »
import { z } from 'zod';
import modulesJson from '../data/modules.json';
import { kebabIdSchema, textSchema } from './common';
import { parseCollection } from './parse';

export const moduleSchema = z.strictObject({
  id: kebabIdSchema,
  // Colonne « Module ».
  label: textSchema,
  // Colonne « Version » : version de l'application qui livre le module.
  release: z.enum(['V1', 'V2', 'V3']),
  // Colonne « Scénarios types ».
  scenarios: textSchema,
  // Colonne « Compétences spécifiques ».
  skills: textSchema,
});

export type ModuleDef = z.infer<typeof moduleSchema>;

export const modules = parseCollection(
  moduleSchema,
  modulesJson,
  'data/modules.json',
  (entry) => entry.id,
);

// Identifiant d'un module existant : pour les données rattachées à un module (gabarits de scène,
// exercices guidés).
const moduleIds: ReadonlySet<string> = new Set(modules.map((entry) => entry.id));

export const moduleIdSchema = z.string().refine((id) => moduleIds.has(id), {
  error: (issue) =>
    `Module inconnu : « ${String(issue.input)} » (modules existants : ${[...moduleIds].join(', ')})`,
});
