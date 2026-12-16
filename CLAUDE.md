# Labo Sono : guide de travail

Ce fichier est lu par tous les agents avant d'agir. Il résume le PRD ; il ne le remplace pas.

## Règle absolue

**Aucune décision contraire au PRD sans l'accord d'Hervé.** Si un point du PRD est ambigu, contradictoire ou irréalisable, on pose la question à Hervé au lieu de deviner. Toute décision technique est consignée dans `docs/DECISIONS.md`.

## Sources de vérité

| Fichier                                 | Rôle                                                                                                                                                                                               |
| --------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `docs/PRD.md` (v1.0, gelé)              | Seule source de vérité fonctionnelle. Ne jamais le modifier.                                                                                                                                       |
| `docs/reference/labo-reseau-audio.html` | Référence pour le mode examen, les 5 niveaux, la correction par exigences et le style d'interface. On s'en inspire ; on ne copie pas de code tel quel sans le dire à Hervé. Ne jamais le modifier. |
| `docs/reference/analyse/`               | Synthèses de lecture de la référence (4 parties). À lire avant d'ouvrir le fichier HTML, qui pèse 4054 lignes.                                                                                     |
| `docs/DECISIONS.md`                     | Journal daté des décisions techniques.                                                                                                                                                             |
| `docs/lots/`                            | Contrat de chaque lot (exports, identifiants de test, formes de données), écrit avant les tests.                                                                                                   |
| `docs/DEPLOIEMENT.md`                   | Fonctionnement du déploiement et réglage GitHub Pages à faire par Hervé, clic par clic.                                                                                                            |
| `docs/PROGRESS.md`                      | État de chaque lot et découpage en tâches.                                                                                                                                                         |

## Résumé du PRD

Labo Sono est un simulateur pédagogique d'installation, de câblage, de routage et de réglages d'un système audio complet, du micro à l'enceinte. L'utilisateur part d'une demande (fiche technique, cahier des charges, panne signalée), agit sur des équipements simulés, et l'application vérifie le résultat critère par critère.

- **Public** : étudiants (BTS Audiovisuel Métiers du Son et autres), formateurs, autodidactes. Pas de compte ni de serveur en V1.
- **V1** : 2 modules (conférence et discours ; concert petite et moyenne jauge), 2 consoles génériques (A1 petite analogique, N1 numérique compacte).
- **Simulation** : par niveaux et par états, pas de traitement audio réel en V1. Niveau calculé à chaque point de la chaîne (dBu en analogique, dBFS en numérique).
- **Exercices** : 5 niveaux, générés par graine (même numéro, même exercice), correction déterministe par exigences, sans IA.
- **Mode examen** : repris du Labo Réseau Audio, sans serveur (code d'examen, chronomètre, rapport avec empreinte, dossier Rendus).
- **Forme** : web app progressive (PWA), installable, utilisable hors ligne. Ordinateur seul, fenêtre minimale de 1280 × 720 pixels CSS.
- **Cinq vues** : Plateau, Console, Racks, Exercices et examen, Mémo.
- **Lots** : L0 Socle, L1 Moteur, L2 Plateau, L3 Console A1, L4 Console N1, L5 Diffusion, L6 Exercices, L7 Examen, L8 Finition (PRD, section 11).

## Architecture

Dépôt pnpm en trois paquets, dans `packages/` :

| Paquet    | Contenu                                                                                                      | Règles                                                                                                               |
| --------- | ------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------- |
| `engine`  | Moteur de signal, générateur, correction                                                                     | TypeScript pur, déterministe, sans DOM, sans dépendance. Exécuté dans un Web Worker. Ni `Math.random` ni `Date.now`. |
| `content` | Fichiers JSON (équipements, câbles, gabarits, pannes, exercices guidés, valeurs de référence) et schémas Zod | Ajouter un appareil ne demande pas de code. Chaque fichier est validé par son schéma.                                |
| `app`     | Interface React 19, Vite, Zustand, SVG, PWA                                                                  | Envoie des actions au moteur et affiche l'état calculé. N'écrit jamais l'état calculé.                               |

Sens des dépendances : `app` dépend de `engine` et de `content` ; `content` n'importe de `engine` que des types et des listes de constantes (connecteurs, natures de signal, etc.) ; `engine` n'importe rien. Les types du domaine vivent dans `engine` ; les schémas Zod de `content` doivent s'y conformer à la compilation. Ces règles sont verrouillées par `eslint.config.js` et par les `tsconfig.json`.

## Conventions

- **Langues** : interface en français ; code et identifiants en anglais ; commentaires en français.
- **Valeurs techniques** : uniquement celles du PRD ou des normes qu'il cite (section 6). Toute autre valeur est une **hypothèse du simulateur** : elle est marquée comme telle dans les données (liste `assumptions` de l'appareil : chemin du champ concerné et note ; voir D-012), dans le code (commentaire `HYPOTHÈSE DU SIMULATEUR`) et dans le Mémo.
- **Unités** : SI. Niveaux en dBu (0 dBu = 0,775 V eff.), dBV (0 dBV = 1 V eff.) et dBFS. Ligne pro à +4 dBu, ligne grand public à -10 dBV.
- **Marques** : aucun nom de marque, aucun logo, aucune reproduction d'interface réelle dans l'application (noms de menus, dispositions, couleurs propres à un fabricant). Seule exception, décidée par Hervé (D-018) : les noms de connecteurs « speakON » et « etherCON », employés par le PRD, sont gardés tels quels.
- **Identité visuelle** : palette et polices du Labo Réseau Audio (accord d'Hervé du 09/12/2026). Polices embarquées, aucune requête vers l'extérieur.
- **Accessibilité** : information jamais portée par la seule couleur, navigation au clavier, animations réductibles, thèmes clair et sombre.
- **Texte** : pas d'émojis ni de tirets cadratins dans l'interface et la documentation.
- **TypeScript** : mode strict, pas de `any`, pas de `@ts-ignore`.
- **Tests** : le testeur écrit les tests d'acceptation avant le code. On ne désactive jamais un test pour obtenir le vert.

## Commandes

Toutes se lancent à la racine du dépôt.

| Commande             | Effet                                                                        |
| -------------------- | ---------------------------------------------------------------------------- |
| `pnpm install`       | Installe les dépendances                                                     |
| `pnpm dev`           | Lance l'application en développement                                         |
| `pnpm build`         | Construit le site complet (`packages/app/dist`) : PWA et version locale      |
| `pnpm build:local`   | Construit la version locale seule (`packages/app/local/dist/labo-sono.html`) |
| `pnpm preview`       | Sert la version construite sur le port 4173                                  |
| `pnpm typecheck`     | Vérifie les types des trois paquets                                          |
| `pnpm lint`          | Contrôle le style (ESLint) et la mise en forme (Prettier)                    |
| `pnpm format`        | Remet en forme les fichiers                                                  |
| `pnpm test`          | Tests unitaires Vitest (moteur, contenu)                                     |
| `pnpm e2e`           | Parcours Playwright et captures à 1280 × 720 et 1920 × 1080                  |
| `pnpm cases:l1`      | Régénère le cahier des 50 cas du lot L1 (`docs/lots/`)                       |
| `pnpm cases:content` | Régénère les 50 cas calculables du paquet de contenu                         |
| `pnpm check`         | Enchaîne types, style, tests unitaires et parcours                           |

## Définition de « terminé »

Une tâche ou un lot est terminé quand :

1. `pnpm typecheck`, `pnpm lint` et `pnpm test` sont au vert ;
2. `pnpm e2e` est au vert et a produit les captures Playwright à 1280 × 720 et à 1920 × 1080 dans `docs/captures/<lot>/` ;
3. le relecteur, qui n'a pas écrit le code, a validé la fusion ;
4. `docs/PROGRESS.md` et `docs/DECISIONS.md` sont à jour ;
5. pour un lot : Hervé a validé la version déployée.

## Équipe d'agents

Définitions dans `.claude/agents/` : `chef-de-projet`, `moteur`, `contenu`, `interface`, `testeur`, `relecteur`.

Déroulement d'un lot :

1. le chef de projet découpe le lot en tâches dans `docs/PROGRESS.md` ;
2. le testeur écrit les tests d'acceptation (ils échouent) ;
3. les agents `moteur`, `contenu` et `interface` écrivent le code, chacun dans son paquet ;
4. le relecteur relit la branche entière et rend ses réserves ; les auteurs corrigent ;
5. le chef de projet livre : résumé, écarts avec le PRD, procédure de test ; puis il s'arrête et attend la validation d'Hervé.

## Git

- Une branche par lot : `lot/L0-socle`, `lot/L1-moteur`, `lot/L2-plateau`, etc.
- Commits atomiques, messages en français, au format `type : description` (`docs`, `socle`, `moteur`, `contenu`, `interface`, `tests`, `ci`).
- Fusion dans `main` après validation du relecteur, puis d'Hervé.
- Hervé n'est pas développeur Git : toute action de sa part (compte, secret, réglage GitHub) lui est décrite pas à pas, clic par clic.

## Déploiement

GitHub Pages, par GitHub Actions (`.github/workflows/`). La branche `main` est publiée à la racine du site ; chaque branche de lot est publiée dans `apercu/<nom-de-branche>/` pour qu'Hervé la teste avant la fusion. Le site interdit l'indexation par les moteurs de recherche jusqu'à la V1 publique.
