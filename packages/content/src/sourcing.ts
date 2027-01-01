// Provenance des valeurs chiffrées d'un équipement ou d'un profil de source (règle D-012). Les
// contrôles communs aux hypothèses (champ désigné présent, chemin cité une seule fois) servent
// aussi aux câbles (cables.ts).
//
// PRD, section 6, « Valeurs de référence » : le moteur et le Mémo n'utilisent que des valeurs
// tirées de textes officiels ; toute autre valeur est une hypothèse du simulateur, signalée comme
// telle. Contrat du lot L1, partie 3, partie 7 (points 14 à 16 et 26) et partie 8 (points 33, 34,
// 51 et 52 ; décision D-036) : toute valeur chiffrée technique est soit couverte par une entrée de
// « assumptions », soit rattachée par « references » à une valeur de référence du PRD. Une donnée
// qui porte une valeur sans l'un ni l'autre est refusée.
//
// Écriture d'un chemin : une suite de clés séparées par des points. Les ports et les paramètres se
// désignent par leur identifiant (« ports.out.sensitivity »), les autres tableaux par leur rang
// (« paths.0.stages.1.ratio »).
//
// Une hypothèse couvre le champ qu'elle désigne et tout ce qui se trouve sous lui, mais elle ne
// désigne jamais un groupe entier : chaque donnée fixe la portée minimale de ses chemins (dans un
// équipement : un port, un paramètre, un étage ou un générateur).
//
// Un rattachement désigne une valeur feuille, jamais un groupe. Il nomme la grandeur visée dans la
// valeur de référence (« quantity ») : la valeur rattachée lui est égale, avec son unité, et le
// chemin du rattachement finit par l'un des champs que cette grandeur admet (« fields »). Un niveau
// nominal de 17 dBu ne se rattache donc pas à « +4 dBu », et un niveau maximal de +4 dBu ne se
// rattache pas au niveau nominal d'une ligne professionnelle (contrat du lot L2, partie 3, point 6,
// et partie 8, points 15 et 19).
import type { Assumption, ValueReference } from '@labo-sono/engine';
import { z } from 'zod';
import { kebabIdSchema, textSchema } from './common';
import type { Expect, SameType } from './common';
import { quantityKeySchema, referenceValues } from './reference-values';

export const assumptionSchema = z.strictObject({
  // Chemin du champ concerné. Exemple : « ports.out.sensitivity ».
  path: textSchema,
  // Explication en français, reprise dans le Mémo.
  note: textSchema,
}) satisfies z.ZodType<Assumption>;

export const valueReferenceSchema = z.strictObject({
  // Chemin de la valeur feuille concernée, écrit comme celui d'une hypothèse.
  path: textSchema,
  // Identifiant d'une entrée de data/reference-values.json.
  referenceValue: kebabIdSchema,
  // Clé de la grandeur visée dans cette valeur de référence. Obligatoire pour une valeur chiffrée,
  // refusée pour un champ sans nombre : c'est checkSourcing qui en juge, d'après le champ désigné.
  quantity: quantityKeySchema.optional(),
}) satisfies z.ZodType<ValueReference>;

// Preuve de conformité aux types du moteur, dans les deux sens (voir equipment.ts).
export type EngineConformity = [
  Expect<SameType<z.infer<typeof assumptionSchema>, Assumption>>,
  Expect<SameType<z.infer<typeof valueReferenceSchema>, ValueReference>>,
];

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

// Grandeur : un nombre et son unité, écrite comme dans data/reference-values.json.
export interface Quantity {
  value: number;
  unit: string;
}

// Valeur chiffrée soumise à la règle.
export interface SourcedValue {
  // Chemin de la valeur feuille, écrit comme dans « assumptions » et « references ». La feuille
  // d'un niveau ou d'une sensibilité est l'objet entier, valeur et unité :
  // « ports.out.nominalLevel ».
  path: string;
  // Emplacement où signaler son défaut de provenance.
  at: PropertyKey[];
  // Ce que la valeur vaut, avec son unité : c'est ce qui se compare à une grandeur d'une valeur de
  // référence. Absente : la valeur n'a pas d'unité et ne se rattache à aucune valeur de référence
  // (rapport d'un transformateur).
  quantity?: Quantity;
}

// Champ sans nombre qui peut se rattacher à une valeur de référence, et à celle-là seulement.
// Exemple : l'alimentation fantôme fournie par un équipement, rattachée à « phantom-power ». Un
// tel rattachement ne nomme pas de grandeur.
export interface AttachableField {
  pattern: RegExp;
  referenceValue: string;
}

// Règles de provenance d'un genre de donnée (équipement, profil de source).
export interface SourcingRules {
  // Nom de la donnée dans les messages : « de l'équipement », « du profil ».
  what: string;
  // Valeurs soumises de la donnée contrôlée.
  values: SourcedValue[];
  // Vrai : une valeur soumise sans hypothèse ni rattachement fait refuser la donnée. Faux pour une
  // donnée de test (cas de référence), dispensée de la règle ; ce qu'elle déclare reste contrôlé.
  required: boolean;
  // Portée minimale d'un chemin d'hypothèse : « pattern » reconnaît les chemins admis, « hint »
  // les décrit dans le message de refus. Absente : tout chemin qui désigne un champ est admis.
  assumptionScope?: { pattern: RegExp; hint: string };
  // Champs sans nombre qui peuvent se rattacher à une valeur de référence.
  attachableFields?: AttachableField[];
}

interface Sourced {
  assumptions: Assumption[];
  references?: ValueReference[] | undefined;
}

// Nombre écrit à la française, pour les messages.
function formatNumber(value: number): string {
  return String(value).replace('.', ',');
}

function formatQuantity(quantity: Quantity): string {
  return `${formatNumber(quantity.value)} ${quantity.unit}`;
}

// Contrôle la provenance des valeurs chiffrées d'une donnée :
//  - chaque hypothèse et chaque rattachement désigne un champ qui existe, une seule fois ;
//  - chaque hypothèse descend au moins jusqu'à la portée minimale de la donnée ;
//  - chaque rattachement cite une valeur de référence qui existe et désigne une valeur feuille ;
//    pour une valeur chiffrée, il nomme une grandeur de cette valeur de référence, égale en valeur
//    et en unité, qui admet la fin de son chemin ; pour un champ sans nombre, il n'en nomme pas ;
//  - chaque valeur soumise est couverte par une hypothèse ou par un rattachement, pas par les deux.
export function checkSourcing(item: Sourced, rules: SourcingRules, ctx: z.RefinementCtx): void {
  const { what, values } = rules;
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

  // Portée d'une hypothèse (contrat du lot L1, partie 8, points 34 et 52) : un chemin de groupe
  // fait refuser la donnée, même si chaque valeur est déjà couverte par un chemin plus fin.
  const scope = rules.assumptionScope;
  if (scope !== undefined) {
    item.assumptions.forEach((assumption, index) => {
      if (pathExists(item, assumption.path) && !scope.pattern.test(assumption.path)) {
        ctx.addIssue({
          code: 'custom',
          message: `Chemin d'hypothèse refusé : « ${assumption.path} » ne descend pas jusqu'à ${scope.hint}`,
          path: ['assumptions', index, 'path'],
        });
      }
    });
  }

  // Rattachements (contrat du lot L1, partie 8, points 33 et 51 ; contrat du lot L2, partie 8,
  // points 15 et 19).
  references.forEach((reference, index) => {
    const entry = referenceValues.find((candidate) => candidate.id === reference.referenceValue);
    if (entry === undefined) {
      ctx.addIssue({
        code: 'custom',
        message: `Valeur de référence inconnue : « ${reference.referenceValue} »`,
        path: ['references', index, 'referenceValue'],
      });
    }
    if (!pathExists(item, reference.path)) {
      // Déjà signalé plus haut.
      return;
    }
    const refuse = (reason: string, key: 'path' | 'referenceValue' | 'quantity'): void => {
      ctx.addIssue({
        code: 'custom',
        message: `Rattachement refusé : « ${reference.path} » ${reason}`,
        path: ['references', index, key],
      });
    };
    const value = values.find((candidate) => candidate.path === reference.path);
    if (value === undefined) {
      // Champ sans nombre : il se rattache à sa valeur de référence, sans nommer de grandeur.
      const field = (rules.attachableFields ?? []).find((candidate) =>
        candidate.pattern.test(reference.path),
      );
      if (field === undefined) {
        refuse('ne désigne pas une valeur feuille ; un groupe ne se rattache pas', 'path');
        return;
      }
      if (field.referenceValue !== reference.referenceValue) {
        refuse(
          `se rattache à « ${field.referenceValue} », pas à « ${reference.referenceValue} »`,
          'referenceValue',
        );
      }
      if (reference.quantity !== undefined) {
        refuse('ne porte pas de nombre : il ne nomme pas de grandeur (quantity)', 'quantity');
      }
      return;
    }
    const quantity = value.quantity;
    if (quantity === undefined) {
      refuse("n'a pas d'unité et ne se rattache à aucune valeur de référence", 'path');
      return;
    }
    if (reference.quantity === undefined) {
      refuse(
        'porte une valeur chiffrée : la grandeur visée doit être nommée (quantity)',
        'quantity',
      );
      return;
    }
    if (entry === undefined) {
      return;
    }
    const target = entry.quantities.find((candidate) => candidate.key === reference.quantity);
    if (target === undefined) {
      const known = entry.quantities.map((candidate) => candidate.key).join(', ');
      refuse(
        `nomme la grandeur « ${reference.quantity} », inconnue de « ${entry.id} » (${known === '' ? 'aucune grandeur chiffrée' : known})`,
        'quantity',
      );
      return;
    }
    if (target.value !== quantity.value || target.unit !== quantity.unit) {
      refuse(
        `vaut ${formatQuantity(quantity)}, alors que la grandeur « ${target.key} » de « ${entry.id} » vaut ${formatQuantity(target)}`,
        'quantity',
      );
    }
    // Le champ doit convenir à la grandeur : le chemin finit par l'une des fins de chemin qu'elle
    // admet. Une grandeur sans « fields » n'admet aucun rattachement chiffré.
    const fields = target.fields ?? [];
    const admitted = fields.some(
      (field) => reference.path === field || reference.path.endsWith(`.${field}`),
    );
    if (!admitted) {
      refuse(
        fields.length === 0
          ? `ne se rattache pas à la grandeur « ${target.key} » de « ${entry.id} », qui n'admet aucun rattachement chiffré`
          : `ne se rattache pas à la grandeur « ${target.key} » de « ${entry.id} », qui n'admet que : ${fields.join(', ')}`,
        'path',
      );
    }
  });

  // Couverture : une hypothèse couvre ce qui se trouve sous elle ; un rattachement désigne la
  // valeur elle-même.
  for (const value of values) {
    const assumed = item.assumptions.some((entry) => covers(entry.path, value.path));
    const referenced = references.some((entry) => entry.path === value.path);
    if (rules.required && !assumed && !referenced) {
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
