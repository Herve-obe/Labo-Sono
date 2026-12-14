// Provenance des valeurs chiffrées d'un équipement ou d'un profil de source (règle D-012).
//
// PRD, section 6, « Valeurs de référence » : le moteur et le Mémo n'utilisent que des valeurs
// tirées de textes officiels ; toute autre valeur est une hypothèse du simulateur, signalée comme
// telle. Contrat du lot L1, partie 3 et partie 7 (points 14 à 16) : toute valeur chiffrée technique
// est soit couverte par une entrée de « assumptions », soit rattachée par « references » à une
// valeur de référence du PRD. Une donnée qui porte une valeur sans l'un ni l'autre est refusée.
//
// Écriture d'un chemin : une suite de clés séparées par des points. Les ports et les paramètres se
// désignent par leur identifiant (« ports.out.sensitivity »), les autres tableaux par leur rang
// (« paths.0.stages.1.ratio »). Un chemin couvre tout ce qui se trouve sous lui.
import type { Assumption, ValueReference } from '@labo-sono/engine';
import { z } from 'zod';
import { kebabIdSchema, textSchema } from './common';
import { referenceValues } from './reference-values';

export const assumptionSchema = z.strictObject({
  // Chemin du champ concerné. Exemple : « ports.out.sensitivity ».
  path: textSchema,
  // Explication en français, reprise dans le Mémo.
  note: textSchema,
}) satisfies z.ZodType<Assumption>;

export const valueReferenceSchema = z.strictObject({
  // Chemin du champ concerné, écrit comme celui d'une hypothèse.
  path: textSchema,
  // Identifiant d'une entrée de data/reference-values.json.
  referenceValue: kebabIdSchema,
}) satisfies z.ZodType<ValueReference>;

// Tableaux de premier niveau dont les éléments se désignent par leur identifiant.
const ID_KEYED_LISTS = ['ports', 'params'];

// Rang dans un tableau : un entier écrit sans zéro de tête.
const RANK = /^(?:0|[1-9]\d*)$/;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

// Dit si un chemin désigne un champ présent dans la donnée.
export function pathExists(root: unknown, path: string): boolean {
  let current: unknown = root;
  const segments = path.split('.');
  for (const [depth, segment] of segments.entries()) {
    if (Array.isArray(current)) {
      const items = current as unknown[];
      const listKey = depth === 1 ? segments[0] : undefined;
      if (listKey !== undefined && ID_KEYED_LISTS.includes(listKey)) {
        current = items.find((item) => isRecord(item) && item.id === segment);
      } else if (RANK.test(segment)) {
        current = items[Number(segment)];
      } else {
        return false;
      }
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

// Un chemin couvre le champ qu'il désigne et tout ce qui se trouve sous lui.
function covers(path: string, target: string): boolean {
  return target === path || target.startsWith(`${path}.`);
}

// Valeur chiffrée soumise à la règle : son chemin, écrit comme dans « assumptions », et
// l'emplacement où signaler son défaut de provenance.
export interface SourcedValue {
  path: string;
  at: PropertyKey[];
}

interface Sourced {
  assumptions: Assumption[];
  references?: ValueReference[] | undefined;
}

// Contrôle la provenance des valeurs chiffrées d'une donnée :
//  - chaque hypothèse et chaque rattachement désigne un champ qui existe, une seule fois ;
//  - chaque rattachement cite une valeur de référence qui existe ;
//  - chaque valeur soumise est couverte par une hypothèse ou par un rattachement, pas par les deux.
// « what » nomme la donnée dans les messages : « de l'équipement », « du profil ».
export function checkSourcing(
  item: Sourced,
  values: SourcedValue[],
  what: string,
  ctx: z.RefinementCtx,
): void {
  const references = item.references ?? [];
  const lists = [
    { list: 'assumptions', label: "Chemin d'hypothèse", entries: item.assumptions },
    { list: 'references', label: 'Chemin de rattachement', entries: references },
  ];
  for (const { list, label, entries } of lists) {
    const paths = entries.map((entry) => entry.path);
    paths.forEach((path, index) => {
      if (paths.indexOf(path) !== index) {
        ctx.addIssue({
          code: 'custom',
          message: `Valeur en double : « ${path} »`,
          path: [list, index, 'path'],
        });
      }
      if (!pathExists(item, path)) {
        ctx.addIssue({
          code: 'custom',
          message: `${label} sans objet : « ${path} » ne désigne aucun champ ${what}`,
          path: [list, index, 'path'],
        });
      }
    });
  }
  references.forEach((reference, index) => {
    if (!referenceValues.some((entry) => entry.id === reference.referenceValue)) {
      ctx.addIssue({
        code: 'custom',
        message: `Valeur de référence inconnue : « ${reference.referenceValue} »`,
        path: ['references', index, 'referenceValue'],
      });
    }
  });
  for (const value of values) {
    const assumed = item.assumptions.some((entry) => covers(entry.path, value.path));
    const referenced = references.some((entry) => covers(entry.path, value.path));
    if (!assumed && !referenced) {
      ctx.addIssue({
        code: 'custom',
        message: `Valeur chiffrée sans provenance : « ${value.path} » n'est couverte ni par une hypothèse (assumptions) ni par une valeur de référence (references)`,
        path: value.at,
      });
    }
    if (assumed && referenced) {
      ctx.addIssue({
        code: 'custom',
        message: `Provenance contradictoire : « ${value.path} » est à la fois une hypothèse et une valeur de référence`,
        path: value.at,
      });
    }
  }
}
