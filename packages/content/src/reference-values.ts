// Valeurs de référence.
//
// PRD, section 6, tableau « Valeurs de référence », et conventions de l'en-tête du PRD (niveaux
// ligne). « Le moteur, les exigences et le Mémo n'utilisent que des valeurs tirées de normes
// officielles ou du référentiel du BTS, chacune citée avec sa source dans le Mémo. »
//
// Une valeur de référence porte donc toujours sa source. Une valeur sans source officielle est une
// hypothèse du simulateur : elle n'a pas sa place ici, mais dans les « assumptions » de
// l'équipement qui la porte (voir equipment.ts).
import { PROVENANCES } from '@labo-sono/engine';
import { z } from 'zod';
import referenceValuesJson from '../data/reference-values.json';
import { kebabIdSchema, textSchema } from './common';
import { parseCollection } from './parse';

// Grandeur chiffrée tirée du texte de la valeur, pour les calculs du moteur et du Mémo.
const quantitySchema = z.strictObject({
  // Clé en camelCase, unique dans la valeur de référence : « nominal », « splAtOnePascal ».
  key: z.string().regex(/^[a-z][A-Za-z0-9]*$/, {
    error: 'Clé invalide : lettres et chiffres attendus, minuscule en tête (camelCase)',
  }),
  value: z.number(),
  // Unité telle que l'écrit le PRD : « dBFS », « V eff. », « dB(A) ».
  unit: textSchema,
});

const sourceSchema = z.strictObject({
  // Nom du texte : « EBU R 128 », « IEC 61938 », « Définition ».
  name: textSchema,
  // Lien vers le texte, quand le PRD en donne un.
  url: z.url({ protocol: /^https$/ }).optional(),
});

export const referenceValueSchema = z
  .strictObject({
    id: kebabIdSchema,
    // Colonne « Grandeur » du PRD.
    label: textSchema,
    // Colonne « Valeur » du PRD, mot pour mot. Seule exception, décidée par Hervé (D-029) : le
    // niveau d'alignement s'écrit « correspond à » et non « = », parce qu'un niveau analogique et
    // un niveau numérique ne sont pas égaux.
    text: textSchema,
    quantities: z.array(quantitySchema),
    source: sourceSchema,
    // Jamais « hypothese » : une valeur de référence a une source. Le type reste Provenance,
    // celui du moteur ; le refus se fait à la validation. Le type de retour « boolean » est écrit
    // exprès : sans lui, le test devient un prédicat de type et Zod rétrécit le type produit.
    provenance: z.enum(PROVENANCES).refine((provenance): boolean => provenance !== 'hypothese', {
      error:
        "Provenance refusée : une valeur de référence a une source, ce n'est pas une hypothèse",
    }),
  })
  .superRefine((entry, ctx) => {
    const seen = new Set<string>();
    entry.quantities.forEach((quantity, index) => {
      if (seen.has(quantity.key)) {
        ctx.addIssue({
          code: 'custom',
          message: `Clé en double : « ${quantity.key} »`,
          path: ['quantities', index, 'key'],
        });
      }
      seen.add(quantity.key);
    });
  });

export type ReferenceValue = z.infer<typeof referenceValueSchema>;

export const referenceValues = parseCollection(
  referenceValueSchema,
  referenceValuesJson,
  'data/reference-values.json',
  (entry) => entry.id,
);

// Rend une grandeur chiffrée d'une valeur de référence, avec son unité.
// Exemple : referenceQuantity('phantom-power', 'nominal') rend { value: 48, unit: 'V' }.
// Lève une erreur si la valeur de référence ou la grandeur n'existe pas : on ne calcule jamais avec
// une valeur absente.
export function referenceQuantity(id: string, key: string): { value: number; unit: string } {
  const entry = referenceValues.find((candidate) => candidate.id === id);
  if (entry === undefined) {
    throw new Error(`Valeur de référence inconnue : « ${id} »`);
  }
  const quantity = entry.quantities.find((candidate) => candidate.key === key);
  if (quantity === undefined) {
    throw new Error(`Grandeur inconnue dans la valeur de référence « ${id} » : « ${key} »`);
  }
  return { value: quantity.value, unit: quantity.unit };
}
