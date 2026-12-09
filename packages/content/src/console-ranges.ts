// Gammes de console génériques.
//
// PRD, section 5, tableau des quatre gammes : Gamme, Capacités (valeurs par défaut), Ergonomie.
// La colonne « Inspirée de » du PRD cite des fabricants : elle n'est pas reprise, et le schéma,
// strict, n'a aucun champ pour elle (aucun nom de marque dans l'application).
// Versions : « A1 et N1 en V1, A2 et N2 en V2 » (section 5, « Contraintes »).
import { z } from 'zod';
import consoleRangesJson from '../data/console-ranges.json';
import { textSchema } from './common';
import { parseCollection } from './parse';

export const consoleRangeSchema = z.strictObject({
  id: z.enum(['A1', 'A2', 'N1', 'N2']),
  // Nom de la gamme, sans son identifiant : « Petite analogique ».
  label: textSchema,
  // Analogique ou numérique.
  kind: z.enum(['analog', 'digital']),
  // Version de l'application qui livre la gamme.
  release: z.enum(['V1', 'V2']),
  // Colonne « Capacités (valeurs par défaut) ».
  capabilities: textSchema,
  // Colonne « Ergonomie ».
  ergonomics: textSchema,
});

export type ConsoleRange = z.infer<typeof consoleRangeSchema>;

export const consoleRanges = parseCollection(
  consoleRangeSchema,
  consoleRangesJson,
  'data/console-ranges.json',
  (entry) => entry.id,
);
