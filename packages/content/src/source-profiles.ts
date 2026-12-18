// Profils de niveau des sources.
//
// PRD, section 6, « Sources simulées » : « Chaque source a un profil de niveau acoustique (voix
// parlée, chant, caisse claire, ampli guitare) en dB SPL. » Décision D-021 : un profil donne trois
// plages de niveau moyen (faible, moyen, fort) et un facteur de crête ; le niveau de crête est le
// niveau moyen augmenté du facteur de crête.
//
// Une source acoustique donne son niveau en dB SPL à 1 m ; une source électrique donne son niveau
// à vide (sans charge), en dBu ou en dBV.
//
// Aucun texte officiel ne fixe ces niveaux : ce sont des hypothèses du simulateur, déclarées dans
// « assumptions » (règle D-012, voir sourcing.ts). Chemins : « mean.low », « mean.medium »,
// « mean.high », « crestDb » ; une hypothèse sur « mean » couvre les trois plages. Un rattachement
// à une valeur de référence, lui, désigne une seule plage (« mean.medium ») et nomme la grandeur
// visée (« quantity »), qui lui est égale en valeur et en unité et qui admet ce champ : -10 dBV
// pour le niveau ligne grand public, grandeur « consumer » de « line-levels », par exemple.
//
// Le schéma décrit exactement SourceProfile, type du moteur, ce que la compilation vérifie (voir
// EngineConformity).
import { EFFORTS, SOURCE_KINDS } from '@labo-sono/engine';
import type { Effort, SourceProfile } from '@labo-sono/engine';
import { z } from 'zod';
import sourceProfilesJson from '../data/source-profiles.json';
import { kebabIdSchema, textSchema } from './common';
import type { Expect, SameType } from './common';
import { parseCollection } from './parse';
import { assumptionSchema, checkSourcing, valueReferenceSchema } from './sourcing';
import type { SourcedValue, SourcingRules } from './sourcing';

// Niveau moyen par niveau de jeu. Les trois clés sont celles de EFFORTS, liste du moteur.
const meanSchema = z.strictObject({
  low: z.number(),
  medium: z.number(),
  high: z.number(),
}) satisfies z.ZodType<Record<Effort, number>>;

const sourceProfileShape = z.strictObject({
  id: kebabIdSchema,
  // Libellé français.
  label: textSchema,
  kind: z.enum(SOURCE_KINDS),
  // « dB SPL » à 1 m pour une source acoustique ; niveau à vide pour une source électrique.
  unit: z.enum(['dB SPL', 'dBu', 'dBV']),
  mean: meanSchema,
  // Écart entre le niveau de crête et le niveau moyen, en dB.
  crestDb: z.number().nonnegative(),
  // Hypothèses du simulateur et valeurs rattachées au PRD (règle D-012).
  assumptions: z.array(assumptionSchema),
  references: z.array(valueReferenceSchema).optional(),
});

type SourceProfileData = z.infer<typeof sourceProfileShape>;

// Cohérence interne d'un profil : l'unité suit le genre, les niveaux croissent avec l'effort.
function checkStructure(profile: SourceProfileData, ctx: z.RefinementCtx): void {
  if ((profile.kind === 'acoustic') !== (profile.unit === 'dB SPL')) {
    ctx.addIssue({
      code: 'custom',
      message:
        'Unité inadaptée au genre : dB SPL pour une source acoustique, dBu ou dBV pour une source électrique',
      path: ['unit'],
    });
  }
  if (profile.mean.low > profile.mean.medium || profile.mean.medium > profile.mean.high) {
    ctx.addIssue({
      code: 'custom',
      message: 'Niveaux moyens invalides : ils croissent du niveau de jeu faible au fort',
      path: ['mean'],
    });
  }
}

// Valeurs soumises à la règle D-012 (contrat du lot L1, partie 7, point 15) : les trois niveaux
// moyens, dans l'unité du profil, et le facteur de crête, en dB (partie 8, point 51).
function sourcedValues(profile: SourceProfileData): SourcedValue[] {
  return [
    ...EFFORTS.map((effort) => ({
      path: `mean.${effort}`,
      at: ['mean', effort],
      quantity: { value: profile.mean[effort], unit: profile.unit },
    })),
    { path: 'crestDb', at: ['crestDb'], quantity: { value: profile.crestDb, unit: 'dB' } },
  ];
}

// Dans un profil, une hypothèse peut désigner « mean » pour les trois plages (partie 8,
// point 34) : aucune portée minimale n'est imposée.
function sourcingRules(profile: SourceProfileData, required: boolean): SourcingRules {
  return { what: 'du profil', values: sourcedValues(profile), required };
}

// Profil du catalogue : cohérence interne et règle D-012.
export const sourceProfileSchema = sourceProfileShape.superRefine((profile, ctx) => {
  checkStructure(profile, ctx);
  checkSourcing(profile, sourcingRules(profile, true), ctx);
}) satisfies z.ZodType<SourceProfile>;

// Profil d'un cas de référence (data/reference-cases.json) : donnée de test tirée du cahier des
// 50 cas, dispensée de la règle D-012 (contrat du lot L1, partie 3).
export const testSourceProfileSchema = sourceProfileShape.superRefine((profile, ctx) => {
  checkStructure(profile, ctx);
  checkSourcing(profile, sourcingRules(profile, false), ctx);
}) satisfies z.ZodType<SourceProfile>;

// Preuve de conformité au type du moteur, dans les deux sens (voir equipment.ts).
export type EngineConformity = [
  Expect<SameType<z.infer<typeof meanSchema>, Record<Effort, number>>>,
  Expect<SameType<z.infer<typeof sourceProfileSchema>, SourceProfile>>,
  Expect<SameType<z.infer<typeof testSourceProfileSchema>, SourceProfile>>,
];

export const sourceProfiles: readonly SourceProfile[] = parseCollection(
  sourceProfileSchema,
  sourceProfilesJson,
  'data/source-profiles.json',
  (entry) => entry.id,
);
