# Lot L1 : hypothèses du simulateur proposées à la validation

**Statut : proposé à Hervé le 10/12/2026. Rien n'est figé tant qu'il n'a pas validé ou corrigé.**

Ce document répond à deux décisions d'Hervé du 10/12/2026 :

- D-021 : le chef de projet propose des valeurs génériques, avec plusieurs plages par source ;
- D-022 : les seuils viennent des documents officiels ; ce qu'aucun document ne fixe est demandé à Hervé, valeur par valeur (partie 6).

Toutes les valeurs des parties 1 à 4 sont des **hypothèses du simulateur** : elles seront marquées comme telles dans les données (liste `assumptions`, D-012) et dans le Mémo. Le détail des sources documentaires est dans `docs/lots/L1-recherche-niveaux-sources.md` (repères S1 à S29) et dans `docs/lots/L1-recherche-valeurs-officielles.md`.

## Comment lire les tableaux

Chaque valeur porte un indice de fiabilité :

| Indice | Signification                                                                                          |
| ------ | ------------------------------------------------------------------------------------------------------ |
| A      | Valeur lue dans une source publiée (norme, article, document technique).                               |
| B      | Valeur calculée ou arrondie par moi à partir d'une valeur sourcée ; le calcul est indiqué.             |
| C      | Aucune source trouvée : valeur proposée par analogie. **À corriger par Hervé d'après son expérience.** |

Un profil de source donne trois plages (faible, moyen, fort) de **niveau moyen**, et un **facteur de crête**. Le niveau de crête est le niveau moyen augmenté du facteur de crête. Le moteur calcule les deux (PRD, section 6 : « niveau crête et moyen »).

## 1. Sources acoustiques

Niveau moyen en dB SPL **à 1 m**, en champ libre. Le niveau à la capsule se déduit de la distance du micro (loi en 1/r, question G1 de la partie 6).

| Source               | Faible | Moyen | Fort | Facteur de crête | Ancrage                                                                                                                                                                                                    | Fiabilité                                    |
| -------------------- | ------ | ----- | ---- | ---------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------- |
| Voix parlée          | 54     | 60    | 72   | 14 dB            | ISO 9921:2003, tableau A.1 : effort détendu 54, normal 60, fort 72 dB(A) à 1 m (S1, S2). Crête : valeur typique de la parole, plage 12,5 à 21 dB (S13).                                                    | A                                            |
| Voix chantée         | 70     | 77    | 84   | 14 dB            | Moyennes par chanteur de 70,2 à 83,5 dB(A) à 1 m (S10) ; 77 est le milieu de cette plage. Crête : reprise de la parole, faute de source ; cohérente avec les maxima mesurés de 87,4 à 101,1 dB(A) (S10).   | A pour faible et fort, B pour moyen, C crête |
| Caisse claire        | 80     | 90    | 100  | 20 dB            | Moyen : puissance acoustique au forte de 101 dB (ISO 23591, reprise par S12), moins 11 dB. Crête au fort (120 dB à 1 m) : puissance de crête maximale de 12 W (S14). Les autres valeurs sont interpolées.  | B pour moyen et crête au fort, C le reste    |
| Grosse caisse        | 83     | 93    | 103  | 20 dB            | Crête au fort (123 dB à 1 m) : puissance de crête maximale de 25 W, pour une grosse caisse d'orchestre (S14). Le reste par analogie avec la caisse claire.                                                 | B pour la crête au fort, C le reste          |
| Tom                  | 80     | 90    | 100  | 20 dB            | Aucune source. Analogie avec la caisse claire.                                                                                                                                                             | C                                            |
| Charleston, cymbales | 79     | 89    | 99   | 20 dB            | Crête au fort (119 dB à 1 m) : puissance de crête maximale de 9,5 W pour des cymbales (S14). Le reste par analogie.                                                                                        | B pour la crête au fort, C le reste          |
| Ampli guitare        | 90     | 100   | 110  | 10 dB            | Faible : exemple pédagogique de 100 dB SPL à 0,30 m du baffle (S18), soit 90 dB à 1 m. Moyen : 101 dB(A) relevés au poste du guitariste en répétition (S16). Aucune mesure publiée devant un haut-parleur. | B pour faible, C le reste                    |
| Ampli basse          | 90     | 100   | 110  | 10 dB            | Aucune mesure publiée. Analogie avec l'ampli guitare ; 101 dB(A) relevés au poste du bassiste en répétition (S16).                                                                                         | C                                            |
| Guitare acoustique   | 60     | 70    | 80   | 18 dB            | Aucune source. Analogie avec les cordes frottées (violon : 54, 78 et 86 dB à 1 m aux nuances pp, f et ff).                                                                                                 | C                                            |
| Piano                | 67     | 77    | 87   | 18 dB            | Crête au fort (105 dB à 1 m) : puissance de crête maximale de 0,44 W (S14). Le reste sans source.                                                                                                          | B pour la crête au fort, C le reste          |
| Saxophone            | 76     | 87    | 90   | 18 dB            | Puissance acoustique aux nuances pp, f et ff : 87, 98 et 101 dB (S11), moins 11 dB. Crête : 18 à 20 dB pour un instrument seul (S13).                                                                      | B                                            |
| Trompette            | 76     | 90    | 95   | 18 dB            | Puissance acoustique pp, f, ff : 87, 101 et 106 dB (S11), moins 11 dB.                                                                                                                                     | B                                            |
| Violon               | 54     | 78    | 86   | 18 dB            | Puissance acoustique pp, f, ff : 65, 89 et 97 dB (S11), moins 11 dB.                                                                                                                                       | B                                            |
| Contrebasse          | 64     | 81    | 86   | 18 dB            | Puissance acoustique pp, f, ff : 75, 92 et 97 dB (S11), moins 11 dB.                                                                                                                                       | B                                            |

Remarques :

- Les niveaux de la voix sont publiés en dB(A). Le simulateur les traite comme des dB SPL : c'est une simplification, marquée comme hypothèse.
- La conversion « puissance acoustique moins 11 dB » donne le niveau à 1 m d'une source ponctuelle qui rayonne dans toutes les directions, en champ libre.
- Un choriste utilise le profil « voix chantée ». Repère : 24 choristes au forte rayonnent 102 dB de puissance acoustique (S11), soit environ 77 dB à 1 m par choriste (calcul), ce qui correspond à la plage « moyen ».
- Les autres instruments de l'orchestre (alto, violoncelle, flûte, clarinette, trombone, cor, tuba, harpe) sont disponibles dans le rapport de recherche si un exercice en a besoin.

## 2. Sources électriques

Niveau moyen **à vide** (sans charge), et impédance de sortie. La perte due à l'entrée branchée derrière est calculée par le pont diviseur (D-023).

| Source                                | Faible  | Moyen   | Fort    | Facteur de crête | Impédance de sortie | Ancrage                                                                                                                                             | Fiabilité                                  |
| ------------------------------------- | ------- | ------- | ------- | ---------------- | ------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------ |
| Guitare électrique passive            | -30 dBu | -20 dBu | -10 dBu | 10 dB            | 10 kΩ               | Niveau nominal de -20 dBu, plage de -30 à 0 dBu ; impédance de 5 à 20 kΩ (S21, S22, S23). La crête au fort atteint 0 dBu, haut de la plage publiée. | A niveaux et impédance, C facteur de crête |
| Basse électrique passive              | -30 dBu | -20 dBu | -10 dBu | 10 dB            | 10 kΩ               | Mêmes sources que la guitare.                                                                                                                       | A niveaux et impédance, C facteur de crête |
| Basse électrique active               | -20 dBu | -10 dBu | 0 dBu   | 10 dB            | 1 kΩ                | Jusqu'à +10 dBu (S22) : c'est la crête au fort. Impédance de sortie non trouvée.                                                                    | A pour le maximum, C le reste              |
| Clavier                               | -20 dBu | -10 dBu | 0 dBu   | 10 dB            | 100 Ω               | De -30 à +10 dBu, environ 100 Ω (S22). La crête au fort atteint +10 dBu.                                                                            | A plage et impédance, C répartition        |
| Lecteur, ordinateur (sortie ligne)    | -20 dBV | -10 dBV | 0 dBV   | 10 dB            | 1 kΩ                | Moyen : niveau ligne grand public de -10 dBV (PRD, conventions). Impédance : une source ligne ne dépasse pas 1 kΩ (IEC 61938, édition 1996).        | PRD pour le moyen, C le reste              |
| Smartphone (sortie casque, mini-jack) | -34 dBu | -24 dBu | -14 dBu | 10 dB            | 10 Ω                | Fort (volume au maximum) : au moins 150 mV sur 32 Ω (S25), soit -14,3 dBu. Impédance de sortie non spécifiée par la source.                         | A pour le fort, C le reste                 |

Le facteur de crête de 10 dB est le bas de la plage mesurée sur des extraits musicaux (10,3 à 21,7 dB, S13). Pour le lecteur, l'ordinateur et le smartphone, les trois plages correspondent au réglage de volume de l'appareil.

## 3. Microphones génériques

Sensibilité à 94 dB SPL (1 Pa), à vide.

| Micro                    | Sensibilité | Impédance | 48 V       | SPL maximal | Ancrage                                                                                                  | Fiabilité                    |
| ------------------------ | ----------- | --------- | ---------- | ----------- | -------------------------------------------------------------------------------------------------------- | ---------------------------- |
| Dynamique chant          | 2,0 mV/Pa   | 150 Ω     | sans effet | non limité  | Exemple du PRD (2 mV/Pa). Plage des dynamiques : 1 à 4 mV/Pa, typique 1,5 (S19, S20). 150 à 600 Ω (S18). | PRD et A                     |
| Dynamique instrument     | 1,5 mV/Pa   | 150 Ω     | sans effet | non limité  | Valeur typique des dynamiques (S19, S20).                                                                | A                            |
| Statique petite membrane | 10 mV/Pa    | 150 Ω     | nécessaire | 130 dB SPL  | Plage des statiques : 8 à 32 mV/Pa (S19, S20). 150 à 200 Ω (S21).                                        | A sensibilité, C SPL maximal |
| Statique grande membrane | 25 mV/Pa    | 150 Ω     | nécessaire | 130 dB SPL  | Valeur typique des statiques : 20 à 30 mV/Pa (S19, S20).                                                 | A sensibilité, C SPL maximal |
| Ruban (passif)           | 0,5 mV/Pa   | 300 Ω     | **danger** | non limité  | Environ 0,5 mV/Pa (S20). Impédance non trouvée.                                                          | A sensibilité, C impédance   |
| Cravate                  | 10 mV/Pa    | 150 Ω     | nécessaire | 130 dB SPL  | Fiches produits seulement : 5 à 20 mV/Pa.                                                                | C                            |
| Serre-tête               | 6 mV/Pa     | 150 Ω     | nécessaire | 130 dB SPL  | Fiches produits seulement : 6 mV/Pa.                                                                     | C                            |
| Surface (PZM)            | 20 mV/Pa    | 150 Ω     | nécessaire | 130 dB SPL  | Fiches produits seulement : 18 à 21 mV/Pa.                                                               | C                            |
| Col de cygne             | 20 mV/Pa    | 150 Ω     | nécessaire | 130 dB SPL  | Fiches produits seulement : 18 à 21 mV/Pa. Le PRD impose le 48 V (section 4).                            | C                            |

Remarques :

- Le SPL maximal des dynamiques et du ruban est « rarement spécifié » (S19) : le simulateur ne le limite pas. Pour les statiques, les sources donnent « à peine 120 dB » pour d'anciens modèles et 144 dB pour un exemple récent ; 130 dB est un milieu proposé par moi. Les fabricants ne mesurent pas ce chiffre au même taux de distorsion (0,5 %, 1 % ou 10 %).
- Alimentation fantôme P48 : 48 V ± 4 V (PRD, IEC 61938). Ce n'est pas une hypothèse.
- Le « danger » du 48 V sur un ruban est une exigence du PRD (section 4). Le moteur signale le défaut ; il ne simule pas la destruction du micro.

## 4. Boîtes de direct, entrées et sorties génériques

| Élément                        | Valeur proposée                                                              | Ancrage                                                                                                                              | Fiabilité                  |
| ------------------------------ | ---------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------ | -------------------------- |
| DI passive                     | Transformateur 10:1, soit -20,0 dB                                           | Rapports publiés : 10:1 et 12:1 ; « environ 20 dB » (S22, S23). 10:1 donne un chiffre rond. Variante possible : 12:1, soit -21,6 dB. | A                          |
| DI passive, impédance d'entrée | Calculée : 10² × impédance de l'entrée micro (200 kΩ sur une entrée de 2 kΩ) | Valeurs publiées : 140 à 150 kΩ (S22, S23, S24).                                                                                     | B                          |
| DI active                      | Entrée 1 MΩ, gain 0 dB, sortie 150 Ω, atténuateur 0 ou -20 dB                | Entrée d'environ 1 MΩ, atténuateurs de 0, -20 et -40 dB (S22, S23). Sortie de 150 Ω : une seule fiche produit (S24).                 | A entrée, C gain et sortie |
| Entrée micro d'une console     | 2 kΩ                                                                         | 1,5 à 3 kΩ (S21, S22). Au moins 1 kΩ pour un micro de 200 Ω (IEC 61938, édition 1996).                                               | A                          |
| Entrée ligne                   | 10 kΩ                                                                        | 10 kΩ (S21) ; au moins 10 kΩ (IEC 61938, édition 1996).                                                                              | A                          |
| Entrée instrument              | 1 MΩ                                                                         | Au moins 470 kΩ, typiquement plus de 1 MΩ (S21).                                                                                     | A                          |
| Sortie ligne professionnelle   | 100 Ω, niveau nominal +4 dBu                                                 | 150 Ω ou moins (S21). +4 dBu : PRD, conventions.                                                                                     | A impédance, PRD niveau    |
| Splitter passif                | Une sortie directe et une sortie isolée par transformateur 1:1               | PRD, section 4 (« transformateur de split »). Rapport 1:1 proposé par moi.                                                           | C                          |
| Câbles et multipaires          | Sans perte                                                                   | PRD, section 4 : la longueur sert à la faisabilité, pas aux pertes.                                                                  | PRD                        |

## 5. Ce que donnent ces valeurs : chaînes types

Pour juger la vraisemblance des valeurs, voici quelques chaînes calculées avec elles : micro de 150 Ω sur une entrée micro de 2 kΩ, loi en 1/r, et gain nécessaire pour amener la crête à -12 dBFS (soit +6 dBu avec l'alignement -18 dBFS = 0 dBu).

| Chaîne                                                                   | Crête à la capsule (dB SPL) | Crête à l'entrée micro (dBu) | Gain pour une crête à -12 dBFS (dB) |
| ------------------------------------------------------------------------ | --------------------------- | ---------------------------- | ----------------------------------- |
| Voix parlée normale, dynamique chant (2 mV/Pa) à 0,10 m                  | 94,0                        | -52,4                        | 58,4                                |
| Voix parlée détendue, dynamique chant à 0,10 m                           | 88,0                        | -58,4                        | 64,4                                |
| Voix parlée normale, col de cygne (20 mV/Pa) à 0,30 m                    | 84,5                        | -41,9                        | 47,9                                |
| Voix parlée normale, cravate (10 mV/Pa) à 0,20 m                         | 88,0                        | -44,4                        | 50,4                                |
| Voix parlée normale, serre-tête (6 mV/Pa) à 0,05 m                       | 100,0                       | -36,8                        | 42,8                                |
| Voix chantée moyenne, dynamique chant à 0,05 m                           | 117,0                       | -29,4                        | 35,4                                |
| Voix chantée forte, dynamique chant à 0,05 m                             | 124,0                       | -22,4                        | 28,4                                |
| Caisse claire moyenne, dynamique instrument (1,5 mV/Pa) à 0,05 m         | 136,0                       | -12,9                        | 18,9                                |
| Caisse claire forte, dynamique instrument à 0,05 m                       | 146,0                       | -2,9                         | 8,9                                 |
| Grosse caisse forte, dynamique instrument à 0,10 m                       | 143,0                       | -5,9                         | 11,9                                |
| Ampli guitare moyen, dynamique instrument à 0,05 m                       | 136,0                       | -12,9                        | 18,9                                |
| Guitare acoustique moyenne, statique petite membrane (10 mV/Pa) à 0,30 m | 98,5                        | -34,0                        | 40,0                                |
| Saxophone fort, dynamique instrument à 0,30 m                            | 118,5                       | -30,4                        | 36,4                                |
| Guitare électrique passive moyenne, DI passive 10:1                      | sans objet                  | -30,4                        | 36,4                                |
| Clavier moyen, DI active sans atténuateur                                | sans objet                  | -0,6                         | 6,6                                 |
| Clavier moyen, DI active, atténuateur de -20 dB                          | sans objet                  | -20,6                        | 26,6                                |

Repère : la première ligne retrouve l'exemple du PRD (94 dB SPL à la capsule, micro de 2 mV/Pa, -51,8 dBu à vide ; -52,4 dBu une fois chargé par l'entrée de 2 kΩ).

Point d'attention : très près d'une source étendue (ampli, grosse caisse), la loi en 1/r surestime le niveau. Les valeurs de 136 à 146 dB SPL ci-dessus en sont peut-être l'effet. Voir la question G1.

## 6. Ce qu'aucun document officiel ne fixe : questions à Hervé

Les textes lus (EBU R 68, R 89, R 128, Tech 3343, Tech 3205, Tech 3250 ; ITU-R BS.645, BS.1770, BS.1726 ; IEC 61938 édition 1996 ; IEC 60268-4 par aperçu) fixent l'alignement, la sonie de diffusion, la crête vraie, le 48 V et les impédances normales. Ils ne fixent pas les sept points suivants, dont le moteur a besoin. Pour chacun, je donne ma proposition ; il suffit de répondre « ok » ou de donner la valeur voulue.

### A. Fenêtre cible de crête en analogique

Le PRD écrit : « On attend un niveau crête entre -18 et -6 dBFS, ou autour de 0 dBu en analogique. » La fenêtre numérique est chiffrée ; « autour de 0 dBu » ne l'est pas.

- **Proposition : crête entre 0 et +12 dBu.** C'est la fenêtre numérique du PRD traduite par l'alignement du PRD (-18 dBFS = 0 dBu) : une seule règle pour les deux domaines.
- Variante : 0 à +9 dBu, d'après la chaîne de mesure ITU-R BS.645 (niveau maximal permis à 9 dB au-dessus du niveau d'alignement).

### B. État d'un signal entre le haut de la cible et la saturation

Le PRD connaît cinq états : absent, correct, trop faible, saturation, coupure. Il ne dit rien d'un signal dont la crête est entre -6 et 0 dBFS : au-dessus de la cible, mais sans écrêtage.

- **Proposition : état « correct », avec l'avertissement « marge réduite ».** La fenêtre cible sert aux exigences des exercices (lot L6) ; l'état « saturation » est réservé à l'écrêtage réel.
- Variante : un sixième état « trop fort ». C'est un ajout au PRD.

### C. Seuil de l'état « trop faible »

Le PRD décrit cet état par « rapport signal/bruit dégradé », sans chiffre. Aucun texte officiel ne donne de seuil pour la sonorisation.

- **Proposition : un signal est « trop faible » quand sa crête est sous le bas de la fenêtre cible (-18 dBFS, ou 0 dBu en analogique), et ce jugement ne porte que sur les points de niveau ligne** (après le gain d'entrée, dans la console, sur les sorties). Un port de niveau micro ou instrument n'est jamais « trop faible » : son niveau bas est normal.
- Variante : un seuil plus bas que la cible, à me donner (par exemple crête sous -30 dBFS), ce qui laisse une zone « correct mais sous la cible ».

### D. Niveau d'écrêtage des étages analogiques

En numérique, la saturation est à 0 dBFS, soit +18 dBu avec l'alignement du PRD. En analogique, aucun texte ne fixe le niveau maximal d'une entrée ou d'une sortie : il dépend de l'appareil.

- **Proposition : +22 dBu pour les entrées et sorties ligne des appareils professionnels génériques**, marqué comme hypothèse. C'est une valeur d'usage, sans source officielle ; elle laisse 4 dB au-dessus de la pleine échelle numérique.
- Variante : +18 dBu partout, pour n'avoir qu'un seul seuil dans les deux domaines.
- Dans tous les cas, la valeur est portée par chaque port dans les données (`maxLevel`) : un appareil grand public pourra écrêter plus bas.

### E. Longueur à partir de laquelle une liaison asymétrique est signalée

Le PRD demande le défaut « asymétrie sur une grande longueur », sans longueur. Aucune norme lue ne la fixe. Usages publiés : moins de 3 m (S26), pas plus de 4,5 à 6 m (S27), perte d'aigus au-delà d'environ 6 m pour une source à haute impédance (S18).

- **Proposition : défaut signalé au-delà de 6 m.**
- Variantes : 3 m, 5 m ou 10 m.

### F. Critère du défaut d'impédance

Le moteur calcule la perte du pont diviseur (D-023). Il lui faut un seuil pour signaler le défaut « impédance ».

- **Proposition : défaut signalé quand l'impédance de charge est inférieure à 5 fois l'impédance de source**, soit une perte de plus de 1,6 dB. C'est le rapport le plus bas admis par le seul texte lu : un micro de 200 Ω sur une charge d'au moins 1 kΩ (IEC 61938, édition 1996 ; l'édition 2018, payante, n'a pas été lue).
- Variante : 10 fois, soit une perte de plus de 0,8 dB. C'est la règle d'usage (S21) et le rapport de la norme pour les lignes (source de 1 kΩ au plus, entrée de 10 kΩ au moins).
- Exemples avec la proposition : guitare passive (10 kΩ) sur une entrée ligne de 10 kΩ : défaut ; sur une DI passive (200 kΩ) : pas de défaut ; micro de 150 Ω sur trois entrées de 2 kΩ en parallèle (667 Ω) : défaut.

### G. Trois modèles de calcul à valider

Ces modèles sont utilisés par le cahier des 50 cas (`docs/lots/L1-cas-de-reference.md`), où chaque cas concerné porte la mention « modèle à valider ».

1. **Loi de distance.** Niveau à la capsule = niveau à 1 m - 20 log(distance / 1 m), en champ libre. **Proposition : la loi s'applique jusqu'à 0,05 m ; en dessous, le moteur calcule comme à 0,05 m.** Limite connue : la loi ne vaut plus à moins de deux fois la plus grande dimension de la source (S17) ; près d'un baffle ou d'une grosse caisse, elle surestime le niveau. Variante : une distance plancher propre à chaque source (par exemple 0,05 m pour la voix, 0,30 m pour un ampli).
2. **Transformateur idéal** (DI passive, splitter). Tension divisée par le rapport ; impédance ramenée au primaire égale au carré du rapport multiplié par la charge. Aucune perte d'insertion.
3. **Deux sorties en parallèle.** Chaque sortie est une source de tension en série avec son impédance ; chacune débite dans l'autre. Le moteur calcule l'affaiblissement de chaque signal et signale le défaut. Il ne simule pas l'échauffement ni la distorsion des étages de sortie.

### Simplifications retenues sans question

Elles sont écrites dans le contrat du lot (`docs/lots/L1-contrat.md`) et seront signalées dans le Mémo. Dis-le si l'une d'elles te gêne.

- Une liaison entre un port symétrique et un port asymétrique ne change pas le niveau.
- Avant le lot L3 (moteur de mixage), les signaux ne sont pas additionnés : un port qui en reçoit plusieurs affiche le plus fort.
- Un micro capte une seule source.
- Règle mécanique des connecteurs : un jack TS entre dans une embase TRS et inversement ; une fiche speakON NL2 entre dans une embase NL4, pas l'inverse ; une fiche RJ45 nue entre dans une embase etherCON, pas l'inverse.

## 7. Écart relevé entre le PRD et un texte officiel

Le PRD (section 6) cite EBU R 128 dans sa version 4 : « -23 LUFS, tolérance ±0,5 LU hors direct ». La version en vigueur (v5, novembre 2023) écrit : -23,0 LUFS, tolérance de ±0,2 LU pour les erreurs de mesure, et ±1,0 LU pour les programmes en direct. Ce point ne touche pas le lot L1 (la sonie n'y est pas calculée). Il est noté au point ouvert O-11 pour qu'Hervé tranche avant la rédaction du Mémo.

## 8. Limites de la recherche

- Le décret n° 2017-1244 n'a pas pu être lu sur Légifrance (accès refusé à l'outil) : ses valeurs viennent d'une source secondaire et du PRD.
- L'IEC 61938:2018 et l'IEC 60268-4:2018 sont payantes : les valeurs viennent de l'édition 1996 de la première et d'aperçus.
- Les ouvrages de référence (Davis et Patronis, Ballou, Eargle, Meyer) n'ont pas pu être ouverts.
- Sans source publiée : ampli guitare et ampli basse, toms, charleston, guitare acoustique, niveau moyen du piano, facteur de crête du chant et des percussions, micros cravate, serre-tête, de surface et col de cygne (fiches produits seulement).
