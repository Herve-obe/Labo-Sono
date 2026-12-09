# Avancement de la V1

Mis à jour par le chef de projet à chaque étape. États possibles : à faire, en cours, livré (en attente de validation), validé.

## Vue d'ensemble

| Lot                 | Contenu (PRD, section 11)                                                                       | Branche             | État                             |
| ------------------- | ----------------------------------------------------------------------------------------------- | ------------------- | -------------------------------- |
| L0 Socle            | Dépôt, intégration continue, PWA vide déployée, schémas de données                              | `lot/L0-socle`      | livré (en attente de validation) |
| L1 Moteur de signal | Graphe, ports typés, câbles, propagation des niveaux, défauts électriques                       | `lot/L1-moteur`     | à faire                          |
| L2 Plateau          | Vue Plateau, palette, câblage à la souris, sondes, annuler, export et import                    | `lot/L2-plateau`    | à faire                          |
| L3 Console A1       | Moteur de mixage commun et surface petite analogique                                            | `lot/L3-console-a1` | à faire                          |
| L4 Console N1       | Patch logiciel, couches, tranche sélectionnée, scènes, stagebox, synchronisation                | `lot/L4-console-n1` | à faire                          |
| L5 Diffusion        | Processeur, amplis, enceintes, SPL, charge, larsen simplifié                                    | `lot/L5-diffusion`  | à faire                          |
| L6 Exercices        | Générateur, pannes, exigences, correction, 5 niveaux, 2 modules, exercices guidés, bacs à sable | `lot/L6-exercices`  | à faire                          |
| L7 Examen           | Portage du mode examen du Labo Réseau Audio                                                     | `lot/L7-examen`     | à faire                          |
| L8 Finition         | Mémo, accessibilité, performances, test avec 3 à 5 étudiants                                    | `lot/L8-finition`   | à faire                          |

## L0 Socle

**Critère d'acceptation du PRD** : un commit déploie le site ; l'application s'installe et s'ouvre hors ligne.

| #   | Tâche                                                                                                  | Agent                              | État |
| --- | ------------------------------------------------------------------------------------------------------ | ---------------------------------- | ---- |
| 1   | `CLAUDE.md`, `docs/DECISIONS.md`, `docs/PROGRESS.md`, six définitions dans `.claude/agents/`           | chef-de-projet                     | fait |
| 2   | Tests d'acceptation écrits avant le code (Vitest et Playwright)                                        | testeur                            | fait |
| 3   | Dépôt en trois paquets, TypeScript strict, contrôle de style, scripts                                  | chef-de-projet                     | fait |
| 4   | Squelette du moteur : types du domaine, protocole de messages, appel depuis un Web Worker              | moteur                             | fait |
| 5   | Schémas Zod et données de référence (PRD, sections 3, 5, 6 et 7)                                       | contenu                            | fait |
| 6   | PWA vide : cinq vues, thème, résolution minimale, manifeste, icône, service worker, polices embarquées | interface                          | fait |
| 7   | Intégration continue GitHub Actions                                                                    | chef-de-projet                     | fait |
| 8   | Déploiement automatique sur GitHub Pages, avec aperçu par branche                                      | chef-de-projet                     | fait |
| 9   | Relecture de la branche entière, puis corrections                                                      | relecteur                          | fait |
| 10  | Tests des réserves du relecteur, puis corrections (script de publication, verrous, interface)          | testeur, interface, chef-de-projet | fait |

**Reste à faire par Hervé** : activer GitHub Pages (`docs/DEPLOIEMENT.md`), tester l'aperçu, valider le lot.

**Reporté aux lots suivants** : voir les points ouverts O-6 à O-9 et la décision D-012 dans `docs/DECISIONS.md`.
