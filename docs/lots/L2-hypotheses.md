# Lot L2 : valeurs et hypothèses du simulateur

**Statut** : validé par Hervé le 17/12/2026 (D-042), sans correction. Les six points de la partie 12 sont acceptés.

Ce document propose les valeurs des équipements ajoutés au lot L2 (D-041), les longueurs des câbles, le plan par défaut et trois réglages du moteur. Il s'appuie sur `docs/lots/L2-recherche-valeurs.md` (recherche du 16/12/2026) ; les repères S1, S7, etc. renvoient à la liste de ses sources. Aucun nom de marque n'apparaîtra dans l'application ni dans les données (D-030).

Rappel des conventions (PRD) : 0 dBu = 0,775 V eff. ; 0 dBV = 1 V eff. ; ligne professionnelle à +4 dBu, soit 1,23 V eff. ; ligne grand public à -10 dBV, soit 0,316 V eff. ; -18 dBFS correspond à 0 dBu ; 94 dB SPL = 1 Pa.

## Comment lire les tableaux

| Indice | Signification                                                                              |
| ------ | ------------------------------------------------------------------------------------------ |
| A      | Valeur lue dans une source publiée (norme, article, document technique, fiche fabricant).  |
| B      | Valeur calculée ou arrondie par moi à partir d'une valeur sourcée ; le calcul est indiqué. |
| C      | Aucune source trouvée : valeur proposée par analogie.                                      |
| H      | Valeur donnée par Hervé, ou reprise d'une de ses réponses du lot L1.                       |

Limite à connaître : les trois normes de l'IEC consultées l'ont été dans des éditions antérieures à celles en vigueur (IEC 61938 de 1996, IEC 60268-3 de 2000, IEC 60268-5 de 2003). Les éditions actuelles sont payantes et n'ont pas été lues. Le texte d'AES2 n'a pas pu être lu.

---

## 1. Amplificateur 2 canaux

Formules : P = U² / R ; niveau en dBu = 20 log (U / 0,775) ; sensibilité (dBu) = sortie maximale (dBu) - gain (dB).

| Élément                  | Valeur proposée                                  | Origine                                                                                                                              | Fiabilité |
| ------------------------ | ------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------ | --------- |
| Puissance par canal      | 500 W sous 8 Ω                                   | Trois fiches lues donnent 200 à 1000 W sous 8 Ω ; 500 W est une valeur publiée par deux fabricants (S7, S11).                        | A         |
| Niveau de sortie maximal | +38,2 dBu (63,2 V eff.)                          | Calcul : U = √(500 × 8) = 63,2 V ; 20 log (63,2 / 0,775) = 38,2 dBu.                                                                 | B         |
| Gain en tension          | 32 dB (× 40), fixe                               | Réglage publié par deux fabricants : 26 ou 32 dB (S7, S11). Aucune norme lue ne fixe ce gain.                                        | A         |
| Sensibilité              | +6,2 dBu (1,59 V eff.)                           | Calcul : 38,2 - 32. Formule vérifiée sur une fiche : 1000 W sous 8 Ω et 32 dB sont publiés à +9,3 dBu, pour +9,2 dBu calculés (S11). | B         |
| Atténuateur par canal    | de -40 à 0 dB, par pas de 1 dB ; 0 dB par défaut | Aucune source pour la plage. La position « fermé » (panne du PRD, section 7) viendra avec la face avant de l'ampli, au lot L5.       | C         |
| Entrées                  | 2 XLR 3 points femelles, symétriques, 20 kΩ      | 20 kΩ en symétrique sur deux fiches (S7, S11) ; au moins 10 kΩ (IEC 61938, édition 1996).                                            | A         |
| Niveau d'entrée maximal  | +22 dBu                                          | +22 dBu et +24 dBu sur les fiches lues (S7, S11). +22 dBu est aussi la valeur des entrées ligne du simulateur (lot L1, réponse D).   | A         |
| Sorties                  | 2 speakON 4 points, signal sur 1+ et 1-          | Brochage publié par le fabricant du connecteur (S21).                                                                                | A         |
| Impédance de sortie      | 0,04 Ω                                           | Calcul : facteur d'amortissement de 200 sous 8 Ω (S9), soit 8 / 200. Les fabricants publient le facteur, pas l'impédance.            | B         |

Au lot L2, l'ampli écrête quand la crête atteint +38,2 dBu en sortie, quelle que soit la charge. La charge minimale, la puissance sous 4 Ω et le mode pont viennent au lot L5 (PRD, section 11).

## 2. Enceinte passive et retour de scène passif

| Élément                | Valeur proposée                         | Origine                                                                                                                                                                                      | Fiabilité |
| ---------------------- | --------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------- |
| Impédance nominale     | 8 Ω                                     | 8 Ω sur les 12 fiches lues (S17 à S20). Valeur préférée de la norme, avec 4 et 16 Ω (IEC 61938, édition 1996).                                                                               | A         |
| Sensibilité            | 96 dB SPL (1 W, 1 m)                    | 94 à 98 dB sur les fiches de modèles 2 voies de 12 pouces (S17 à S20). Définition : IEC 60268-5, clause 20.3 (édition 2003).                                                                 | A         |
| Puissance admissible   | 250 W                                   | Puissance de bruit (IEC 60268-5, clause 18.1) : 150 à 250 W sur les fiches lues. Les fiches en déduisent la puissance « programme » (× 2, soit 500 W) et « crête » (× 4, soit 1000 W) (S14). | A         |
| SPL maximal à 1 m      | 126 dB SPL en crête                     | Calcul des fiches : sensibilité + 10 log (puissance crête) = 96 + 30. Ce n'est pas une mesure. Utilisé à partir du lot L5.                                                                   | B         |
| Entrée                 | 1 speakON 4 points, signal sur 1+ et 1- | Fiches lues (S18, S19). L'embase de renvoi vers une seconde enceinte viendra au lot L5, avec le calcul de charge.                                                                            | A         |
| Retour de scène passif | Mêmes valeurs que l'enceinte passive    | Les fiches lues donnent les mêmes grandeurs électriques aux deux ; seules la forme du coffret et la directivité changent (S17, S19).                                                         | A         |

L'ampli proposé (500 W sous 8 Ω) vaut la puissance « programme » de l'enceinte, soit deux fois sa puissance de bruit. C'est la recommandation de deux fabricants (S14, S16) et le haut de la plage d'un troisième (S17). Les sources ne s'accordent pas : la norme de 1996 demande, en sonorisation, un ampli au plus égal à la puissance à long terme de l'enceinte (S1, clause 9.3.2).

## 3. Enceinte active

| Élément                 | Valeur proposée                                | Origine                                                                                                                                       | Fiabilité |
| ----------------------- | ---------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------- | --------- |
| Entrée                  | XLR 3 points femelle, symétrique, niveau ligne | Fiches lues (S23, S24, S25).                                                                                                                  | A         |
| Impédance d'entrée      | 10 kΩ                                          | Au moins 10 kΩ pour une enceinte à ampli intégré (IEC 61938, édition 1996) ; 12 kΩ sur la seule fiche lue qui la donne (S23).                 | B         |
| Niveau d'entrée maximal | +22 dBu                                        | +24 dBu sur la fiche lue (S23). +22 dBu gardés, comme pour toutes les entrées ligne du simulateur (lot L1, réponse D).                        | H         |
| Sortie de renvoi        | XLR 3 points mâle, en parallèle sur l'entrée   | Fiches lues (S23, S25). Elle sert à chaîner une seconde enceinte.                                                                             | A         |
| SPL maximal à 1 m       | 132 dB SPL en crête                            | 131 à 134 dB sur les fiches de modèles de 12 pouces (S23, S24, S25). Utilisé à partir du lot L5, avec le réglage de niveau et la sensibilité. | A         |

Au lot L2, l'enceinte active reçoit un signal et le renvoie ; son réglage de niveau et son ampli interne viennent au lot L5.

## 4. Entrées génériques ajoutées

Elles tiennent lieu de console jusqu'au lot L3, comme les entrées micro et ligne du lot L1. Leur sortie est une sortie ligne professionnelle : 100 Ω, +4 dBu nominal, +22 dBu maximal ; leur gain se règle comme celui des entrées du lot L1.

| Élément                                    | Valeur proposée                                 | Origine                                                                                                                                                                  | Fiabilité                 |
| ------------------------------------------ | ----------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------- |
| Entrée ligne grand public : connecteurs    | 1 RCA et 1 mini-jack 3,5 mm, vers le même étage | Entrées courantes sur les petites consoles et les enceintes actives (S23, S27). Si les deux sont branchées, le signal le plus fort est retenu (pas de mélange avant L3). | A connecteurs, C le reste |
| Entrée ligne grand public : impédance      | 10 kΩ                                           | 10 kΩ sur une console lue (S27) ; au moins 22 kΩ dans la norme de 1996 (S1) ; 10 à 47 kΩ en usage (S32).                                                                 | A                         |
| Entrée ligne grand public : niveau nominal | -10 dBV (0,316 V eff., soit -7,8 dBu)           | Convention du PRD. La norme de 1996 donne 0,5 V ; la console lue annonce -10 dBu.                                                                                        | PRD                       |
| Entrée ligne grand public : niveau maximal | +11,2 dBu (2,8 V eff.)                          | Surcharge d'au moins 2,8 V (IEC 61938, édition 1996, tableau 2a) ; +10 dBu sur la console lue (S27).                                                                     | A                         |
| Entrée instrument : connecteur             | Jack 6,35 mm asymétrique                        | Usage.                                                                                                                                                                   | A                         |
| Entrée instrument : impédance              | 1 MΩ                                            | Au moins 470 kΩ, en général plus de 1 MΩ (lot L1).                                                                                                                       | A                         |
| Entrée instrument : niveau maximal         | +17 dBu                                         | Une seule fiche lue (S30) ; +12 dBu sur une seconde source non ouverte.                                                                                                  | A, source unique          |
| Entrée instrument : signaux admis          | Instrument et ligne                             | La fiche lue nomme cette entrée « instrument ou ligne » (S30). Même règle que la boîte de direct active (D-035).                                                         | A                         |

## 5. Ordinateur (sortie casque)

| Élément             | Faible  | Moyen   | Fort   | Facteur de crête | Impédance de sortie | Origine                                                                                                                                                                                       | Fiabilité                  |
| ------------------- | ------- | ------- | ------ | ---------------- | ------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------- |
| Niveau moyen à vide | -26 dBu | -16 dBu | -6 dBu | 10 dB            | 10 Ω                | Fort (volume au maximum) : la crête atteint +4 dBu ; 1,2 V eff. (+3,8 dBu) publiés pour un signal pleine échelle (S34). Impédance : moins de 24 Ω (S34), moins de 10 Ω le plus souvent (S35). | A pour le fort, C le reste |

Connecteur : mini-jack 3,5 mm. Les deux valeurs lues viennent d'un seul constructeur. Les trois niveaux correspondent au réglage de volume, comme pour le smartphone du lot L1.

## 6. Boîtier de scène et multipaire analogiques

| Élément                | Valeur proposée                                                         | Origine                                                                                                                    | Fiabilité |
| ---------------------- | ----------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------- | --------- |
| Format                 | 8 départs et 4 retours                                                  | Le PRD demande 8 à 48 voies. Format 8/4 au catalogue lu (S37). Un format plus grand s'ajoutera par les données, sans code. | A         |
| Longueur du multipaire | 30 m                                                                    | 15 m et 30 m au catalogue lu pour ce format (S37).                                                                         | A         |
| Boîtier, sur scène     | Départs 1 à 8 sur XLR femelles ; retours A à D sur XLR mâles            | Fiche lue (S38). Le repérage des retours par des lettres vient de fiches de revendeurs non ouvertes.                       | A ; C     |
| Éclaté, en régie       | Départs 1 à 8 sur XLR mâles ; retours A à D sur XLR femelles            | Déduit du sens habituel des XLR ; aucune source lue ne l'écrit.                                                            | C         |
| Comportement           | Liaison directe voie par voie, sans perte ; le 48 V de la console passe | PRD, section 4 (câbles sans perte).                                                                                        | PRD       |

Le boîtier et l'éclaté se posent séparément sur le plan ; ils ne peuvent pas s'éloigner de plus de 30 m.

## 7. Splitter actif

| Élément              | Valeur proposée                                   | Origine                                                                                                            | Fiabilité             |
| -------------------- | ------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------ | --------------------- |
| Entrée               | XLR femelle, niveau micro, 2 kΩ                   | « Supérieure à 2 kΩ » sur la notice lue (S40).                                                                     | A                     |
| Sorties              | 3 XLR mâles, niveau micro, 50 Ω                   | 50 Ω sur la notice lue, qui a 4 sorties par voie (S40). Trois sorties proposées : façade, retours, enregistrement. | A impédance, C nombre |
| Gain                 | 0 dB                                              | Gain unité par défaut sur la notice lue (S40). L'amplification commutable de +30 dB n'est pas reprise.             | A                     |
| Niveau maximal       | +21 dBu, en entrée et en sortie                   | Notice lue (S40).                                                                                                  | A                     |
| Alimentation fantôme | Fournie par le splitter, par un interrupteur 48 V | Notice lue (S40). Le 48 V d'une console branchée sur une sortie n'atteint pas le micro (S43).                      | A                     |

Une seule notice de splitter actif a été lue. Différence avec le splitter passif du lot L1 : le micro ne voit qu'une entrée, quel que soit le nombre de consoles ; avec le passif, c'est la console de la sortie directe qui fournit le 48 V.

## 8. Câbles : modèles ajoutés et longueurs

Longueurs relevées sur le catalogue d'un fabricant européen de câbles (S48), sauf mention. Un seul catalogue a été lu.

| Câble                                         | Longueurs proposées (m)         | Origine                                                                                   | Fiabilité |
| --------------------------------------------- | ------------------------------- | ----------------------------------------------------------------------------------------- | --------- |
| XLR 3 points                                  | 1 ; 2,5 ; 5 ; 10 ; 15 ; 20 ; 30 | Toutes au catalogue lu.                                                                   | A         |
| Jack 6,35 mm asymétrique (TS)                 | 1,5 ; 3 ; 6 ; 9                 | Toutes au catalogue lu. 9 m dépasse la limite de 6 m du simulateur : l'erreur est voulue. | A         |
| Jack 6,35 mm symétrique (TRS)                 | 1,5 ; 3 ; 6 ; 9                 | Toutes au catalogue lu.                                                                   | A         |
| Mini-jack 3,5 mm                              | 0,6 ; 1,5 ; 3                   | Toutes au catalogue lu.                                                                   | A         |
| RCA                                           | 0,6 ; 1,5 ; 3 ; 6               | Toutes au catalogue lu.                                                                   | A         |
| USB (A vers B)                                | 1 ; 2 ; 3                       | Aucun relevé.                                                                             | C         |
| Enceinte, speakON 2 points (ajouté)           | 1,5 ; 3 ; 5 ; 10 ; 15 ; 20      | Toutes au catalogue lu.                                                                   | A         |
| Enceinte, speakON 4 points (ajouté)           | 5 ; 10 ; 15 ; 20                | Toutes au catalogue lu.                                                                   | A         |
| Adaptateur XLR femelle vers jack TRS (ajouté) | 1,5 ; 3 ; 6                     | Au catalogue lu.                                                                          | A         |
| Adaptateur jack TRS vers XLR mâle (ajouté)    | 1,5 ; 3 ; 6                     | Sens non relevé ; mêmes longueurs que le précédent.                                       | C         |
| Mini-jack vers RCA (ajouté)                   | 0,9 ; 1,5 ; 3 ; 6               | Toutes au catalogue lu.                                                                   | A         |

Une fiche speakON 2 points entre dans une embase 4 points ; l'inverse est impossible (règle du lot L1, confirmée par S21). Une liaison stéréo (mini-jack, paire de RCA) est traitée comme un seul signal par connecteur : hypothèse du simulateur.

## 9. Plan par défaut : « Petite salle »

Ce sont des dimensions de décor, sans valeur technique. Elles sont choisies pour que le plan tienne en entier dans une fenêtre de 1280 × 720.

| Élément | Dimensions proposées                                                    |
| ------- | ----------------------------------------------------------------------- |
| Plan    | 16 m de large, 12 m de profondeur                                       |
| Scène   | 10 m × 4 m, en haut, centrée                                            |
| Salle   | 16 m × 8 m, devant la scène                                             |
| Régie   | 3 m × 2 m, au fond de la salle, centrée, à environ 6 m du bord de scène |
| Grille  | pas de 0,25 m                                                           |

## 10. Réglages du moteur et simplifications

| Réglage ou règle                      | Proposition                                                                                                                      | Origine                                                                                                                                                                                             | Fiabilité |
| ------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------- |
| Avertissement « source chargée »      | Charge inférieure à 5 fois l'impédance de la source (perte de plus de 1,6 dB)                                                    | Ta réponse du 16/12/2026 (D-041) : ce cas devient un avertissement. Le rapport 5 reste celui du lot L1 (réponse F).                                                                                 | H         |
| Défaut d'impédance                    | Charge inférieure à l'impédance de la source (rapport inférieur à 1 : plus de 6 dB perdus, soit plus de la moitié de la tension) | Aucune source lue ne donne de seuil de « problème ». Le rapport 1 est le cas des impédances égales : 6 dB de perte (S49). Exemple visé : une guitare passive de 10 kΩ sur une entrée micro de 2 kΩ. | C         |
| Distance maximale de visée d'un micro | 10 m                                                                                                                             | Aucune source. Borne de saisie ; la loi en 1/r s'applique sur toute la plage.                                                                                                                       | C         |
| Distance entre un micro et sa source  | Saisie dans l'inspecteur, de 0,05 m à 10 m ; elle ne dépend pas des positions sur le plan                                        | Une prise à 5 cm ne se dessine pas à l'échelle d'une salle.                                                                                                                                         | C         |
| Faisabilité d'un câble                | Le câble convient si sa longueur est au moins égale à la distance en ligne droite entre les deux appareils                       | PRD, section 4 : « un câble de 10 m ne relie pas deux points à 25 m ». Le cheminement réel et le mou ne sont pas simulés.                                                                           | C         |

Chacune de ces règles sera marquée « hypothèse du simulateur » dans les données, dans le code et dans le Mémo.

## 11. Ce que donnent ces valeurs : chaînes types

Calculs avec les valeurs ci-dessus et celles du lot L1. Les niveaux sont des niveaux de crête.

| Chaîne                                                                                                        | Résultat                                                                                                                               |
| ------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------- |
| Voix chantée forte, dynamique chant à 0,05 m, entrée micro réglée pour +6 dBu, ampli à 0 dB, enceinte passive | Entrée de l'ampli : +5,96 dBu. Bornes de l'enceinte : +37,9 dBu, soit 60,9 V et 464 W en crête. L'ampli n'écrête pas (limite à +38,2). |
| La même, entrée micro réglée pour +9 dBu (haut de la fenêtre cible)                                           | L'ampli écrêterait : +40,9 dBu demandés pour +38,2 possibles. Il faut fermer l'atténuateur de 3 dB.                                    |
| Source à +4 dBu en crête, ampli à 0 dB                                                                        | +35,9 dBu aux bornes de l'enceinte, soit 48,4 V et 293 W.                                                                              |
| Guitare passive moyenne, boîte de direct passive, entrée micro réglée pour +6 dBu, ampli, enceinte            | Mêmes niveaux que la première ligne après l'entrée micro (gain de 36,4 dB, lot L1).                                                    |
| Ordinateur au volume fort, entrée ligne grand public                                                          | +3,99 dBu en crête à l'entrée (perte de 0,01 dB). Gain de 2 dB pour +6 dBu en sortie.                                                  |
| Erreur : guitare passive (10 kΩ) sur une entrée micro de 2 kΩ                                                 | Perte de 15,6 dB. Défaut d'impédance (rapport 0,2) et défaut de niveau inadapté.                                                       |
| Micro de 300 Ω sur un splitter passif vers deux entrées de 2 kΩ                                               | Charge de 1 kΩ, rapport 3,3, perte de 2,3 dB : avertissement « source chargée », plus de défaut (D-041).                               |

## 12. Ce que je te demande de valider

1. **Ampli** : 500 W sous 8 Ω par canal, gain fixe de 32 dB (sensibilité de +6,2 dBu), atténuateur ouvert en grand par défaut.
2. **Enceinte passive et retour** : 8 Ω, 96 dB SPL (1 W, 1 m), 250 W (500 W programme, 1000 W crête).
3. **Enceinte active, entrées génériques, ordinateur** : parties 3, 4 et 5.
4. **Boîtier de scène 8/4 avec 30 m de multipaire, et splitter actif à 3 sorties** : parties 6 et 7.
5. **Longueurs des câbles et plan « Petite salle »** : parties 8 et 9.
6. **Défaut d'impédance** sous le rapport 1 (charge inférieure à l'impédance de la source), avertissement entre 1 et 5 ; distance de visée jusqu'à 10 m ; faisabilité d'un câble en ligne droite : partie 10.

## 13. Limites de la recherche

- Normes lues dans des éditions antérieures à celles en vigueur ; AES2 non lue.
- Une seule notice de splitter actif, une seule fiche pour le niveau maximal d'une entrée instrument, un seul constructeur pour la sortie casque d'ordinateur, un seul catalogue de câbles.
- Le SPL maximal des enceintes passives publié par les fabricants est un calcul, pas une mesure.
- Les sources se contredisent sur la puissance d'ampli à associer à une enceinte (1 à 2 fois sa puissance de bruit).
