# Avancement de la V1

Mis à jour par le chef de projet à chaque étape. États possibles : à faire, en cours, livré (en attente de validation), validé.

## Vue d'ensemble

| Lot                 | Contenu (PRD, section 11)                                                                       | Branche             | État                       |
| ------------------- | ----------------------------------------------------------------------------------------------- | ------------------- | -------------------------- |
| L0 Socle            | Dépôt, intégration continue, PWA vide déployée, schémas de données                              | `lot/L0-socle`      | validé                     |
| L1 Moteur de signal | Graphe, ports typés, câbles, propagation des niveaux, défauts électriques                       | `lot/L1-moteur`     | validé                     |
| L2 Plateau          | Vue Plateau, palette, câblage à la souris, sondes, annuler, export et import                    | `lot/L2-plateau`    | livré, validation attendue |
| L3 Console A1       | Moteur de mixage commun et surface petite analogique                                            | `lot/L3-console-a1` | à faire                    |
| L4 Console N1       | Patch logiciel, couches, tranche sélectionnée, scènes, stagebox, synchronisation                | `lot/L4-console-n1` | à faire                    |
| L5 Diffusion        | Processeur, amplis, enceintes, SPL, charge, larsen simplifié                                    | `lot/L5-diffusion`  | à faire                    |
| L6 Exercices        | Générateur, pannes, exigences, correction, 5 niveaux, 2 modules, exercices guidés, bacs à sable | `lot/L6-exercices`  | à faire                    |
| L7 Examen           | Portage du mode examen du Labo Réseau Audio                                                     | `lot/L7-examen`     | à faire                    |
| L8 Finition         | Mémo, accessibilité, performances, test avec 3 à 5 étudiants                                    | `lot/L8-finition`   | à faire                    |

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

**Validé par Hervé le 09/12/2026** (D-019) : GitHub Pages activé, lot fusionné dans `main`.

**Reporté aux lots suivants** : voir les points ouverts O-6 à O-9 et la décision D-012 dans `docs/DECISIONS.md`.

## L1 Moteur de signal

**Contenu du PRD (section 11)** : graphe, ports typés, câbles, propagation des niveaux, défauts électriques.

**Critère d'acceptation du PRD** : 50 cas calculés à la main retrouvés à 0,1 dB près.

**État** : validé par Hervé le 16/12/2026 (D-040), fusionné dans `main`. Les 50 cas du cahier sont retrouvés à 0,1 dB près, par les tests et dans le banc d'essai. 1405 tests unitaires et 404 parcours au vert. Trois passes de relecture (D-039). Les trois valeurs à confirmer le sont. Restent à trancher, au début du lot L2, les trois conséquences des valeurs validées (O-15).

### Périmètre

Dans le lot L1 (PRD, sections 4 et 6) :

- graphe de l'installation : appareils, ports, câbles, routage interne de chaque appareil décrit par des données ;
- règle de branchement : refus de ce qui est mécaniquement impossible, acceptation des erreurs électriques plausibles ;
- longueur des câbles pour la faisabilité, sans calcul de pertes ;
- propagation depuis chaque source : origine et chemin du signal, niveau crête et moyen, en dBu dans l'analogique et en dBFS dans le numérique (alignement : -18 dBFS correspond à 0 dBu, EBU R 68) ;
- niveau d'un micro à partir du niveau acoustique de la source et de la sensibilité (94 dB SPL = 1 Pa) ;
- état de chaque port : absent, correct, trop faible, saturation, coupure ;
- défauts électriques : niveau inadapté, impédance, 48 V absent ou dangereux, asymétrie sur une grande longueur, polarité inversée, deux sorties en parallèle.

Reporté aux lots qui le portent dans le PRD : moteur de mixage (L3), synchronisation numérique (L4), charge des amplis, SPL au point d'écoute et larsen (L5).

### Tâches

| #   | Tâche                                                                                                                                                                                                                                    | Agent                           | Critère d'acceptation                                                                                 | État                                                                                                                                     |
| --- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------- | ----------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | Contrat du lot (`docs/lots/L1-contrat.md`) : modèle de graphe, description d'un comportement par données, actions, état calculé                                                                                                          | chef-de-projet                  | Chaque agent peut travailler seul à partir du contrat                                                 | fait                                                                                                                                     |
| 2   | Cahier des 50 cas de référence (`docs/lots/L1-cas-de-reference.md`) : énoncé, étapes de calcul en unités SI, résultat attendu                                                                                                            | chef-de-projet, Hervé           | Hervé a validé les 50 cas avant l'écriture du code                                                    | fait, validé le 14/12/2026                                                                                                               |
| 3   | Tests d'acceptation écrits avant le code                                                                                                                                                                                                 | testeur                         | Les 50 cas à 0,1 dB près, règle de branchement, déterminisme, schémas ; tous en échec avant le code   | fait : 1405 tests unitaires et 404 parcours, dont les compléments écrits après les relectures                                            |
| 4   | Moteur : graphe, branchement, propagation, états, défauts électriques                                                                                                                                                                    | moteur                          | Tests de la tâche 3 au vert ; ni DOM, ni dépendance, ni hasard, ni horloge                            | fait, relu                                                                                                                               |
| 5   | Contenu : schémas enrichis (comportement, paramètres, profils de source), règle « valeur sourcée ou hypothèse », catalogue du lot                                                                                                        | contenu                         | Tout fichier validé par son schéma ; aucune valeur chiffrée sans source ni marque d'hypothèse (D-012) | fait, relu                                                                                                                               |
| 6   | Interface : protocole du Web Worker étendu, banc d'essai provisoire affichant les 50 cas (attendu, calculé, écart)                                                                                                                       | interface                       | Les 50 cas s'affichent au vert dans la version déployée ; captures à 1280 × 720 et 1920 × 1080        | fait, relu ; 50 cas sur 50 dans l'aperçu déployé                                                                                         |
| 7   | Relecture de la branche entière, puis corrections                                                                                                                                                                                        | relecteur                       | Fusion validée                                                                                        | fait : trois passes (moteur et contenu ; interface ; contrôle final), fusion validée sous réserve, réserves levées ou consignées (D-039) |
| 8   | Livraison : résumé, écarts avec le PRD, procédure de test                                                                                                                                                                                | chef-de-projet                  | Hervé valide la version déployée                                                                      | fait : livré le 14/12/2026, validé par Hervé le 16/12/2026                                                                               |
| 9   | Version locale : tests d'acceptation en `file://` (ouverture, moteur prêt, état « Version locale », aucune requête réseau)                                                                                                               | testeur                         | Tests en échec avant le code                                                                          | fait                                                                                                                                     |
| 10  | Version locale : construction `build:local` d'un fichier unique `labo-sono.html`, à partir de `docs/lots/essais/version-locale.patch`                                                                                                    | interface                       | Tests de la tâche 9 au vert ; la PWA est inchangée                                                    | fait, relu (fichier d'environ 0,75 Mo)                                                                                                   |
| 11  | Version locale : l'intégration continue construit le fichier et le publie sur le site GitHub Pages, avec un lien de téléchargement                                                                                                       | chef-de-projet                  | Le fichier se télécharge depuis le site et s'ouvre par double-clic                                    | fait : `pnpm build` produit le site complet (D-032) ; fichier téléchargé depuis l'aperçu et ouvert depuis le disque                      |
| 12  | Corrections après la première relecture : règle D-012 resserrée, champ `accepts`, bornes des paramètres, chemins internes, marques d'hypothèse, tests complétés (contrat, partie 8)                                                      | testeur, puis moteur et contenu | Tests écrits avant les corrections ; réserves levées par le relecteur                                 | fait                                                                                                                                     |
| 13  | Corrections après la deuxième relecture : parcours qui prouvent que le banc interroge le moteur, verdict à la tolérance, unité des conversions, origine des erreurs, bilan des échecs, captures reproductibles (contrat, points 44 à 61) | testeur, puis interface         | Parcours écrits avant les corrections ; réserves levées par le relecteur                              | fait                                                                                                                                     |

### Documents soumis à Hervé

| Document                                         | Contenu                                                                        | État                                                          |
| ------------------------------------------------ | ------------------------------------------------------------------------------ | ------------------------------------------------------------- |
| `docs/lots/L1-cas-de-reference.md`               | Les 50 cas : données, calcul pas à pas, résultat attendu                       | validé (D-028)                                                |
| `docs/lots/L1-hypotheses.md`                     | Valeurs génériques (trois plages par source) et sept questions                 | validé (D-028), sauf trois confirmations demandées (partie 7) |
| `docs/lots/L1-recherche-valeurs-officielles.md`  | Ce que fixent les textes officiels                                             | pour information                                              |
| `docs/lots/L1-recherche-niveaux-sources.md`      | Niveaux publiés des sources, micros et boîtes de direct                        | pour information                                              |
| `docs/lots/L1-recherche-modeles-de-reference.md` | Valeurs relevées sur les modèles désignés par Hervé (D-030) ; document interne | pour information                                              |

### Réponses d'Hervé au plan (10/12/2026)

Diffusion par GitHub seulement, avec une version locale (D-020, D-026) ; valeurs génériques proposées avec plusieurs plages (D-021) ; seuils tirés des documents officiels, le reste demandé précisément (D-022) ; pont diviseur calculé (D-023) ; câble USB ajouté (D-024) ; banc d'essai provisoire accepté (D-025).

## L2 Plateau

**Contenu du PRD (section 11)** : vue Plateau, palette, câblage à la souris, sondes, annuler, export et import.

**Critère d'acceptation du PRD** : une chaîne micro, DI, ampli, enceinte se câble à la souris en moins de 2 min.

**État** : valeurs validées par Hervé le 17/12/2026 (D-042), contrat ferme. Tests d'acceptation écrits avant le code (18/12/2026) : 14 fichiers pour le moteur et le contenu, 790 parcours listés et 32 tests du client pour l'interface ; ils échouent tant que le code n'est pas écrit. Contenu livré (1000 tests du paquet au vert, les autres attendent le moteur). Moteur et contenu livrés. Première relecture de ces deux paquets rendue le 18/12/2026 : aucune réserve bloquante, quatre points corrigés (D-045) ; 2508 tests du moteur et du contenu au vert le 01/01/2027. Interface : vue Plateau réécrite et livrée le 01/01/2027 (commit `99b65fe`), captures du lot dans `docs/captures/L2/`. Trois erreurs de test corrigées par le testeur, captures des lots validés gelées (D-046). Seconde relecture (interface) rendue le 01/01/2027 : validé sous réserve, une réserve sur le stockage (IndexedDB, PRD section 10) et onze points à corriger, tranchés dans la partie 9.3 du contrat (D-047). Tests de ces points écrits avant le code (commits `bf19e52` à `c427d8e`). Corrections livrées (`c7828f3`, `f58df37`). Relecture finale par un relecteur neuf : validé sous réserve, aucune réserve bloquante, six points tranchés dans la partie 9.4 du contrat (D-048), tests écrits avant le code, corrections livrées (`82b7ae1`). 61 mutations rejouées par le testeur. Contrôle du chef de projet sur le dernier commit : types, style, 2619 tests unitaires et 1084 parcours aux deux tailles au vert ; aperçu déployé essayé sous Chromium, en ligne et en version locale. **En attente de la validation d'Hervé sur l'aperçu `apercu/lot-L2-plateau/`.**

### Périmètre

Dans le lot L2 (PRD, sections 4 et 9) :

- plan de scène et de salle, à l'échelle, en SVG ; zoom à la molette ou au pincement, déplacement par la barre d'espace et un glisser ;
- palette des équipements, par famille ; pose par clic ou par glisser-déposer ; déplacement, sélection, suppression ;
- sources acoustiques posées sur le plan (voix, instruments), niveau de jeu choisi parmi les trois plages ; un micro vise une source, sa distance se règle dans l'inspecteur (de 5 cm à plusieurs mètres) ;
- câblage : clic sur un port puis sur le port de destination, ou glisser d'un port à l'autre ; Échap ou clic dans le vide pour annuler ; le câble est choisi parmi ceux qui conviennent aux deux embases, avec une longueur ; un câble trop court pour la distance est refusé ;
- refus de ce qui est mécaniquement impossible, avec un message ; les erreurs électriques plausibles passent et se voient ;
- inspecteur : réglages de l'appareil (gain, atténuateur, 48 V, niveau de jeu), état de chaque port, défauts en clair ;
- sondes posées sur un câble : niveau crête et moyen avec l'unité, état, origine et trajet du signal ;
- annuler et rétablir ; raccourcis clavier (annuler, rétablir, changer de vue : O-8) ;
- sauvegarde locale automatique ; export et import d'une installation en fichier, dans la PWA et dans la version locale ;
- événements de pointeur (Pointer Events), navigation au clavier, information jamais portée par la seule couleur ;
- retrait du banc d'essai du moteur (D-025) ; mise à jour proposée au lieu d'être imposée (O-6) ; client du Worker durci (O-17).

Reporté aux lots qui le portent dans le PRD : surfaces de console (L3, L4), vue Racks avec faces avant, charge des amplis, SPL au point d'écoute et larsen (L5), exercices et panneau Diagnostic du mode formateur (L6).

### Découpage

| #   | Tâche                                                                                                                         | Agent                 | Critère d'acceptation                                                                                            | État                       |
| --- | ----------------------------------------------------------------------------------------------------------------------------- | --------------------- | ---------------------------------------------------------------------------------------------------------------- | -------------------------- |
| 1   | Contrat du lot (`docs/lots/L2-contrat.md`) : document d'installation, positions, sauvegarde, historique, identifiants de test | chef-de-projet        | Chaque agent peut travailler seul à partir du contrat                                                            | fait                       |
| 2   | Valeurs des équipements ajoutés (`docs/lots/L2-hypotheses.md`) : ampli, enceintes, entrées, transport                         | chef-de-projet, Hervé | Hervé a validé les valeurs avant l'écriture des données                                                          | fait                       |
| 3   | Tests d'acceptation écrits avant le code                                                                                      | testeur               | Parcours du critère du PRD chronométré, câblage, sondes, annuler, export et import ; tous en échec avant le code | fait                       |
| 4   | Moteur : règles d'état revues (O-15), faisabilité des longueurs, actions sur le document, historique                          | moteur                | Tests de la tâche 3 au vert ; moteur toujours déterministe                                                       | fait                       |
| 5   | Contenu : catalogue du lot, gabarit de plan, règle D-012 resserrée (O-18)                                                     | contenu               | Tout fichier validé par son schéma                                                                               | fait                       |
| 6   | Interface : vue Plateau, palette, câblage, inspecteur, sondes, annuler, export et import                                      | interface             | Tests de la tâche 3 au vert ; captures à 1280 × 720 et 1920 × 1080                                               | fait                       |
| 7   | Relecture de la branche entière, puis corrections                                                                             | relecteur             | Fusion validée                                                                                                   | fait                       |
| 8   | Livraison : résumé, écarts avec le PRD, procédure de test                                                                     | chef-de-projet        | Hervé valide la version déployée                                                                                 | livré, validation attendue |

### Réponses d'Hervé (16/12/2026, D-041)

1. Chaîne du critère d'acceptation : un micro chant et une guitare avec sa boîte de direct, deux entrées micro génériques, un ampli 2 canaux, deux enceintes passives. Accepté.
2. Catalogue du lot L2 : entrées RCA, mini-jack et instrument, ordinateur, boîtier de scène et multipaire analogiques, splitter actif, ampli 2 canaux, enceintes passive et active, retour. Accepté.
3. Charge trop faible pour la source (splitter passif) : avertissement, et plus défaut.
4. État « trop faible » : jugé seulement après le premier étage de gain. Accepté.
5. Alimentation 48 V manquante : signalée seulement quand le micro est relié à une entrée. Accepté.
