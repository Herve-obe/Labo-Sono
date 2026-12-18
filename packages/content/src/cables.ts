// Câbles.
//
// PRD, section 4, « Câbles et adaptateurs » : XLR 3 points, jack 6,35 TRS et TS, mini-jack 3,5,
// RCA, speakON NL2 et NL4, RJ45 et etherCON, BNC, multipaire. Le câble USB s'y ajoute par décision
// d'Hervé (D-024) : le PRD cite une « interface USB » sans câble pour la relier.
//
// Contrat du lot L2, parties 3 et 7.2 : un modèle de câble propose une liste de longueurs
// (« lengthsM »). La longueur d'un câble posé reste une donnée de l'installation ; le moteur
// vérifie qu'elle figure dans cette liste. Les longueurs sont celles du commerce : ce ne sont pas
// des valeurs de référence.
//
// Les schémas de ce fichier décrivent exactement CableEnd et CableDef, types du moteur, ce que la
// compilation vérifie (voir EngineConformity).
import { CONNECTOR_GENDERS, CONNECTORS } from '@labo-sono/engine';
import type { CableDef, CableEnd } from '@labo-sono/engine';
import { z } from 'zod';
import cablesJson from '../data/cables.json';
import { kebabIdSchema, textSchema } from './common';
import type { Expect, SameType } from './common';
import { parseCollection } from './parse';

const cableEndSchema = z.strictObject({
  connector: z.enum(CONNECTORS),
  gender: z.enum(CONNECTOR_GENDERS).optional(),
}) satisfies z.ZodType<CableEnd>;

export const cableSchema = z.strictObject({
  id: kebabIdSchema,
  label: textSchema,
  // Exactement deux extrémités.
  ends: z.tuple([cableEndSchema, cableEndSchema]),
  // Câble symétrique.
  balanced: z.boolean(),
  // Câble croisé : points 2 et 3 inversés, la polarité du signal est inversée.
  invertsPolarity: z.boolean().optional(),
  // Longueurs proposées, en mètres : liste non vide, strictement croissante, donc sans doublon.
  lengthsM: z
    .array(z.number().positive())
    .min(1)
    .superRefine((lengths, ctx) => {
      lengths.forEach((length, index) => {
        const previous = lengths[index - 1];
        if (previous !== undefined && length <= previous) {
          ctx.addIssue({
            code: 'custom',
            message:
              length === previous
                ? `Longueur en double : ${String(length).replace('.', ',')} m`
                : 'Longueurs en désordre : elles sont écrites de la plus courte à la plus longue',
            path: [index],
          });
        }
      });
    }),
}) satisfies z.ZodType<CableDef>;

// Preuve de conformité aux types du moteur, dans les deux sens (voir equipment.ts).
export type EngineConformity = [
  Expect<SameType<z.infer<typeof cableEndSchema>, CableEnd>>,
  Expect<SameType<z.infer<typeof cableSchema>, CableDef>>,
];

export const cables: readonly CableDef[] = parseCollection(
  cableSchema,
  cablesJson,
  'data/cables.json',
  (entry) => entry.id,
);
