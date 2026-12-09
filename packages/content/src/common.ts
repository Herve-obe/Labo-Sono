// Briques communes aux schémas du paquet.
import { z } from 'zod';

// Texte destiné à l'utilisateur ou clé de comportement : jamais vide, sans espace au début ni à la
// fin.
export const textSchema = z.string().refine((value) => value !== '' && value === value.trim(), {
  error: 'Texte vide, ou qui commence ou finit par une espace',
});

// Identifiant en kebab-case : minuscules et chiffres, séparés par des tirets. Il ne contient donc
// jamais de point, ce qui permet d'écrire des chemins comme « ports.line-in.sensitivity ».
export const kebabIdSchema = z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, {
  error: 'Identifiant invalide : minuscules, chiffres et tirets attendus (kebab-case)',
});

// Les 5 niveaux d'exercice (PRD, section 7).
export const levelNumberSchema = z.literal([1, 2, 3, 4, 5]);

// Preuve de conformité à la compilation : « Expect<SameType<A, B>> » ne compile que si A est
// affectable à B, B à A, et si les deux ont les mêmes champs. La comparaison des champs compte : un
// champ facultatif oublié d'un côté n'empêche pas l'affectation. Sert à vérifier qu'un schéma
// décrit exactement un type du moteur. La comparaison des champs porte sur le premier niveau : un
// type imbriqué qui a des champs facultatifs se vérifie par sa propre ligne.
export type SameType<A, B> = [A, keyof A] extends [B, keyof B]
  ? [B, keyof B] extends [A, keyof A]
    ? true
    : false
  : false;
export type Expect<T extends true> = T;
