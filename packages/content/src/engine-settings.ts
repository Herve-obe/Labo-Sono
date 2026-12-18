// Réglages du moteur de signal.
//
// Contrat du lot L1, partie 2.2 (type EngineSettings) et partie 7, point 17 : les valeurs vivent
// dans data/engine-settings.json, chacune avec sa provenance (« prd », « norme » ou
// « hypothese »), sa source et une note. Le moteur reçoit l'objet à plat, sans les provenances.
//
// Provenances : l'alignement vient de l'EBU R 68 ; la fenêtre cible numérique du PRD (section 6) ;
// la fenêtre cible analogique de l'ITU-R BS.645, retenue par Hervé (D-028) ; les quatre autres
// réglages du lot L1 sont des hypothèses du simulateur, fixées par Hervé (D-028).
//
// Contrat du lot L2, parties 2.2, 3 et 7.4 ; partie 8, point 17 : trois réglages s'ajoutent, tous
// des hypothèses du simulateur validées par Hervé (D-042) : le seuil du défaut d'impédance, la
// distance maximale de visée d'un micro et le pas de la grille du plan. Le rapport
// « minLoadToSourceRatio » devient le seuil de l'avertissement « source chargée » (D-041).
import type { EngineSettings, Provenance } from '@labo-sono/engine';
import { z } from 'zod';
import engineSettingsJson from '../data/engine-settings.json';
import { textSchema } from './common';
import type { Expect, SameType } from './common';
import { parseFrozen } from './parse';
import { referenceQuantity } from './reference-values';

// Provenances admises pour un réglage : un sous-ensemble de la liste du moteur.
const SETTING_PROVENANCES = ['prd', 'norme', 'hypothese'] as const satisfies readonly Provenance[];

// Réglage : sa valeur, d'où elle vient, et une note en français reprise dans le Mémo.
function setting<T extends z.ZodType>(value: T) {
  return z.strictObject({
    value,
    provenance: z.enum(SETTING_PROVENANCES),
    // Nom du texte ou de la décision : « EBU R 68 », « PRD, section 6 », « Décision D-028 ».
    source: textSchema,
    note: textSchema,
  });
}

// Fenêtre de niveaux, bornes comprises.
const windowSchema = z
  .strictObject({ min: z.number(), max: z.number() })
  .refine((window) => window.min <= window.max, {
    error: 'Fenêtre invalide : le minimum dépasse le maximum',
    path: ['min'],
  });

export const engineSettingsSchema = z
  .strictObject({
    // Niveau analogique, en dBu, qui correspond à 0 dBFS.
    alignmentDbuAt0Dbfs: setting(z.number()),
    // Fenêtre cible des crêtes en numérique, en dBFS.
    targetPeakDbfs: setting(windowSchema),
    // Fenêtre cible des crêtes en analogique, en dBu.
    targetPeakDbu: setting(windowSchema),
    // Seuil de l'état « faible » : crête sous ce niveau, exprimée en dBFS par l'alignement.
    lowPeakBelowDbfs: setting(z.number()),
    // Longueur, en mètres, au-delà de laquelle une liaison asymétrique est signalée.
    unbalancedMaxLengthM: setting(z.number().positive()),
    // Rapport entre la charge et l'impédance de la source sous lequel l'avertissement « source
    // chargée » est levé.
    minLoadToSourceRatio: setting(z.number().positive()),
    // Distance minimale, en mètres, entre une source acoustique et un micro (loi en 1/r).
    minDistanceM: setting(z.number().positive()),
    // Rapport entre la charge et l'impédance de la source sous lequel le défaut d'impédance est
    // levé. À 0, le défaut n'est jamais levé.
    impedanceFaultRatio: setting(z.number().nonnegative()),
    // Distance maximale, en mètres, entre une source acoustique et le micro qui la vise.
    maxAimDistanceM: setting(z.number().positive()),
    // Pas de la grille du plan, en mètres.
    gridM: setting(z.number().positive()),
  })
  .superRefine((settings, ctx) => {
    // La plage de visée d'un micro va de la distance minimale à la distance maximale : elle ne
    // peut pas être vide.
    if (settings.maxAimDistanceM.value < settings.minDistanceM.value) {
      ctx.addIssue({
        code: 'custom',
        message:
          'Distances incohérentes : la distance maximale de visée est inférieure à la distance minimale (minDistanceM)',
        path: ['maxAimDistanceM', 'value'],
      });
    }
    // L'alignement se déduit de la valeur de référence « alignment-level » (EBU R 68) : le niveau
    // analogique qui correspond à la pleine échelle est l'écart entre ses deux grandeurs.
    const analog = referenceQuantity('alignment-level', 'analog').value;
    const digital = referenceQuantity('alignment-level', 'digital').value;
    if (settings.alignmentDbuAt0Dbfs.value !== analog - digital) {
      ctx.addIssue({
        code: 'custom',
        message: `Alignement contraire à la valeur de référence « alignment-level » : ${analog - digital} est attendu`,
        path: ['alignmentDbuAt0Dbfs', 'value'],
      });
    }
  });

type EngineSettingsFile = z.infer<typeof engineSettingsSchema>;

// Preuve de conformité au type du moteur, dans les deux sens (voir equipment.ts) : les réglages du
// fichier, réduits à leur valeur, sont exactement EngineSettings.
type FlatSettings = { [Key in keyof EngineSettingsFile]: EngineSettingsFile[Key]['value'] };
export type EngineConformity = [Expect<SameType<FlatSettings, EngineSettings>>];

// Réglages avec leur provenance, leur source et leur note : pour le Mémo.
export const engineSettingDetails: EngineSettingsFile = parseFrozen(
  engineSettingsSchema,
  engineSettingsJson,
  'data/engine-settings.json',
);

// Réglages à plat, prêts à passer au moteur.
export const engineSettings: EngineSettings = Object.freeze({
  alignmentDbuAt0Dbfs: engineSettingDetails.alignmentDbuAt0Dbfs.value,
  targetPeakDbfs: engineSettingDetails.targetPeakDbfs.value,
  targetPeakDbu: engineSettingDetails.targetPeakDbu.value,
  lowPeakBelowDbfs: engineSettingDetails.lowPeakBelowDbfs.value,
  unbalancedMaxLengthM: engineSettingDetails.unbalancedMaxLengthM.value,
  minLoadToSourceRatio: engineSettingDetails.minLoadToSourceRatio.value,
  minDistanceM: engineSettingDetails.minDistanceM.value,
  impedanceFaultRatio: engineSettingDetails.impedanceFaultRatio.value,
  maxAimDistanceM: engineSettingDetails.maxAimDistanceM.value,
  gridM: engineSettingDetails.gridM.value,
});
