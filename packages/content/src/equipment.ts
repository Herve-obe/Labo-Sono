// Équipements.
//
// PRD, section 4 : « Chacun est décrit par un fichier de données : des ports typés, des paramètres
// et un comportement. Ajouter un appareil ne demande donc pas de code. »
// Description d'un port (même section) : « connecteur, sens (entrée, sortie, bidirectionnel),
// nature du signal [...], symétrie, niveau nominal et maximal, impédance, sensibilité ou puissance
// selon le cas ».
//
// PRD, section 6, « Valeurs de référence » : une valeur sans source officielle (sensibilité d'un
// micro générique, par exemple) est une hypothèse du simulateur. Chaque hypothèse est déclarée
// dans « assumptions », avec le chemin du champ concerné et une note reprise dans le Mémo.
//
// Les types du domaine vivent dans le moteur : les schémas de ce fichier décrivent exactement
// PortDef, ParamDef et EquipmentDef, ce que la compilation vérifie (voir EngineConformity).
import {
  CONNECTOR_GENDERS,
  CONNECTORS,
  EQUIPMENT_FAMILIES,
  LEVEL_UNITS,
  PORT_DIRECTIONS,
  SENSITIVITY_UNITS,
  SIGNAL_KINDS,
} from '@labo-sono/engine';
import type {
  Assumption,
  EquipmentDef,
  Level,
  ParamDef,
  PortDef,
  Sensitivity,
} from '@labo-sono/engine';
import { z } from 'zod';
import equipmentJson from '../data/equipment.json';
import { kebabIdSchema, textSchema } from './common';
import type { Expect, SameType } from './common';
import { parseCollection } from './parse';

const levelSchema = z.strictObject({
  value: z.number(),
  unit: z.enum(LEVEL_UNITS),
}) satisfies z.ZodType<Level>;

const sensitivitySchema = z
  .strictObject({
    value: z.number(),
    unit: z.enum(SENSITIVITY_UNITS),
  })
  .refine((sensitivity) => sensitivity.unit !== 'mV/Pa' || sensitivity.value > 0, {
    // Le niveau de sortie d'un micro se calcule par un logarithme de sa sensibilité.
    error: 'Sensibilité invalide : une valeur en mV/Pa est strictement positive',
    path: ['value'],
  }) satisfies z.ZodType<Sensitivity>;

export const portSchema = z.strictObject({
  // Identifiant unique dans l'équipement.
  id: kebabIdSchema,
  label: textSchema,
  connector: z.enum(CONNECTORS),
  gender: z.enum(CONNECTOR_GENDERS).optional(),
  direction: z.enum(PORT_DIRECTIONS),
  signal: z.enum(SIGNAL_KINDS),
  // Symétrie.
  balanced: z.boolean().optional(),
  nominalLevel: levelSchema.optional(),
  maxLevel: levelSchema.optional(),
  impedanceOhm: z.number().positive().optional(),
  sensitivity: sensitivitySchema.optional(),
  powerW: z.number().positive().optional(),
}) satisfies z.ZodType<PortDef>;

// Paramètre réglable. Le moteur le décrit par un seul type, quel que soit son genre : les règles
// qui lient le genre aux autres champs sont vérifiées ici.
const NUMBER_ONLY_FIELDS = ['min', 'max', 'step', 'unit'] as const;

const paramSchema = z
  .strictObject({
    // Identifiant unique dans l'équipement.
    id: kebabIdSchema,
    label: textSchema,
    kind: z.enum(['boolean', 'number', 'enum']),
    default: z.union([z.boolean(), z.number(), z.string()]),
    // Bornes, pas et unité : pour le genre « number ».
    min: z.number().optional(),
    max: z.number().optional(),
    step: z.number().positive().optional(),
    unit: textSchema.optional(),
    // Choix possibles : pour le genre « enum ».
    options: z.array(z.strictObject({ value: textSchema, label: textSchema })).optional(),
  })
  .superRefine((param, ctx) => {
    const { kind, min, max, options } = param;
    const defaultType = kind === 'enum' ? 'string' : kind;
    if (typeof param.default !== defaultType) {
      ctx.addIssue({
        code: 'custom',
        message: `Valeur par défaut invalide pour un paramètre de genre « ${kind} »`,
        path: ['default'],
      });
    }
    if (kind !== 'number') {
      for (const field of NUMBER_ONLY_FIELDS) {
        if (param[field] !== undefined) {
          ctx.addIssue({
            code: 'custom',
            message: 'Champ réservé aux paramètres de genre « number »',
            path: [field],
          });
        }
      }
    }
    if (kind !== 'enum' && options !== undefined) {
      ctx.addIssue({
        code: 'custom',
        message: 'Champ réservé aux paramètres de genre « enum »',
        path: ['options'],
      });
    }
    if (kind === 'number') {
      if (min !== undefined && max !== undefined && min > max) {
        ctx.addIssue({
          code: 'custom',
          message: 'Bornes invalides : le minimum dépasse le maximum',
          path: ['min'],
        });
      }
      if (
        typeof param.default === 'number' &&
        ((min !== undefined && param.default < min) || (max !== undefined && param.default > max))
      ) {
        ctx.addIssue({
          code: 'custom',
          message: 'Valeur par défaut hors des bornes',
          path: ['default'],
        });
      }
    }
    if (kind === 'enum') {
      const values = (options ?? []).map((option) => option.value);
      if (values.length === 0) {
        ctx.addIssue({
          code: 'custom',
          message: 'Un paramètre de genre « enum » a au moins un choix',
          path: ['options'],
        });
      } else if (typeof param.default === 'string' && !values.includes(param.default)) {
        ctx.addIssue({
          code: 'custom',
          message: `Valeur par défaut absente des choix : « ${param.default} »`,
          path: ['default'],
        });
      }
      values.forEach((value, index) => {
        if (values.indexOf(value) !== index) {
          ctx.addIssue({
            code: 'custom',
            message: `Choix en double : « ${value} »`,
            path: ['options', index, 'value'],
          });
        }
      });
    }
  }) satisfies z.ZodType<ParamDef>;

const assumptionSchema = z.strictObject({
  // Chemin du champ concerné : noms de champs séparés par des points, un port ou un paramètre
  // étant désigné par son identifiant. Exemple : « ports.out.sensitivity ».
  path: textSchema,
  // Explication en français, reprise dans le Mémo.
  note: textSchema,
}) satisfies z.ZodType<Assumption>;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

// Dit si un chemin d'hypothèse désigne un champ présent dans l'équipement. Dans un tableau (ports,
// paramètres), un segment du chemin désigne l'élément qui porte cet identifiant.
function pathExists(root: unknown, path: string): boolean {
  let current: unknown = root;
  for (const segment of path.split('.')) {
    if (Array.isArray(current)) {
      current = (current as unknown[]).find((item) => isRecord(item) && item.id === segment);
    } else if (isRecord(current) && Object.hasOwn(current, segment)) {
      current = current[segment];
    } else {
      return false;
    }
    if (current === undefined) {
      return false;
    }
  }
  return true;
}

export const equipmentSchema = z
  .strictObject({
    id: kebabIdSchema,
    family: z.enum(EQUIPMENT_FAMILIES),
    // Libellé français, sans nom de marque.
    label: textSchema,
    description: textSchema.optional(),
    ports: z.array(portSchema),
    params: z.array(paramSchema),
    // Clé du comportement que le moteur applique à cet équipement (lots suivants).
    behavior: textSchema,
    assumptions: z.array(assumptionSchema),
  })
  .superRefine((item, ctx) => {
    // Identifiants uniques : ports entre eux, paramètres entre eux, hypothèses entre elles.
    const uniqueLists = [
      { list: 'ports', field: 'id', values: item.ports.map((port) => port.id) },
      { list: 'params', field: 'id', values: item.params.map((param) => param.id) },
      { list: 'assumptions', field: 'path', values: item.assumptions.map((entry) => entry.path) },
    ];
    for (const { list, field, values } of uniqueLists) {
      values.forEach((value, index) => {
        if (values.indexOf(value) !== index) {
          ctx.addIssue({
            code: 'custom',
            message: `Valeur en double : « ${value} »`,
            path: [list, index, field],
          });
        }
      });
    }
    // Une hypothèse porte sur un champ qui existe.
    item.assumptions.forEach((assumption, index) => {
      if (!pathExists(item, assumption.path)) {
        ctx.addIssue({
          code: 'custom',
          message: `Chemin d'hypothèse sans objet : « ${assumption.path} » ne désigne aucun champ de l'équipement`,
          path: ['assumptions', index, 'path'],
        });
      }
    });
  }) satisfies z.ZodType<EquipmentDef>;

// Preuve de conformité aux types du moteur, dans les deux sens : ces lignes ne compilent que si
// chaque schéma produit exactement le type du moteur, ni plus large ni plus étroit.
export type EngineConformity = [
  Expect<SameType<z.infer<typeof portSchema>, PortDef>>,
  Expect<SameType<z.infer<typeof paramSchema>, ParamDef>>,
  Expect<SameType<z.infer<typeof equipmentSchema>, EquipmentDef>>,
];

export const equipment: readonly EquipmentDef[] = parseCollection(
  equipmentSchema,
  equipmentJson,
  'data/equipment.json',
  (entry) => entry.id,
);
