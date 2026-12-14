// Validation des données par leur schéma, avec des erreurs lisibles et en français.
//
// PRD, section 10 : le contenu est fait de « fichiers JSON validés par schéma (Zod) ». Une donnée
// fausse arrête le chargement, avec une ligne par problème qui dit où il se trouve.
import { z } from 'zod';
import { fr } from 'zod/locales';

// Messages de Zod en français : ils sont lus par la personne qui écrit un fichier de données. Le
// réglage est global à Zod.
//
// Il est fait ici, et non dans un fichier à part, pour une raison précise : un outil de
// construction peut retirer un fichier dont aucune valeur exportée ne sert, et un fichier qui ne
// ferait que ce réglage disparaîtrait alors (les messages repasseraient en anglais). Ce fichier-ci
// est utilisé par chaque fichier de schéma, qui y prend parseCollection : le réglage est donc
// toujours fait avant la première validation. Pour la même raison, le package.json du paquet ne
// déclare pas « sideEffects: false ».
z.config(fr());

// Erreur de contenu : une ligne par problème, de la forme « <source> : <chemin> : <message> ».
export class ContentError extends Error {
  readonly issues: string[];

  constructor(source: string, issues: string[]) {
    super(`Contenu invalide dans ${source} :\n${issues.join('\n')}`);
    this.name = 'ContentError';
    this.issues = issues;
  }
}

// Chemin d'un champ : « source.name », « quantities[1].value ». La racine des données, qui n'a
// pas de nom, s'écrit « (racine) ».
function formatPath(path: readonly PropertyKey[]): string {
  if (path.length === 0) {
    return '(racine)';
  }
  return path
    .map((segment, index) => {
      if (typeof segment === 'number') {
        return `[${segment}]`;
      }
      return index === 0 ? String(segment) : `.${String(segment)}`;
    })
    .join('');
}

// Valide des données avec un schéma. Rend les données typées, ou lève ContentError.
// « source » nomme l'origine des données dans les messages, par exemple « data/faults.json ».
export function parseContent<T>(schema: z.ZodType<T>, data: unknown, source: string): T {
  const result = schema.safeParse(data);
  if (result.success) {
    return result.data;
  }
  throw new ContentError(
    source,
    result.error.issues.map((issue) => `${source} : ${formatPath(issue.path)} : ${issue.message}`),
  );
}

// Gèle un objet et tout ce qu'il contient : une donnée de contenu ne se modifie pas en cours
// d'exécution. Une écriture par erreur lève une exception au lieu de fausser toute l'application.
export function deepFreeze<T>(value: T): T {
  if (typeof value === 'object' && value !== null && !Object.isFrozen(value)) {
    Object.freeze(value);
    for (const item of Object.values(value) as unknown[]) {
      deepFreeze(item);
    }
  }
  return value;
}

// Valide un objet de données et le gèle. Rend l'objet typé, en lecture seule, ou lève
// ContentError.
export function parseFrozen<T>(schema: z.ZodType<T>, data: unknown, source: string): T {
  return deepFreeze(parseContent(schema, data, source));
}

// Valide une collection : un tableau dont chaque entrée suit le schéma et porte une clé unique
// (son identifiant). Rend un tableau en lecture seule.
export function parseCollection<T>(
  schema: z.ZodType<T>,
  data: unknown,
  source: string,
  keyOf: (entry: T) => string | number,
): readonly T[] {
  const collectionSchema = z.array(schema).superRefine((entries, ctx) => {
    const seen = new Set<string | number>();
    entries.forEach((entry, index) => {
      const key = keyOf(entry);
      if (seen.has(key)) {
        ctx.addIssue({
          code: 'custom',
          message: `Identifiant en double : « ${key} »`,
          path: [index],
        });
      }
      seen.add(key);
    });
  });
  return deepFreeze(parseContent(collectionSchema, data, source));
}
