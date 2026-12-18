// Plans de scène et de salle.
//
// PRD, section 9, vue Plateau : l'utilisateur pose ses appareils sur un plan. Contrat du lot L2,
// parties 2.2 et 3 : un plan a une largeur et une profondeur, en mètres, et des zones (scène,
// salle, régie). L'origine est en haut à gauche, x vers la droite, y vers le bas.
//
// Les dimensions d'un plan sont un décor : ce ne sont pas des valeurs techniques. Elles ne portent
// donc ni hypothèse ni rattachement (règle D-012).
//
// Les schémas de ce fichier décrivent exactement PlanZone et PlanDef, types du moteur, ce que la
// compilation vérifie (voir EngineConformity).
import { PLAN_ZONE_KINDS } from '@labo-sono/engine';
import type { PlanDef, PlanZone } from '@labo-sono/engine';
import { z } from 'zod';
import plansJson from '../data/plans.json';
import { kebabIdSchema, textSchema } from './common';
import type { Expect, SameType } from './common';
import { parseCollection } from './parse';

// Marge d'arrondi, en mètres, pour comparer des sommes de nombres décimaux.
const ROUNDING_M = 1e-9;

const planZoneSchema = z.strictObject({
  // Identifiant unique dans le plan.
  id: kebabIdSchema,
  label: textSchema,
  kind: z.enum(PLAN_ZONE_KINDS),
  // Coin en haut à gauche de la zone, en mètres.
  xM: z.number().nonnegative(),
  yM: z.number().nonnegative(),
  widthM: z.number().positive(),
  depthM: z.number().positive(),
}) satisfies z.ZodType<PlanZone>;

export const planSchema = z
  .strictObject({
    id: kebabIdSchema,
    label: textSchema,
    widthM: z.number().positive(),
    depthM: z.number().positive(),
    // Un plan sans zone est admis.
    zones: z.array(planZoneSchema),
  })
  .superRefine((plan, ctx) => {
    const ids = plan.zones.map((zone) => zone.id);
    plan.zones.forEach((zone, index) => {
      if (ids.indexOf(zone.id) !== index) {
        ctx.addIssue({
          code: 'custom',
          message: `Valeur en double : « ${zone.id} »`,
          path: ['zones', index, 'id'],
        });
      }
      // Une zone tient dans le plan.
      if (zone.xM + zone.widthM > plan.widthM + ROUNDING_M) {
        ctx.addIssue({
          code: 'custom',
          message: `Zone hors du plan : « ${zone.id} » dépasse la largeur du plan`,
          path: ['zones', index, 'widthM'],
        });
      }
      if (zone.yM + zone.depthM > plan.depthM + ROUNDING_M) {
        ctx.addIssue({
          code: 'custom',
          message: `Zone hors du plan : « ${zone.id} » dépasse la profondeur du plan`,
          path: ['zones', index, 'depthM'],
        });
      }
    });
  }) satisfies z.ZodType<PlanDef>;

// Preuve de conformité aux types du moteur, dans les deux sens (voir equipment.ts).
export type EngineConformity = [
  Expect<SameType<z.infer<typeof planZoneSchema>, PlanZone>>,
  Expect<SameType<z.infer<typeof planSchema>, PlanDef>>,
];

export const plans: readonly PlanDef[] = parseCollection(
  planSchema,
  plansJson,
  'data/plans.json',
  (entry) => entry.id,
);
