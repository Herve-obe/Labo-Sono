// Catalogue de pannes.
//
// PRD, section 7, « Catalogue de pannes de la V1 » : trois tableaux (Câblage, alimentation et HF ;
// Console ; Numérique, diffusion et larsen), colonnes Panne, Symptôme signalé, Niveau mini.
// « Le symptôme est ce que l'étudiant reçoit dans la consigne ; la cause reste à trouver. »
//
// Ce fichier décrit les pannes. Leur injection dans une installation relève du générateur
// (lot L6).
import { z } from 'zod';
import faultsJson from '../data/faults.json';
import { kebabIdSchema, levelNumberSchema, textSchema } from './common';
import { parseCollection } from './parse';

export const faultSchema = z.strictObject({
  id: kebabIdSchema,
  // Tableau du PRD dont vient la panne.
  category: z.enum(['cabling-power-wireless', 'console', 'digital-pa-feedback']),
  // Colonne « Panne », mot pour mot, suffixe « (N1) » ou « (V2) » compris.
  label: textSchema,
  // Colonne « Symptôme signalé », mot pour mot.
  symptom: textSchema,
  // Colonne « Niveau mini » : premier niveau d'exercice qui peut contenir la panne.
  minLevel: levelNumberSchema,
  // Panne propre à une gamme de console : celles que le PRD marque « (N1) ».
  consoleRange: z.literal('N1').optional(),
  // Version de l'application qui livre la panne : « V2 » pour celle que le PRD marque « (V2) ».
  release: z.enum(['V1', 'V2']),
});

export type Fault = z.infer<typeof faultSchema>;

export const faults = parseCollection(
  faultSchema,
  faultsJson,
  'data/faults.json',
  (entry) => entry.id,
);
