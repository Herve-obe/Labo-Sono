# Lot L1 : hypothèses du simulateur

**Statut : version du 14/12/2026, après les réponses d'Hervé (D-028 à D-031).** Les valeurs sont validées, sauf trois points repris dans la partie 7, qui attendent une confirmation.

Ce document applique deux décisions d'Hervé du 10/12/2026 :

- D-021 : le chef de projet propose des valeurs génériques, avec plusieurs plages par source ;
- D-022 : les seuils viennent des documents officiels ; ce qu'aucun document ne fixe est demandé à Hervé, valeur par valeur (partie 6).

Toutes les valeurs des parties 1 à 4 sont des **hypothèses du simulateur** : elles sont marquées comme telles dans les données (liste `assumptions`, D-012) et dans le Mémo. Le détail des sources documentaires est dans `docs/lots/L1-recherche-niveaux-sources.md` (repères S1 à S29), `docs/lots/L1-recherche-valeurs-officielles.md` et `docs/lots/L1-recherche-modeles-de-reference.md` (repères M1 à M27).

Ce document est interne : il cite des modèles du commerce comme sources. Aucun nom de marque ou de modèle n'apparaît dans l'application, dans les données ni dans le Mémo (D-030).

## Comment lire les tableaux

Chaque valeur porte un indice de fiabilité :

| Indice | Signification                                                                              |
| ------ | ------------------------------------------------------------------------------------------ |
| A      | Valeur lue dans une source publiée (norme, article, document technique, fiche fabricant).  |
| B      | Valeur calculée ou arrondie par moi à partir d'une valeur sourcée ; le calcul est indiqué. |
| C      | Aucune source trouvée : valeur proposée par analogie.                                      |
| H      | Valeur donnée par Hervé d'après son expérience.                                            |

Un profil de source donne trois plages (faible, moyen, fort) de **niveau moyen**, et un **facteur de crête**. Le niveau de crête est le niveau moyen augmenté du facteur de crête. Le moteur calcule les deux (PRD, section 6 : « niveau crête et moyen »).

## 1. Sources acoustiques

Niveau moyen en dB SPL **à 1 m**, en champ libre. Le niveau à la capsule se déduit de la distance du micro (loi en 1/r jusqu'à 0,05 m, réponse G).

### Voix et instruments (validés le 14/12/2026)

| Source             | Faible | Moyen | Fort | Facteur de crête | Ancrage                                                                                                                                                                                                    | Fiabilité                                    |
| ------------------ | ------ | ----- | ---- | ---------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------- |
| Voix parlée        | 54     | 60    | 72   | 14 dB            | ISO 9921:2003, tableau A.1 : effort détendu 54, normal 60, fort 72 dB(A) à 1 m (S1, S2). Crête : valeur typique de la parole, plage 12,5 à 21 dB (S13).                                                    | A                                            |
| Voix chantée       | 70     | 77    | 84   | 14 dB            | Moyennes par chanteur de 70,2 à 83,5 dB(A) à 1 m (S10) ; 77 est le milieu de cette plage. Crête : reprise de la parole, faute de source ; cohérente avec les maxima mesurés de 87,4 à 101,1 dB(A) (S10).   | A pour faible et fort, B pour moyen, C crête |
| Ampli guitare      | 90     | 100   | 110  | 10 dB            | Faible : exemple pédagogique de 100 dB SPL à 0,30 m du baffle (S18), soit 90 dB à 1 m. Moyen : 101 dB(A) relevés au poste du guitariste en répétition (S16). Aucune mesure publiée devant un haut-parleur. | B pour faible, C le reste                    |
| Ampli basse        | 90     | 100   | 110  | 10 dB            | Aucune mesure publiée. Analogie avec l'ampli guitare ; 101 dB(A) relevés au poste du bassiste en répétition (S16).                                                                                         | C                                            |
| Guitare acoustique | 60     | 70    | 80   | 18 dB            | Aucune source. Analogie avec les cordes frottées (violon : 54, 78 et 86 dB à 1 m aux nuances pp, f et ff).                                                                                                 | C                                            |
| Piano              | 67     | 77    | 87   | 18 dB            | Crête au fort (105 dB à 1 m) : puissance de crête maximale de 0,44 W (S14). Le reste sans source.                                                                                                          | B pour la crête au fort, C le reste          |
| Saxophone          | 76     | 87    | 90   | 18 dB            | Puissance acoustique aux nuances pp, f et ff : 87, 98 et 101 dB (S11), moins 11 dB. Crête : 18 à 20 dB pour un instrument seul (S13).                                                                      | B                                            |
| Trompette          | 76     | 90    | 95   | 18 dB            | Puissance acoustique pp, f, ff : 87, 101 et 106 dB (S11), moins 11 dB.                                                                                                                                     | B                                            |
| Violon             | 54     | 78    | 86   | 18 dB            | Puissance acoustique pp, f, ff : 65, 89 et 97 dB (S11), moins 11 dB.                                                                                                                                       | B                                            |
| Contrebasse        | 64     | 81    | 86   | 18 dB            | Puissance acoustique pp, f, ff : 75, 92 et 97 dB (S11), moins 11 dB.                                                                                                                                       | B                                            |

### Batterie (repères d'Hervé du 14/12/2026, lecture à confirmer : partie 7, point 1)

Repères donnés par Hervé : caisse claire jouée fort 115, voire 120 dB SPL ; tom 105 à 110 dB SPL ; cymbale de type china 105 dB SPL ; grosse caisse 140 dB SPL à la sortie de la peau de résonance.

Le tableau ci-dessous lit ces repères comme des **niveaux de crête** (ce qu'un sonomètre affiche en maximum), à 1 m pour la caisse claire, le tom et la cymbale, et au contact de la peau (0,05 m) pour la grosse caisse. Le niveau moyen s'en déduit par le facteur de crête de 20 dB, qui reste une hypothèse sans source.

| Source               | Crête au fort (repère d'Hervé)               | Moyen à 1 m : faible | moyen | fort | Facteur de crête | Fiabilité                  |
| -------------------- | -------------------------------------------- | -------------------- | ----- | ---- | ---------------- | -------------------------- |
| Caisse claire        | 120 dB à 1 m                                 | 80                   | 90    | 100  | 20 dB            | H crête, C facteur         |
| Tom                  | 110 dB à 1 m                                 | 70                   | 80    | 90   | 20 dB            | H crête, C facteur         |
| Charleston, cymbales | 105 dB à 1 m                                 | 65                   | 75    | 85   | 20 dB            | H crête, C facteur         |
| Grosse caisse        | 140 dB à 0,05 m, soit 114 dB à 1 m (loi 1/r) | 74                   | 84    | 94   | 20 dB            | H crête, B report, C fact. |

Recoupements publiés : puissance de crête maximale d'une caisse claire de 12 W, soit 120 dB crête à 1 m (S14) ; niveau moyen au forte de 90 dB à 1 m (ISO 23591, reprise par S12).

Remarques :

- Les niveaux de la voix sont publiés en dB(A). Le simulateur les traite comme des dB SPL : c'est une simplification, marquée comme hypothèse.
- La conversion « puissance acoustique moins 11 dB » donne le niveau à 1 m d'une source ponctuelle qui rayonne dans toutes les directions, en champ libre.
- Un choriste utilise le profil « voix chantée ». Repère : 24 choristes au forte rayonnent 102 dB de puissance acoustique (S11), soit environ 77 dB à 1 m par choriste (calcul), ce qui correspond à la plage « moyen ».
- Les autres instruments de l'orchestre (alto, violoncelle, flûte, clarinette, trombone, cor, tuba, harpe) sont disponibles dans le rapport de recherche si un exercice en a besoin.

## 2. Sources électriques (validées le 14/12/2026)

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

Sensibilité à 94 dB SPL (1 Pa), à vide. Les lignes marquées « modèle de référence » prennent les valeurs d'un modèle courant désigné par Hervé (D-030) ; le détail et les adresses des documents sont dans `L1-recherche-modeles-de-reference.md`.

| Micro                    | Sensibilité | Impédance | 48 V       | SPL maximal | Origine                                                                                                                                                                                       | Fiabilité                             |
| ------------------------ | ----------- | --------- | ---------- | ----------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------- |
| Dynamique chant          | 1,85 mV/Pa  | 300 Ω     | sans effet | non limité  | Modèle de référence : dynamique chant le plus répandu. -54,5 dBV/Pa ; impédance réelle 300 Ω (nominale 150 Ω). Deux documents du fabricant se contredisent : partie 7, point 2.               | A, à confirmer                        |
| Dynamique instrument     | 1,5 mV/Pa   | 150 Ω     | sans effet | 160 dB SPL  | Sensibilité typique des dynamiques (S19, S20). SPL maximal : valeur donnée par Hervé ; un document fabricant lu écrit « plus de 160 dB », d'autres publient de 140 à 174 dB.                  | A sensibilité, H SPL maximal          |
| Statique petite membrane | 10 mV/Pa    | 150 Ω     | nécessaire | 130 dB SPL  | Plage des statiques : 8 à 32 mV/Pa (S19, S20). 150 à 200 Ω (S21).                                                                                                                             | A sensibilité, C SPL maximal          |
| Statique grande membrane | 25 mV/Pa    | 150 Ω     | nécessaire | 130 dB SPL  | Valeur typique des statiques : 20 à 30 mV/Pa (S19, S20).                                                                                                                                      | A sensibilité, C SPL maximal          |
| Ruban (passif)           | 0,5 mV/Pa   | 300 Ω     | **danger** | non limité  | Environ 0,5 mV/Pa (S20). Impédance non trouvée.                                                                                                                                               | A sensibilité, C impédance            |
| Cravate                  | 19 mV/Pa    | 140 Ω     | nécessaire | 126 dB SPL  | Moyenne de deux modèles de référence, en version filaire alimentée en 48 V : 20 et 17,8 mV/Pa ; 100 et 180 Ω ; 126 et 127 dB SPL à 1 % de distorsion. Choix des versions : partie 7, point 3. | B (moyenne de valeurs A), à confirmer |
| Serre-tête               | 6 mV/Pa     | 100 Ω     | nécessaire | 134 dB SPL  | Modèle de référence (omnidirectionnel) : 6 mV/Pa ; 134 dB SPL à 1 % de distorsion ; 100 Ω derrière l'adaptateur XLR (valeur publiée pour un modèle voisin du même fabricant).                 | A                                     |
| Surface                  | 3,8 mV/Pa   | 150 Ω     | nécessaire | 155 dB SPL  | Modèle de référence : -48,5 dBV/Pa ; 150 Ω ; 155 dB SPL à 1 % sur une charge de 2,5 kΩ ; alimentation fantôme obligatoire.                                                                    | A                                     |
| Col de cygne             | 18 mV/Pa    | 180 Ω     | nécessaire | 124 dB SPL  | Modèle de référence (capsule cardioïde) : -35 dBV/Pa ; 180 Ω ; 124 dB SPL à 1 % sur 1 kΩ ; alimentation fantôme obligatoire. Le PRD impose le 48 V (section 4).                               | A                                     |

Remarques :

- Le micro de surface de référence est un modèle conçu pour la grosse caisse : sa sensibilité (3,8 mV/Pa) est bien plus basse que celle des micros de surface de table de conférence (18 à 21 mV/Pa sur fiches produits).
- Le SPL maximal du dynamique chant et du ruban n'est pas publié par les fabricants : le simulateur ne le limite pas. Les fabricants ne mesurent pas le SPL maximal au même taux de distorsion (1 % ou 10 %) ; les valeurs retenues sont celles à 1 %.
- Alimentation fantôme P48 : 48 V ± 4 V (PRD, IEC 61938). Ce n'est pas une hypothèse.
- Le « danger » du 48 V sur un ruban est une exigence du PRD (section 4). Le moteur signale le défaut ; il ne simule pas la destruction du micro.

## 4. Boîtes de direct, entrées et sorties génériques

| Élément                        | Valeur                                                                                                | Origine                                                                                                                                                                                             | Fiabilité                           |
| ------------------------------ | ----------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------- |
| DI passive                     | Transformateur 10:1, soit -20,0 dB                                                                    | Rapports publiés : 10:1 et 12:1 ; « environ 20 dB » (S22, S23).                                                                                                                                     | A                                   |
| DI passive, impédance d'entrée | Calculée : 10² × impédance de l'entrée micro (200 kΩ sur une entrée de 2 kΩ)                          | Valeurs publiées : 140 à 150 kΩ (S22, S23, S24).                                                                                                                                                    | B                                   |
| DI active                      | Entrée 1 MΩ ; gain unité (0 dB) ; atténuateur 0, -20 ou -40 dB ; niveau maximal +9 dBu ; sortie 150 Ω | Modèle de référence désigné par Hervé : 1 MΩ, gain unité, atténuateur à trois positions, entrée maximale de +9, +29 et +49 dBu selon l'atténuateur. Impédance de sortie non publiée : 150 Ω gardés. | A, sauf C pour la sortie            |
| DI active, alimentation        | 48 V nécessaire                                                                                       | Le modèle de référence accepte une alimentation fantôme de 20 à 48 V ou une pile de 9 V. Au lot L1, seule l'alimentation fantôme est simulée.                                                       | A, simplifié                        |
| Entrée micro d'une console     | 2 kΩ                                                                                                  | 1,5 à 3 kΩ (S21, S22). Au moins 1 kΩ pour un micro de 200 Ω (IEC 61938, édition 1996).                                                                                                              | A                                   |
| Entrée ligne                   | 10 kΩ ; niveau maximal +22 dBu                                                                        | 10 kΩ (S21) ; au moins 10 kΩ (IEC 61938, édition 1996). +22 dBu : réponse D.                                                                                                                        | A impédance, H niveau maximal       |
| Entrée instrument              | 1 MΩ                                                                                                  | Au moins 470 kΩ, typiquement plus de 1 MΩ (S21).                                                                                                                                                    | A                                   |
| Sortie ligne professionnelle   | 100 Ω ; niveau nominal +4 dBu ; niveau maximal +22 dBu                                                | 150 Ω ou moins (S21). +4 dBu : PRD, conventions. +22 dBu : réponse D.                                                                                                                               | A impédance, PRD nominal, H maximal |
| Splitter passif                | Une sortie directe et une sortie isolée par transformateur 1:1                                        | PRD, section 4 (« transformateur de split »). Validé par Hervé le 14/12/2026.                                                                                                                       | H                                   |
| Câbles et multipaires          | Sans perte                                                                                            | PRD, section 4 : la longueur sert à la faisabilité, pas aux pertes.                                                                                                                                 | PRD                                 |

Deux simplifications sur la DI active : sur le modèle de référence, l'atténuateur fait tomber l'impédance d'entrée de 1 MΩ à 47 kΩ ; le simulateur garde 1 MΩ dans les trois positions. Et la pile n'est pas simulée au lot L1.

## 5. Ce que donnent ces valeurs : chaînes types

Chaînes calculées avec les valeurs ci-dessus : entrée micro de 2 kΩ, loi en 1/r, et gain nécessaire pour amener la crête à -12 dBFS (ce qui correspond à +6 dBu, avec l'alignement où -18 dBFS correspond à 0 dBu).

| Chaîne                                                                | Crête à la capsule (dB SPL) | Crête à l'entrée micro (dBu) | Gain pour une crête à -12 dBFS (dB) |
| --------------------------------------------------------------------- | --------------------------- | ---------------------------- | ----------------------------------- |
| Voix parlée normale, dynamique chant (1,85 mV/Pa, 300 Ω) à 0,10 m     | 94,0                        | -53,7                        | 59,7                                |
| Voix parlée détendue, dynamique chant à 0,10 m                        | 88,0                        | -59,7                        | 65,7                                |
| Voix parlée normale, col de cygne (18 mV/Pa, 180 Ω) à 0,30 m          | 84,5                        | -43,0                        | 49,0                                |
| Voix parlée normale, cravate (19 mV/Pa, 140 Ω) à 0,20 m               | 88,0                        | -38,8                        | 44,8                                |
| Voix parlée normale, serre-tête (6 mV/Pa, 100 Ω) à 0,05 m             | 100,0                       | -36,6                        | 42,6                                |
| Voix chantée moyenne, dynamique chant à 0,05 m                        | 117,0                       | -30,6                        | 36,6                                |
| Voix chantée forte, dynamique chant à 0,05 m                          | 124,0                       | -23,6                        | 29,6                                |
| Caisse claire forte, dynamique instrument (1,5 mV/Pa, 150 Ω) à 0,05 m | 146,0                       | -2,9                         | 8,9                                 |
| Tom fort, dynamique instrument à 0,05 m                               | 136,0                       | -12,9                        | 18,9                                |
| Grosse caisse forte, micro de surface (3,8 mV/Pa, 150 Ω) à 0,05 m     | 140,0                       | -0,8                         | 6,8                                 |
| Grosse caisse forte, dynamique instrument à 0,05 m                    | 140,0                       | -8,9                         | 14,9                                |
| Cymbale forte, statique petite membrane (10 mV/Pa, 150 Ω) à 0,50 m    | 111,0                       | -21,4                        | 27,4                                |
| Ampli guitare moyen, dynamique instrument à 0,05 m                    | 136,0                       | -12,9                        | 18,9                                |
| Guitare acoustique moyenne, statique petite membrane à 0,30 m         | 98,5                        | -34,0                        | 40,0                                |
| Saxophone fort, dynamique instrument à 0,30 m                         | 118,5                       | -30,4                        | 36,4                                |
| Guitare électrique passive moyenne, DI passive 10:1                   | sans objet                  | -30,4                        | 36,4                                |
| Clavier moyen, DI active sans atténuateur                             | sans objet                  | -0,6                         | 6,6                                 |
| Clavier moyen, DI active, atténuateur de -20 dB                       | sans objet                  | -20,6                        | 26,6                                |

Les lignes de batterie sont calculées avec la lecture « crête » des repères d'Hervé. Avec l'autre lecture (repères pris comme niveaux moyens, auxquels s'ajoutent 20 dB de crête), on obtient à 0,05 m : caisse claire 161 dB SPL en crête et +12,1 dBu en sortie du micro ; tom 154 dB SPL et +5,1 dBu ; grosse caisse 160 dB SPL et +19,2 dBu sur le micro de surface. C'est ce qui motive la question du point 1 de la partie 7.

## 6. Ce qu'aucun document officiel ne fixe : réponses d'Hervé (14/12/2026, D-028)

| Question                                             | Réponse                                                                                                                  |
| ---------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------ |
| A. Fenêtre cible de crête en analogique              | 0 à +9 dBu, pour respecter l'ITU-R BS.645 (niveau maximal permis à 9 dB au-dessus du niveau d'alignement)                |
| B. Signal entre le haut de la cible et la saturation | État « correct », avec l'avertissement « marge réduite »                                                                 |
| C. Seuil « trop faible »                             | Crête sous -18 dBFS, ou sous 0 dBu en analogique ; jugé seulement sur les points de niveau ligne                         |
| D. Écrêtage des étages analogiques                   | +22 dBu pour les entrées et sorties ligne professionnelles génériques ; valeur portée par chaque port (`maxLevel`)       |
| E. Liaison asymétrique signalée                      | Au-delà de 6 m                                                                                                           |
| F. Défaut d'impédance                                | Charge inférieure à 5 fois l'impédance de source (perte de plus de 1,6 dB)                                               |
| G. Modèles                                           | Loi en 1/r jusqu'à 0,05 m ; transformateur idéal ; sorties en parallèle calculées (chaque sortie débite dans les autres) |

Conséquence de la réponse A : la fenêtre cible diffère selon le domaine. En numérique, -18 à -6 dBFS (PRD). En analogique, 0 à +9 dBu, ce qui correspond à -18 à -9 dBFS.

### Simplifications retenues

Elles sont écrites dans le contrat du lot (`docs/lots/L1-contrat.md`, partie 1.4), consignées dans `docs/DECISIONS.md` (D-033), marquées `HYPOTHÈSE DU SIMULATEUR` dans le code, et seront signalées dans le Mémo.

Niveaux et impédances :

- Une liaison entre un port symétrique et un port asymétrique ne change pas le niveau.
- Avant le lot L3 (moteur de mixage), les signaux ne sont pas additionnés : un port qui en reçoit plusieurs affiche le plus fort.
- Un micro capte une seule source : placé devant plusieurs, il capte la plus forte à sa capsule.
- Une sortie dont l'impédance n'est pas décrite est une source de tension parfaite (0 Ω) ; une entrée dont l'impédance n'est pas décrite ne charge pas la source.
- Dans un appareil passif, un gain ou un atténuateur est un rapport de tension idéal : les impédances sont ramenées par le carré du rapport, comme pour un transformateur.

Analogique et numérique :

- Un câble entre un port analogique et un port numérique, ou vers un port sans niveau audio, ne transporte aucun signal : la conversion se fait dans un appareil, jamais dans un câble.
- Un appareil actif qui relie les deux domaines sans que sa description nomme le convertisseur convertit quand même, par l'alignement (-18 dBFS correspond à 0 dBu). Le catalogue refuse une telle description.
- Une source posée sur un port numérique est convertie par l'alignement.
- Un convertisseur placé sur un signal déjà dans le domaine d'arrivée est sans effet. Le catalogue refuse une telle description.

Parcours du signal :

- Une coupure active dans un appareil passif ouvre le chemin : rien ne passe, et les points en aval sont à l'état « coupure ».
- Un signal ne repasse pas deux fois par le même point de son trajet : une boucle ne tourne pas sans fin.
- Une boucle de transformateurs dont les rapports ne se referment pas donne un résultat stable, mais sans valeur physique. Aucun défaut du PRD ne s'y prête ; aucun n'est ajouté.

Branchement :

- Règle mécanique des connecteurs : un jack TS entre dans une embase TRS et inversement ; une fiche speakON NL2 entre dans une embase NL4, pas l'inverse ; une fiche RJ45 nue entre dans une embase etherCON, pas l'inverse.
- Un câble que l'on déplace n'occupe pas le port qu'il quitte.

Précisions ajoutées après les relectures du 14/12/2026 :

- Le clavier sort un signal de niveau ligne, asymétrique. L'entrée de la boîte de direct active admet les niveaux instrument et ligne (D-035).
- Le moteur refuse un réglage hors des bornes de son appareil et une longueur de câble négative (D-037).

## 7. Trois points confirmés par Hervé le 16/12/2026

Hervé a confirmé les trois lectures retenues (D-040) : les repères de batterie sont des niveaux de crête ; le dynamique chant garde 1,85 mV/Pa ; le micro cravate garde 19 mV/Pa. Les questions posées sont gardées ci-dessous pour mémoire.

1. **Batterie : crête ou moyenne ?** Tes repères (caisse claire 115 à 120, tom 105 à 110, cymbale 105, grosse caisse 140 à la peau) sont-ils des niveaux de crête, ou des niveaux moyens auxquels s'ajoute la crête ? **Lecture retenue en attendant : crête.** Elle recoupe la valeur publiée (120 dB crête à 1 m pour une caisse claire) et donne des niveaux plausibles en sortie de micro (partie 5). L'autre lecture donne jusqu'à +19 dBu en sortie de micro.
2. **Dynamique chant : 1,85 ou 1,6 mV/Pa ?** La fiche de gamme et la page produit du fabricant donnent -54,5 dBV/Pa (1,85 mV/Pa) ; sa notice en ligne de 2024 donne -56,0 dBV/Pa (1,6 mV/Pa), qui est aussi la valeur de son dynamique instrument. **Valeur retenue en attendant : 1,85 mV/Pa.** L'écart est de 1,5 dB.
3. **Cravate : quelles versions moyenner ?** Les deux fabricants ont chacun des versions de sensibilité normale et réduite, filaires ou pour émetteur. **Moyenne retenue en attendant : 19 mV/Pa**, celle des deux versions filaires de sensibilité normale (20 et 17,8 mV/Pa). La moyenne des huit versions relevées serait de 11 mV/Pa.

## 8. Écart relevé entre le PRD et un texte officiel

Le PRD (section 6) cite EBU R 128 dans sa version 4 : « -23 LUFS, tolérance ±0,5 LU hors direct ». La version en vigueur (v5, novembre 2023) écrit : -23,0 LUFS, tolérance de ±0,2 LU pour les erreurs de mesure, et ±1,0 LU pour les programmes en direct. Ce point ne touche pas le lot L1 (la sonie n'y est pas calculée). Il est noté au point ouvert O-11 pour qu'Hervé tranche avant la rédaction du Mémo.

## 9. Limites de la recherche

- Le décret n° 2017-1244 n'a pas pu être lu sur Légifrance (accès refusé à l'outil) : ses valeurs viennent d'une source secondaire et du PRD.
- L'IEC 61938:2018 et l'IEC 60268-4:2018 sont payantes : les valeurs viennent de l'édition 1996 de la première et d'aperçus.
- Les ouvrages de référence (Davis et Patronis, Ballou, Eargle, Meyer) n'ont pas pu être ouverts.
- Sans source publiée : ampli guitare et ampli basse, guitare acoustique, niveau moyen du piano, facteur de crête du chant et des percussions.
- Modèles de référence : SPL maximal des dynamiques chant et instrument de référence non publié ; impédance de sortie de la boîte de direct active non publiée ; impédance du serre-tête derrière son adaptateur XLR publiée pour un modèle voisin seulement.
