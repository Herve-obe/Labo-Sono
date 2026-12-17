# Lot L2 : amplificateurs, enceintes, entrées, boîtiers de scène, câbles et adaptation en tension (recherche du 16/12/2026)

Document de travail interne : il cite des noms de fabricants et de produits comme sources documentaires ; aucun de ces noms ne doit apparaître dans l'application.

## Méthode et limites

Recherche web seule. Aucun autre fichier du dépôt n'a été modifié. Les recherches n'ont employé que des termes techniques.

Indice de fiabilité de chaque ligne :

- **A** : norme ou texte officiel lu directement.
- **B** : documentation de fabricant ou article de référence lu directement.
- **C** : recoupement de sources secondaires (résumé de recherche, page non ouverte, forum).
- **H** : hypothèse sans source.

Mention ajoutée quand elle compte :

- **calcul** : valeur que j'ai déduite d'une valeur sourcée, par une formule rappelée dans le texte. Ce n'est pas une valeur publiée.
- **Lu (PDF)** : PDF téléchargé, texte extrait et lu. Pour les normes numérisées, les tableaux décisifs ont été relus sur l'image de la page.
- **Lu (page)** : page web téléchargée et convertie en texte. Deux pages (S12 et S16) n'ont été lues que par un outil de résumé automatique : leurs citations sont à revérifier à l'écran.

Ce que j'ai pu lire des normes demandées :

| Norme                       | Ce qui a été lu                                                                                                                                                                                            | Ce qui n'a pas été lu                                                               |
| --------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------- |
| IEC 60268-3 (amplis)        | Édition 3 (2000), texte entier accessible dans IS 15596 (Part 3):2005, adoption indienne à l'identique [S2]. Lues : clauses 14.5 à 14.7 et 14.10. Édition 5.0 (2018) : sommaire et avant-propos seuls [S3] | Le texte de l'édition 2018, en vigueur                                              |
| IEC 60268-5 (enceintes)     | Édition 3 (2003), texte entier accessible dans IS 15596 (Part 5):2005 [S4]. Lues : clauses 4, 16, 17, 18 et 20. Édition 3.1 (2003 + A1:2007) : sommaire et avant-propos seuls [S5]                         | L'amendement 1 de 2007                                                              |
| IEC 61938 (interconnexions) | Édition 1996, texte entier dans IS 15572:2005 [S1]. Relus pour ce lot : tableaux 2a, 2b, 6, 7, 8 et 9, clauses 4.1.1.1 et 9                                                                                | L'édition 3.0 (2018), en vigueur : seul son aperçu a été lu au lot L1               |
| AES2                        | Rien dans le texte. Le site de l'AES refuse l'accès (erreur 403) aux deux pages essayées. AES2-1984 n'est connue que par deux fabricants qui la résument [S15, S16]                                        | AES2-1984 et AES2-2012                                                              |
| AES48                       | Rien                                                                                                                                                                                                       | Non ouverte ; elle porte sur les blindages (lot L1), aucune valeur ne lui est prise |

Conséquence : toute valeur d'indice A tirée de S1, S2 ou S4 vient d'une **édition antérieure** à l'édition en vigueur. L'avant-propos de l'IEC 61938:2018 annonce que l'impédance de source recommandée et les tolérances ont changé (lot L1). Ces valeurs sont à confirmer si Hervé peut consulter les éditions récentes.

Autres échecs d'accès : fiche Electro-Voice ELX200-12 (403), guide Focusrite (403), note Jensen AN-005 de Whitlock (404), article AES de Brown et Whitlock sur les séparateurs (403), spécification PC 99 (410), pages de revendeurs américains (403). Rien ne leur est attribué directement.

## 1. Amplificateur de puissance, 2 canaux

### 1.1 Formules

- Puissance sur une charge résistive : P = U² / R, donc U = √(P × R), avec U en volts efficaces.
- Niveau en dBu : L = 20 log (U / 0,775). Niveau en dBV : L = 20 log (U / 1).
- Gain en tension : G = 20 log (Us / Ue), où Us est la tension de sortie et Ue la tension d'entrée.
- Sensibilité d'entrée : tension d'entrée qui donne la tension de sortie assignée. En niveaux : sensibilité (dBu) = sortie maximale (dBu) - gain (dB).

Exemple chiffré, 500 W sous 8 Ω (calcul) :

| Étape                                        | Résultat                           |
| -------------------------------------------- | ---------------------------------- |
| Tension de sortie                            | U = √(500 × 8) = 63,2 V eff.       |
| Niveau de sortie                             | 20 log (63,2 / 0,775) = +38,2 dBu  |
| Même niveau en dBV                           | +36,0 dBV                          |
| Courant dans la charge                       | 63,2 / 8 = 7,9 A eff.              |
| Sensibilité si le gain vaut 32 dB (× 40)     | 38,2 - 32 = +6,2 dBu, soit 1,59 V  |
| Sensibilité si le gain vaut 26 dB (× 20)     | 38,2 - 26 = +12,2 dBu, soit 3,17 V |
| Gain si la sensibilité vaut 0,775 V (0 dBu)  | 38,2 dB (× 81,6)                   |
| Gain si la sensibilité vaut 1,4 V (+5,1 dBu) | 33,1 dB (× 45,2)                   |
| Gain si la sensibilité vaut 1,228 V (+4 dBu) | 34,2 dB (× 51,5)                   |

Autres repères (calcul) : 1 W sous 8 Ω donne 2,83 V (+11,2 dBu) ; 250 W sous 8 Ω donne 44,7 V (+35,2 dBu) ; 1000 W sous 8 Ω donne 89,4 V (+41,2 dBu) ; 500 W sous 4 Ω donne 44,7 V (+35,2 dBu).

### 1.2 Les deux conventions : gain fixe ou sensibilité fixe

| Convention                                      | Ce qu'elle fixe                                                                                                      | Effet dans une gamme d'amplis                                                                                      | Source   | Indice             |
| ----------------------------------------------- | -------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------ | -------- | ------------------ |
| Gain fixe (26 dB ou 32 dB)                      | Le rapport sortie sur entrée. L'ampli se comporte en « bloc de gain »                                                | La sensibilité dépend de la puissance : plus l'ampli est puissant, plus il faut de tension d'entrée pour l'écrêter | S11, S12 | B                  |
| Sensibilité fixe (0,775 V, 1,4 V…)              | La tension d'entrée qui donne la pleine puissance                                                                    | Le gain dépend de la puissance : à réglage égal, un ampli deux fois plus puissant sort 3 dB de plus                | S9, S12  | B                  |
| Le commutateur ne change pas la sortie maximale | « The switch does not change the amplifier's maximum output voltage, but it does change the input voltage required » | Seule la tension d'entrée nécessaire change                                                                        | S12      | B (résumé d'outil) |
| Bruit                                           | Plus le gain est élevé, plus le bruit de fond du système monte                                                       | Crown annonce un rapport signal sur bruit inférieur de 6 dB en position 0,775 V par rapport à 1,4 V                | S9, S12  | B                  |

Valeurs publiées :

| Grandeur                                     | Plage publiée                                                                                                                                  | Valeur typique                          | Source                                         | Indice   |
| -------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------- | ---------------------------------------------- | -------- |
| Gain en tension, réglages proposés           | 26 dB et 32 dB, plus deux réglages à sensibilité fixe (+4 dBu et +14 dBu)                                                                      | 26 dB ou 32 dB                          | S11 (Yamaha, série PX, page lue le 16/12/2026) | B        |
| Gain en tension, amplis à gain propre        | 30 dB (× 31,6), 32 dB (× 40), 33 dB (× 46), 34 dB (× 50) selon le modèle                                                                       | 32 dB                                   | S7 (QSC, série RMX, fiche du 21/09/2001)       | B        |
| Sensibilité, amplis à sensibilité fixe       | 0,775 V ou 1,4 V, au choix                                                                                                                     | 1,4 V (réglage « normal » du fabricant) | S9, S10 (Crown, XLS DriveCore 2, 2015)         | B        |
| Sensibilité, amplis à gain propre            | 1,15 V (+3,4 dBu) à 1,23 V (+4,0 dBu), pour 8 Ω                                                                                                | environ 1,2 V                           | S7                                             | B        |
| Sensibilité selon la norme                   | f.é.m. minimale de source pour la sortie assignée : 1 V                                                                                        | 1 V                                     | S1 (IEC 61938:1996, tableau 9)                 | A (1996) |
| Sensibilité d'un même ampli selon le réglage | PX10 (1000 W sous 8 Ω) : +9,3 dBu à 32 dB ; +15,3 dBu à 26 dB ; +4 dBu (gain 37,3 dB) ; +14 dBu (gain 27,3 dB). PX3 (300 W) : +4,1 dBu à 32 dB | sans objet                              | S11                                            | B        |
| Autre réglage rencontré                      | Sensibilité fixe 1,2 V, ou gain 26 dB, ou gain 32 dB, sur un même commutateur                                                                  | sans objet                              | S12 ; notice QSC PL236A (résumé de recherche)  | B ; C    |
| Impédance d'entrée symétrique                | 20 kΩ en symétrique, 10 kΩ en asymétrique (deux fabricants concordants)                                                                        | 20 kΩ                                   | S7, S11                                        | B        |
| Impédance d'entrée selon la norme            | au moins 10 kΩ ; impédance de source assignée 1 kΩ                                                                                             | sans objet                              | S1, tableau 9                                  | A (1996) |
| Impédance d'entrée, Crown XLS                | non trouvé dans la fiche ni dans la notice lues                                                                                                |                                         |                                                |          |
| Niveau d'entrée maximal                      | 10 V eff., soit +22 dBu (« Input clipping ») ; +24 dBu (« Maximum input voltage »)                                                             | +22 à +24 dBu                           | S7 ; S11                                       | B        |
| Surcharge d'entrée selon la norme            | f.é.m. de surcharge d'au moins 8 V (+20,3 dBu, calcul) si l'ampli a une commande de volume                                                     | sans objet                              | S1, tableau 9, note 1                          | A (1996) |

Vérification de cohérence (calcul) : pour le PX10, 1000 W sous 8 Ω donne +41,2 dBu ; 41,2 - 32 = +9,2 dBu, le fabricant publie +9,3 dBu. Pour le RMX 2450, 500 W sous 8 Ω donne 63,2 V ; 63,2 / 50 = 1,26 V, le fabricant publie 1,23 V. Les formules du 1.1 décrivent donc bien les fiches lues.

### 1.3 Puissances et charges

| Modèle (source)     | 8 Ω, par canal | 4 Ω, par canal | 2 Ω, par canal | Pont sous 8 Ω    | Pont sous 4 Ω     | Conditions de mesure                                                     | Indice |
| ------------------- | -------------- | -------------- | -------------- | ---------------- | ----------------- | ------------------------------------------------------------------------ | ------ |
| QSC RMX 850 (S7)    | 200 W          | 300 W          | 430 W          | 600 W            | 830 W             | 1 kHz ; 0,1 % de distorsion (1 % à 2 Ω et en pont sous 4 Ω)              | B      |
| QSC RMX 1450 (S7)   | 280 W          | 450 W          | 700 W          | 900 W            | 1400 W            | idem                                                                     | B      |
| QSC RMX 2450 (S7)   | 500 W          | 750 W          | 1200 W         | 1500 W           | 2400 W            | idem                                                                     | B      |
| Crown XLS 1002 (S9) | 215 W          | 350 W          | 550 W          | 700 W            | 1100 W            | 1 kHz ; 0,5 % de distorsion                                              | B      |
| Crown XLS 1502 (S9) | 300 W          | 525 W          | 775 W          | 1050 W           | 1550 W            | idem                                                                     | B      |
| Crown XLS 2502 (S9) | 440 W          | 775 W          | 1200 W         | 1550 W           | 2400 W            | idem                                                                     | B      |
| Yamaha PX3 (S11)    | 300 W          | 500 W          | 300 W          | 600 W (un canal) | 1000 W (un canal) | 1 kHz ; salve de 20 ms sans écrêtage ; « Power Boost Mode » pour le pont | B      |
| Yamaha PX5 (S11)    | 500 W          | 800 W          | 500 W          | 800 W (un canal) | 1400 W (un canal) | idem (modèles 220 à 240 V)                                               | B      |
| Yamaha PX10 (S11)   | 1000 W         | 1200 W         | 700 W          | non proposé      | non proposé       | idem                                                                     | B      |

Constats, tous lus dans les fiches :

- Les chiffres ne sont pas comparables d'un fabricant à l'autre : taux de distorsion et durée de mesure diffèrent (0,1 %, 0,5 %, 1 %, salve de 20 ms).
- En passant de 8 Ω à 4 Ω, la puissance publiée n'est pas doublée : elle est multipliée par 1,2 à 1,75 selon le modèle. Une source de tension idéale la doublerait (P = U² / R).
- À 2 Ω, deux comportements opposés : la puissance monte encore (QSC, Crown) ou elle retombe au niveau de 8 Ω, voire dessous (Yamaha PX). Le simulateur ne peut donc pas déduire la puissance à 2 Ω de celle à 4 Ω.

| Grandeur                              | Plage publiée                                                                                                                                                                | Valeur typique                           | Source                      | Indice    |
| ------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------- | --------------------------- | --------- |
| Charge minimale par canal             | 2 Ω (puissance publiée à 2 Ω par les trois fabricants). QSC prévient qu'à 2 Ω un écrêtage fréquent ou prolongé peut déclencher la coupure de protection                      | 4 Ω en usage courant, 2 Ω toléré         | S7, S8, S9, S11             | B         |
| Charge minimale en pont               | 4 Ω : « 4 ohms is the minimum load impedance » ; « Do not use 2-ohm loads » ; « a single load of 4 Ω or greater »                                                            | 4 Ω, soit le double du minimum par canal | S8 ; S10                    | B         |
| Impédances de charge préférées        | 4 Ω, 8 Ω, 16 Ω                                                                                                                                                               | 8 Ω                                      | S1, clause 9.1 et tableau 6 | A (1996)  |
| Facteur d'amortissement               | supérieur à 300 sous 8 Ω, à 1 kHz et en dessous ; supérieur à 200 sous 8 Ω, de 10 à 400 Hz                                                                                   | 200 à 300                                | S7 ; S9                     | B         |
| Impédance de sortie correspondante    | inférieure à 0,027 Ω (8 / 300) ; inférieure à 0,04 Ω (8 / 200)                                                                                                               | quelques centièmes d'ohm                 | calcul d'après S7 et S9     | B, calcul |
| Définition du facteur d'amortissement | Rapport entre l'impédance nominale de l'enceinte (8 Ω par convention) et l'impédance de sortie de l'ampli. Les fabricants publient ce rapport plutôt que l'impédance         | sans objet                               | S13                         | B         |
| Règle d'usage                         | « a damping factor of 100 is considered a minimum »                                                                                                                          | 100                                      | S13                         | B         |
| Exigence de la norme                  | Impédance de source de sortie inférieure à 1/10 de l'impédance de charge assignée, sur la bande assignée (soit un facteur d'amortissement supérieur à 10)                    | sans objet                               | S1, tableau 6               | A (1996)  |
| Ampli d'essai des enceintes           | Impédance de sortie au plus égale au tiers de l'impédance assignée de l'enceinte                                                                                             | sans objet                               | S4, clause 17.1.2.3         | A (2003)  |
| Poids du câble                        | Un câble de 2,5 mm² fait environ 0,01 Ω par mètre de conducteur ; 10 m de liaison font 2 × 10 × 0,01 = 0,2 Ω, soit cinq fois l'impédance de sortie d'un ampli de facteur 200 | sans objet                               | S13                         | B         |
| Résistance admise pour le câble       | moins de 1/100 de l'impédance de charge pour une liaison d'enceinte                                                                                                          | 0,08 Ω pour 8 Ω (calcul)                 | S1, clause 4.1.1.1          | A (1996)  |

La norme IEC 60268-3:2000 définit l'« impédance de source de sortie » (14.6.2) et la « régulation » (14.6.4) mais, dans le texte extrait, ni le mot « damping » ni le mode pont n'apparaissent [S2].

### 1.4 Mode pont

| Grandeur     | Énoncé                                                                                                                                              | Source   | Indice |
| ------------ | --------------------------------------------------------------------------------------------------------------------------------------------------- | -------- | ------ |
| Tension      | « twice the voltage swing » : la tension de sortie est doublée                                                                                      | S8       | B      |
| Puissance    | « four times the peak power, and approximately three times the sustained power of a single channel »                                                | S8       | B      |
| Charge       | « Bridged mono mode doubles the output impedance of the amp; 4 ohms is the minimum load impedance »                                                 | S8       | B      |
| Équivalence  | Une enceinte de 8 Ω en pont reçoit la puissance cumulée des deux canaux à 4 Ω ; une enceinte de 4 Ω en pont, celle des deux canaux à 2 Ω            | S8       | B      |
| Entrée       | Seule l'entrée du canal 1 est utilisée ; le canal 2 ne doit pas l'être                                                                              | S8, S10  | B      |
| Câblage      | Bornes : positif de l'enceinte sur le positif du canal 1, négatif de l'enceinte sur le positif du canal 2. speakON : positif sur 1+, négatif sur 2+ | S10, S21 | B      |
| Vérification | RMX 2450 : 750 W par canal sous 4 Ω, 1500 W en pont sous 8 Ω (rapport 2) ; 1200 W par canal sous 2 Ω, 2400 W en pont sous 4 Ω (rapport 2)           | S7       | B      |

Déduction (calcul) : chaque canal d'un ampli en pont voit la moitié de l'impédance de l'enceinte. C'est pourquoi la charge minimale est doublée et pourquoi la puissance en pont sous 8 Ω vaut deux fois la puissance par canal sous 4 Ω.

### 1.5 Définitions de puissance d'un ampli dans la norme

| Grandeur                                      | Définition                                                                                                                         | Source      | Indice   |
| --------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------- | ----------- | -------- |
| Puissance de sortie limitée par la distorsion | P2 = U2² / R2, à la tension pour laquelle le taux de distorsion harmonique assigné est atteint, sur l'impédance de charge assignée | S2, 14.6.3  | A (2000) |
| Puissance maximale à court terme              | Tension ou puissance fournie 1 s après l'application d'une salve, quelle que soit la non-linéarité                                 | S2, 14.7.2  | A (2000) |
| Puissance maximale à long terme               | Tension ou puissance fournie 1 min après l'application d'un bruit simulant un programme normal                                     | S2, 14.7.3  | A (2000) |
| Gain                                          | Gain en tension (sortie sur tension d'entrée) ou gain en f.é.m. (sortie sur f.é.m. de la source), en rapport ou en décibels        | S2, 14.10.1 | A (2000) |
| Plusieurs charges                             | Le fabricant peut donner un tableau puissance et distorsion pour chaque impédance de charge assignée                               | S2, 14.6.1  | A (2000) |

## 2. Enceinte passive large bande, 2 voies, 12 ou 15 pouces

### 2.1 Impédance et sensibilité

| Grandeur                           | Plage publiée                                                                                                                         | Valeur typique  | Source                                           | Indice    |
| ---------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------- | --------------- | ------------------------------------------------ | --------- |
| Impédance nominale                 | 8 Ω sur toutes les fiches lues (12 modèles)                                                                                           | 8 Ω             | S17, S18, S19, S20                               | B         |
| Impédances assignées préférées     | 4 Ω, 8 Ω, 16 Ω                                                                                                                        | 8 Ω             | S1, clause 9.1                                   | A (1996)  |
| Impédance minimale                 | Le module de l'impédance ne doit pas descendre sous 80 % de l'impédance assignée dans la bande assignée, soit 6,4 Ω pour 8 Ω (calcul) | sans objet      | S4, clause 16.1                                  | A (2003)  |
| Impédance minimale, exemple        | 7,5 Ω pour 8 Ω nominal                                                                                                                | sans objet      | S22 (non ouvert, résumé de recherche)            | C         |
| Deux enceintes de 8 Ω en parallèle | 4 Ω ; l'ampli doit accepter cette charge                                                                                              | sans objet      | notice Yamaha CBR (résumé de recherche) ; calcul | C         |
| Sensibilité, 12 pouces             | 94 dB (CHR12), 96 dB (CBR12), 97 dB (BR12), 98 dB (JRX212) ; 93 dB (ELX200-12, non ouvert)                                            | 96 dB           | S19, S18, S20, S17 ; S22                         | B ; C     |
| Sensibilité, 15 pouces             | 95 dB (CHR15), 96 dB (CBR15), 98 dB (BR15) ; 99 dB (JRX215, non ouvert)                                                               | 96 à 98 dB      | S19, S18, S20 ; résumé de recherche              | B ; C     |
| Conditions de la sensibilité       | Pression acoustique rapportée à une puissance d'entrée de 1 W et à une distance de 1 m sur l'axe de référence                         | sans objet      | S4, clause 20.3.1                                | A (2003)  |
| Tension correspondant à 1 W        | La mesure se fait à la tension Up « numerically equal to the √R value », R étant l'impédance assignée                                 | sans objet      | S4, clause 20.3.2 (relue sur l'image de la page) | A (2003)  |
| Équivalence 2,83 V                 | √8 = 2,83 V pour 8 Ω ; √4 = 2 V pour 4 Ω ; √16 = 4 V pour 16 Ω                                                                        | 2,83 V sous 8 Ω | calcul d'après S4                                | A, calcul |

Conséquence (calcul) : une sensibilité donnée « à 2,83 V et 1 m » vaut la sensibilité « à 1 W et 1 m » pour une enceinte de 8 Ω seulement. Pour une enceinte de 4 Ω, 2,83 V représentent 2 W, soit 3 dB de plus que la valeur à 1 W.

### 2.2 Puissance admissible : définitions

| Terme                                               | Définition                                                                                                                                                                                                                             | Source                   | Indice             |
| --------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------ | ------------------ |
| Puissance de bruit assignée (« rated noise power ») | Un² / R, où Un est la tension de bruit assignée et R l'impédance assignée. « May also be called power handling capacity »                                                                                                              | S4, clause 18.1          | A (2003)           |
| Essai associé                                       | Bruit rose pondéré selon l'IEC 60268-1, écrêté, rapport crête sur efficace compris entre 1,8 et 2,2 (soit environ 6 dB) ; durée continue de 100 h ; l'ampli doit fournir sans écrêter une crête au moins double de la tension de bruit | S4, clause 17.1.2        | A (2003)           |
| Puissance maximale à long terme                     | Ult² / R : bruit simulant un programme, appliqué 1 min, essai répété 10 fois à 2 min d'intervalle, sans dommage permanent                                                                                                              | S4, clauses 17.3 et 18.3 | A (2003)           |
| Puissance maximale à court terme                    | Ust² / R : même bruit, appliqué 1 s, essai répété 60 fois à 1 min d'intervalle                                                                                                                                                         | S4, clauses 17.2 et 18.2 | A (2003)           |
| Puissance sinusoïdale assignée                      | Us² / R : signal sinusoïdal continu supporté sans dommage thermique ni mécanique ; 1 h au plus si aucune durée n'est précisée                                                                                                          | S4, clauses 17.4 et 18.4 | A (2003)           |
| AES2-1984, d'après un fabricant                     | Bruit rose de facteur de crête 6 dB, limité à une octave ; puissance calculée avec la tension efficace et l'impédance **minimale** (P = V² / Zmin) ; tenue de 2 h sans altération de plus de 10 %                                      | S15 (EAW, juin 1997)     | B (norme non lue)  |
| AES2-1984, d'après un second fabricant              | Deux heures de bruit rose de facteur de crête 2 (6 dB), filtré sur la bande utile ; tension efficace divisée par l'impédance minimale                                                                                                  | S16 (B&C)                | B (résumé d'outil) |
| AES2-2012                                           | Bruit rose de facteur de crête 12 dB                                                                                                                                                                                                   | résumé de recherche      | C (norme non lue)  |
| Puissance « programme »                             | Usage de fabricant, absent de l'IEC 60268-5 : le double de la puissance de bruit (+3 dB)                                                                                                                                               | S14, S16                 | B                  |
| Puissance « crête » ou « maximale »                 | Usage de fabricant : le quadruple de la puissance de bruit (+6 dB), par référence au facteur de crête de 6 dB du bruit d'essai                                                                                                         | S14 ; S17                | B                  |

Les trois mots « continue », « programme » et « crête » des fiches ne sont donc pas trois mesures : une seule est mesurée (le bruit), les deux autres en sont déduites par les facteurs 2 et 4 [S14]. Les fiches lues respectent ce rapport 1 : 2 : 4 sans exception.

### 2.3 Puissance admissible et SPL maximal : valeurs

| Modèle (source)    | Type               | Impédance | Sensibilité (1 W, 1 m) | Bruit ou continue | Programme | Crête  | SPL maximal publié      | Connecteurs                     | Indice |
| ------------------ | ------------------ | --------- | ---------------------- | ----------------- | --------- | ------ | ----------------------- | ------------------------------- | ------ |
| Yamaha CBR12 (S18) | 12 pouces, 2 voies | 8 Ω       | 96 dB                  | 175 W             | 350 W     | 700 W  | 125 dB (crête, calculé) | 1 jack 6,35 mm, 1 speakON NL4MP | B      |
| Yamaha CBR15 (S18) | 15 pouces, 2 voies | 8 Ω       | 96 dB                  | 250 W             | 500 W     | 1000 W | 126 dB (crête, calculé) | 1 jack 6,35 mm, 1 speakON NL4MP | B      |
| Yamaha CHR12 (S19) | 12 pouces, 2 voies | 8 Ω       | 94 dB                  | 250 W             | 500 W     | 1000 W | 124 dB (crête, calculé) | 2 speakON NL4MP en parallèle    | B      |
| Yamaha CHR15 (S19) | 15 pouces, 2 voies | 8 Ω       | 95 dB                  | 250 W             | 500 W     | 1000 W | 125 dB (crête, calculé) | 2 speakON NL4MP en parallèle    | B      |
| Yamaha BR12 (S20)  | 12 pouces, 2 voies | 8 Ω       | 97 dB                  | 150 W             | 300 W     | 600 W  | non publié              | 2 jacks 6,35 mm                 | B      |
| Yamaha BR15 (S20)  | 15 pouces, 2 voies | 8 Ω       | 98 dB                  | 200 W             | 400 W     | 800 W  | non publié              | 2 jacks 6,35 mm                 | B      |
| EV ELX200-12 (S22) | 12 pouces, 2 voies | 8 Ω       | 93 dB                  | 300 W             | non donné | 1200 W | 128 dB crête            | 2 NL4                           | C      |

| Grandeur                  | Plage publiée                                                                                                                                                         | Valeur typique | Source                  | Indice    |
| ------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------- | ----------------------- | --------- |
| Puissance de bruit        | 150 à 250 W (12 pouces) ; 200 à 250 W (15 pouces)                                                                                                                     | 250 W          | S18, S19, S20           | B         |
| Puissance crête           | 600 à 1000 W                                                                                                                                                          | 1000 W         | S18, S19, S20           | B         |
| SPL maximal               | 124 à 126 dB crête à 1 m                                                                                                                                              | 125 dB         | S18, S19                | B         |
| Calcul du SPL maximal     | « Calculated Maximum Output » : obtenu à partir de la tenue en puissance et de la sensibilité ; la valeur crête est toujours 6 dB au-dessus de la valeur à long terme | sans objet     | S15                     | B         |
| Formule déduite           | SPL max = sensibilité + 10 log (P). Vérifié sur les fiches : 96 + 10 log (1000) = 126 dB (CBR15) ; 98 + 10 log (1000) = 128 dB (JRX212)                               | sans objet     | calcul d'après S18, S17 | B, calcul |
| SPL continu correspondant | 6 dB sous la valeur crête, soit 119 à 120 dB pour les modèles ci-dessus                                                                                               | 120 dB         | calcul d'après S15      | B, calcul |

Le SPL maximal des fiches d'enceintes passives est donc un **calcul**, pas une mesure : il ignore la compression thermique. Un seul fabricant lu dit mesurer (EV, « measured at 1 m using broadband pink noise at rated peak power », fiche non ouverte, indice C).

### 2.4 Choix de la puissance de l'ampli : les sources se contredisent

| Recommandation                                                                                                                                              | Source                                     | Indice             |
| ----------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------ | ------------------ |
| Ampli de puissance égale à la puissance « programme », soit 2 fois la puissance de bruit                                                                    | S14 (Yamaha), S16 (B&C)                    | B                  |
| Ampli recommandé : 250 à 500 W sous 8 Ω pour une enceinte de 250 W continus, soit 1 à 2 fois                                                                | S17 (JBL JRX212)                           | B                  |
| Ampli de puissance égale à la tenue en puissance publiée, soit 1 fois                                                                                       | S15 (EAW)                                  | B                  |
| En sonorisation, où l'écrêtage est probable : la puissance à long terme de l'enceinte doit être supérieure ou égale à celle de l'ampli, soit 1 fois au plus | S1, clause 9.3.2 c)                        | A (1996)           |
| Si l'ampli écrête souvent, sa puissance doit rester sous la puissance nominale de l'enceinte                                                                | S16                                        | B (résumé d'outil) |
| 2 fois en usage surveillé, 1 fois en usage courant, la moitié pour un instrument                                                                            | FAQ JBL (résumé de recherche, non ouverte) | C                  |

Ces écarts tiennent en partie à une hypothèse différente sur le facteur de crête de la musique : « below 6 dB » pour la plupart des musiques en direct selon S14, « 12 dB or more » selon S16, « 10 to 15 dB » selon S15.

### 2.5 Connecteurs et brochage speakON

| Grandeur                           | Énoncé                                                                                                     | Source                   | Indice |
| ---------------------------------- | ---------------------------------------------------------------------------------------------------------- | ------------------------ | ------ |
| Large bande, un canal par embase   | Signal sur 1+ et 1- ; un câble à deux conducteurs par canal                                                | S21 (Neutrik)            | B      |
| Polarité                           | Un signal positif sur la broche « + » déplace la membrane vers l'extérieur                                 | S21 ; S1, clause 9.4     | B ; A  |
| Bi-amplification                   | Grave sur 1+ et 1-, aigu sur 2+ et 2- ; « lower numbers for lower frequencies »                            | S21                      | B      |
| Deux canaux sur une embase         | Canal gauche sur 1+ et 1-, canal droit sur 2+ et 2- (câblage dit « stéréo »)                               | S21 ; S8                 | B      |
| Mono en pont                       | Positif sur 1+, négatif sur 2+                                                                             | S21 ; S10                | B      |
| Compatibilité 2 points et 4 points | Une fiche de câble à 2 points « mates with 4-pole chassis connector as well and makes contact with +1/-1 » | S21 (page NL2FX)         | B      |
| Fiche 4 points sur embase 2 points | Impossible                                                                                                 | résumé de recherche      | C      |
| Courant assigné                    | 40 A efficaces en continu (fiche 4 points) ; jusqu'à 32 A (fiche 2 points)                                 | S21 (pages NL4FX, NL2FX) | B      |
| Autres entrées rencontrées         | Jack 6,35 mm à 2 contacts, en parallèle avec le speakON                                                    | S17, S18, S20            | B      |
| Enceintes en parallèle             | Deux ou trois embases en parallèle sur l'enceinte pour repiquer vers une autre                             | S19                      | B      |

## 3. Retour de scène passif

| Modèle (source)     | Type                       | Impédance | Sensibilité (1 W, 1 m) | Bruit ou continue | Programme | Crête  | SPL maximal publié      | Connecteurs                                 | Indice |
| ------------------- | -------------------------- | --------- | ---------------------- | ----------------- | --------- | ------ | ----------------------- | ------------------------------------------- | ------ |
| JBL JRX212 (S17)    | 12 pouces, 2 voies, retour | 8 Ω       | 98 dB                  | 250 W             | non donné | 1000 W | 128 dB                  | 1 speakON NL4, 1 jack 6,35 mm, en parallèle | B      |
| Yamaha CHR12M (S19) | 12 pouces, coaxial, retour | 8 Ω       | 93 dB                  | 250 W             | 500 W     | 1000 W | 123 dB (crête, calculé) | 3 speakON NL4MP en parallèle                | B      |
| Yamaha CHR15M (S19) | 15 pouces, coaxial, retour | 8 Ω       | 95 dB                  | 275 W             | 550 W     | 1100 W | 125 dB (crête, calculé) | 3 speakON NL4MP en parallèle                | B      |
| Yamaha BR12M (S20)  | 12 pouces, 2 voies, retour | 8 Ω       | 97 dB                  | 150 W             | 300 W     | 600 W  | non publié              | 2 jacks 6,35 mm                             | B      |
| Yamaha BR15M (S20)  | 15 pouces, 2 voies, retour | 8 Ω       | 98 dB                  | 200 W             | 400 W     | 800 W  | non publié              | 2 jacks 6,35 mm                             | B      |

| Grandeur                   | Plage publiée                                                                                         | Valeur typique | Source        | Indice |
| -------------------------- | ----------------------------------------------------------------------------------------------------- | -------------- | ------------- | ------ |
| Impédance nominale         | 8 Ω                                                                                                   | 8 Ω            | S17, S19, S20 | B      |
| Sensibilité                | 93 à 98 dB                                                                                            | 96 dB          | S17, S19, S20 | B      |
| Puissance continue         | 150 à 275 W                                                                                           | 250 W          | S17, S19, S20 | B      |
| Puissance crête            | 600 à 1100 W                                                                                          | 1000 W         | S17, S19, S20 | B      |
| SPL maximal                | 123 à 128 dB crête                                                                                    | 125 dB         | S17, S19      | B      |
| Ampli recommandé           | 250 à 500 W sous 8 Ω                                                                                  | sans objet     | S17           | B      |
| Angle de pose au sol       | 57° (CHR12M et CHR15M)                                                                                | sans objet     | S19           | B      |
| Définition de la puissance | « 100 hour power test using random noise with a 6 dB crest factor, in accordance with IEC standards » | sans objet     | S17           | B      |

Constat : les grandeurs électriques d'un retour passif sont celles d'une enceinte de façade de même taille ; plusieurs modèles servent aux deux usages (le JRX212 a une embase pour pied). Seuls changent la forme du coffret et la directivité.

## 4. Enceinte active

| Grandeur                           | Plage publiée                                                                                                                                              | Valeur typique                       | Source                        | Indice   |
| ---------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------ | ----------------------------- | -------- |
| Statut dans la norme               | Une enceinte à ampli intégré est traitée comme un ampli de puissance : entrée d'au moins 10 kΩ, sensibilité 1 V                                            | sans objet                           | S1, clause 9.2.1 et tableau 9 | A (1996) |
| Impédance d'entrée, ligne XLR      | 12 kΩ (Yamaha DXR12) ; 40 kΩ en symétrique et 20 kΩ en asymétrique (QSC K12, document non ouvert)                                                          | 10 à 40 kΩ                           | S23 ; S26                     | B ; C    |
| Impédance d'entrée, position micro | 8 kΩ (DXR12) ; 2260 Ω (QSC K12, document non ouvert)                                                                                                       | sans objet                           | S23 ; S26                     | B ; C    |
| Impédance d'entrée, RCA et jack    | 40 kΩ par canal, 20 kΩ en mono                                                                                                                             | sans objet                           | S23                           | B        |
| Sensibilité, ligne XLR             | +1 dBu, niveau au maximum ; +11 dBu, niveau au centre                                                                                                      | sans objet                           | S23                           | B        |
| Sensibilité, position micro        | -32 dBu, niveau au maximum ; -22 dBu, niveau au centre                                                                                                     | sans objet                           | S23                           | B        |
| Sensibilité, RCA et jack           | -13 dBu, niveau au maximum ; -3 dBu, niveau au centre                                                                                                      | sans objet                           | S23                           | B        |
| Niveau d'entrée nominal            | Aucune fiche lue ne publie un « niveau nominal ». Seules la sensibilité et le niveau maximal sont donnés                                                   | non trouvé                           |                               |          |
| Niveau d'entrée maximal            | +24 dBu en ligne ; +20 dBu en micro ; +16 dBu sur RCA et jack                                                                                              | +24 dBu en ligne                     | S23                           | B        |
| Commutateur micro ou ligne         | Présent : « LINE/MIC » (DXR12) ; entrée A « MIC/LINE » et entrée B « HI-Z/LINE » (QSC K.2)                                                                 | présent sur une entrée               | S23, S25                      | B        |
| Alimentation fantôme               | L'entrée micro d'une enceinte active n'en fournit pas (un seul témoignage d'utilisateur)                                                                   | sans objet                           | résumé de recherche           | C        |
| Puissance de l'ampli intégré       | 1100 W « dynamique » et 700 W continus (DXR) ; 1000 W dynamique et 465 W continus (DBR12, DBR15) ; 1800 W crête au grave et 225 W crête à l'aigu (QSC K.2) | environ 1000 W crête, 500 W continus | S23, S24, S25                 | B        |
| Répartition                        | Bi-amplification : 950 W au grave et 150 W à l'aigu (DXR12, valeurs dynamiques)                                                                            | sans objet                           | S23                           | B        |
| SPL maximal, 12 pouces             | 131 dB (DBR12), 132 dB (DXR12, K12.2), 134 dB (DXR12mkII)                                                                                                  | 132 dB crête                         | S24, S23, S25                 | B        |
| SPL maximal, 15 pouces             | 132 dB (DBR15), 134 dB (DXR15mkII)                                                                                                                         | 132 à 134 dB crête                   | S24                           | B        |
| SPL maximal, 8 et 10 pouces        | 128 dB (K8.2), 129 dB (DBR10), 130 dB (DXR8mkII), 132 dB (DXR10mkII)                                                                                       | 130 dB crête                         | S24, S25                      | B        |
| Méthode du SPL maximal             | « Peak SPL is measured on-axis at 1 m, with dynamic pink noise » (QSC) ; « Measured Maximum SPL (peak) pink noise @ 1 m » (Yamaha, résumé de recherche)    | sans objet                           | S25 ; résumé                  | B ; C    |
| Connecteurs d'entrée               | XLR ou combiné XLR et jack ; jack 6,35 mm ; RCA ; mini-jack 3,5 mm stéréo (QSC K.2) ; sortie de renvoi sur XLR mâle                                        | sans objet                           | S23, S24, S25                 | B        |

Remarque (déduction) : avec une sensibilité de +1 dBu au maximum et de +11 dBu au centre, une source à +4 dBu nominal amène l'enceinte près de sa pleine puissance dès que le bouton de niveau dépasse le centre. Le niveau nominal de +4 dBu est une convention d'usage (lot L1), pas une valeur de fiche.

La fiche K.2 ne donne aucune impédance d'entrée ; les valeurs S26 viennent du cahier des charges type du modèle K12 de première génération, que je n'ai pas pu ouvrir (404).

## 5. Entrée ligne grand public (RCA, mini-jack)

| Grandeur                                     | Plage publiée                                                                                             | Valeur typique | Source                                                   | Indice                                      |
| -------------------------------------------- | --------------------------------------------------------------------------------------------------------- | -------------- | -------------------------------------------------------- | ------------------------------------------- |
| Impédance d'entrée, norme                    | au moins 22 kΩ ; impédance de source assignée 2,2 kΩ                                                      | 22 kΩ ou plus  | S1, tableau 2a (relu sur l'image de la page)             | A (1996)                                    |
| Impédance d'entrée, matériel de sonorisation | 10 kΩ (entrées RCA et jack d'une console analogique) ; 40 kΩ par canal (entrée RCA d'une enceinte active) | 10 kΩ          | S27 ; S23                                                | B                                           |
| Impédance d'entrée, usage                    | « A 10 kΩ bridging impedance is standard, and 47 kΩ is not unusual » pour les entrées ligne               | 10 à 47 kΩ     | S32 (Robjohns, mai 2014)                                 | B                                           |
| Niveau assigné, norme                        | 0,5 V (-6,0 dBV, -3,8 dBu) ; minimum 0,2 V                                                                | 0,5 V          | S1, tableau 2a                                           | A (1996)                                    |
| Niveau nominal, convention                   | -10 dBV, soit 0,316 V ou -7,8 dBu                                                                         | -10 dBV        | convention du PRD ; aucune norme lue ne la fixe (lot L1) | H pour la source, calcul pour la conversion |
| Niveau nominal, fiche de console             | **-10 dBu** (245 mV) sur les entrées RCA et jack stéréo ; sensibilité -30 dBu                             | sans objet     | S27                                                      | B                                           |
| Tension maximale de la source                | 2 V (+6,0 dBV, +8,2 dBu)                                                                                  | 2 V            | S1, tableau 2a                                           | A (1996)                                    |
| Niveau maximal admis par l'entrée, norme     | f.é.m. de surcharge d'au moins 2,8 V (+8,9 dBV, +11,2 dBu)                                                | 2,8 V ou plus  | S1, tableau 2a                                           | A (1996)                                    |
| Niveau maximal admis, fiches                 | +10 dBu (2,45 V) sur une console ; +16 dBu sur une enceinte active                                        | +10 dBu        | S27 ; S23                                                | B                                           |
| Marge au-dessus du nominal                   | 20 dB entre -10 dBu et +10 dBu (console S27) ; 15 dB entre 0,5 V et 2,8 V (norme, calcul)                 | sans objet     | S27 ; calcul d'après S1                                  | B ; A, calcul                               |

Point d'attention : la console lue annonce -10 **dBu** et non -10 **dBV** ; l'écart est de 2,2 dB. La valeur -10 dBV reste une convention sans norme identifiée.

## 6. Entrée instrument à haute impédance

| Grandeur                            | Plage publiée                                                                                                          | Valeur typique | Source                                                  | Indice |
| ----------------------------------- | ---------------------------------------------------------------------------------------------------------------------- | -------------- | ------------------------------------------------------- | ------ |
| Impédance d'entrée                  | 470 kΩ au minimum ; plus de 1 MΩ en général                                                                            | 1 MΩ           | lot L1, source S21 de `L1-recherche-niveaux-sources.md` | B      |
| Impédance d'entrée, interface audio | 1 MΩ                                                                                                                   | 1 MΩ           | S31 (non ouvert, résumé de recherche)                   | C      |
| Niveau maximal, interface audio     | +12 dBu au gain minimal                                                                                                | +12 dBu        | S31 (non ouvert)                                        | C      |
| Niveau maximal, console analogique  | +17 dBu sur l'entrée jack « instrument ou ligne » des voies 1 et 2 ; plage de réglage +14 à -40 dBu pour 0 dBu nominal | +17 dBu        | S30 (Allen & Heath ZEDi-10, juin 2023)                  | B      |
| Impédance de cette console          | non trouvée dans la fiche lue                                                                                          |                |                                                         |        |
| Niveaux de source à accepter        | guitare ou basse passive : -30 à 0 dBu ; basse active : jusqu'à +10 dBu                                                | sans objet     | lot L1, tableau E                                       | B      |

Je n'ai lu directement qu'une fiche donnant un niveau maximal d'entrée instrument (S30). La plage « +12 à +17 dBu » repose donc sur une valeur lue et une valeur secondaire.

## 7. Sortie casque d'un ordinateur portable utilisée comme source ligne

| Grandeur                                     | Plage publiée                                                                                                                                                                                                    | Valeur typique | Source                                          | Indice   |
| -------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------- | ----------------------------------------------- | -------- |
| Tension maximale, portable de 2008           | 1,2 V eff. (+3,8 dBu), sinus pleine échelle à 1 kHz, sur une charge de 100 kΩ                                                                                                                                    | 1,2 V          | S34 (Apple, note pour développeurs, 28/04/2008) | B        |
| Impédance de sortie, même appareil           | inférieure à 24 Ω                                                                                                                                                                                                | moins de 24 Ω  | S34                                             | B        |
| Tension maximale, portables de 2021 et après | jusqu'à 1,25 V eff. pour une charge de moins de 150 Ω ; 3 V eff. pour une charge de 150 Ω à 1 kΩ ; la prise détecte la charge et s'adapte aussi aux appareils de niveau ligne (tension non précisée dans ce cas) | 1,25 V         | S33 (Apple, 25/03/2025)                         | B        |
| Impédance de sortie, appareils portables     | « Most portable devices achieve an output impedance below 10 Ω » ; 170 téléphones mesurés, la plupart entre 1 et 10 Ω                                                                                            | moins de 10 Ω  | S35 (Putniņš, Sound On Sound, octobre 2019)     | B        |
| Valeurs de la norme                          | Impédance de source 120 Ω ; f.é.m. de 5 V au maximum, sur les crêtes ; charge de 8 Ω à 2000 Ω                                                                                                                    | sans objet     | S1, tableau 8                                   | A (1996) |
| Portée réelle de cette norme                 | « The standard was never taken up by amplifier designers in this way »                                                                                                                                           | sans objet     | S35                                             | B        |
| Autres valeurs relevées                      | 1 V eff. (codec d'un portable, forum du constructeur) ; 55 Ω mesurés sur un portable (forum) ; sortie ligne d'au moins 1,0 V, ou 0,7 V pour un portable alimenté en 3,3 V (guide PC 99, non ouvert)              | sans objet     | résumés de recherche                            | C        |
| Sortie casque de téléphone                   | au moins 150 mV sur 32 Ω                                                                                                                                                                                         | sans objet     | lot L1, source S25                              | B        |

Repères (calcul) : 1,2 V correspondent à +1,6 dBV, soit 11,6 dB au-dessus de -10 dBV ; volume au maximum, la sortie casque d'un portable dépasse donc nettement le niveau grand public nominal et reste sous la tension maximale de 2 V de la norme. Avec moins de 24 Ω de source sur une entrée de 10 kΩ, la perte de charge est inférieure à 0,03 dB.

Je n'ai trouvé aucune synthèse mesurée couvrant plusieurs marques d'ordinateurs portables : les deux lignes d'indice B viennent d'un seul constructeur.

## 8. Boîtier de scène et multipaire analogiques

| Grandeur                            | Plage publiée                                                                                                                                                    | Valeur typique | Source                                      | Indice |
| ----------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------- | ------------------------------------------- | ------ |
| Notation                            | « 8/4 » ou « 8×4 » : 8 départs (« sends ») et 4 retours (« returns »)                                                                                            | sans objet     | S36                                         | C      |
| Formats au catalogue d'un fabricant | 8/4, 12/4, 16/8, 24/8                                                                                                                                            | 16/8 ou 24/8   | S37 (Cordial, série CYB)                    | B      |
| Autres formats                      | 32/8 (lu) ; 16/4, 24/4, 28/4 (résumés de recherche)                                                                                                              | sans objet     | S38 ; résumés                               | B ; C  |
| Ordre de grandeur                   | 16 à 32 embases XLR femelles et 4 à 8 embases XLR mâles sur un boîtier                                                                                           | sans objet     | S36                                         | C      |
| Nombre de paires d'un multipaire    | 4 à 64                                                                                                                                                           | sans objet     | S36                                         | C      |
| Longueurs                           | 15 m et 30 m (8/4, 12/4) ; 30 m seulement (16/8, 24/8, 32/8)                                                                                                     | 30 m           | S37, S38                                    | B      |
| Autres longueurs                    | 20 m, 40 m, 50 m                                                                                                                                                 | sans objet     | résumés de recherche                        | C      |
| Connecteurs du boîtier              | XLR femelle pour les départs (on y branche les micros), XLR mâle pour les retours                                                                                | sans objet     | S38 ; S36                                   | B ; C  |
| Connecteurs de l'épanoui            | « XLR female 3-pin + XLR male 3-pin » ; épanoui de 75 cm                                                                                                         | sans objet     | S37 ; S38                                   | B      |
| Sens des connecteurs de l'épanoui   | Départs terminés en XLR mâle (vers les entrées de la console), retours en XLR femelle (depuis les sorties de la console)                                         | sans objet     | déduction du sens habituel des XLR, non lue | H      |
| Numérotation                        | Chaque voie est repérée sur son câble et sur le boîtier (avis d'un acheteur)                                                                                     | sans objet     | S38                                         | C      |
| Numérotation des retours            | Départs numérotés à la suite ; retours repérés par des lettres A à D                                                                                             | sans objet     | fiches de revendeurs (non ouvertes, 403)    | C      |
| Nature des retours                  | Les retours relient la console aux enceintes, de façade ou de retour ; un multipaire qui n'a que des retours est un « drive snake »                              | sans objet     | S36                                         | C      |
| Niveau porté par les retours        | Niveau ligne symétrique, vers des amplis ou des enceintes actives : même câble à paires blindées que les départs. Aucune source lue ne l'écrit en toutes lettres | niveau ligne   | déduction de la construction du câble       | H      |
| Paires                              | Paires torsadées, adaptées au symétrique ; blindage de chaque voie souvent isolé des autres                                                                      | sans objet     | S36                                         | C      |
| Boîtiers secondaires                | Un « subsnake » ou boîtier de reprise regroupe quelques sources d'un côté de la scène                                                                            | sans objet     | S36                                         | C      |

Non trouvé : une règle écrite de numérotation des retours (lettres, ou numéros à la suite des départs) dans un document de fabricant lu ; les formats 40/8 et au-delà.

## 9. Splitter (séparateur) actif de micros

| Grandeur                    | Plage publiée                                                                                                                                               | Valeur typique         | Source                                 | Indice |
| --------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------- | -------------------------------------- | ------ |
| Principe                    | « An active splitter is basically a low-gain mic preamp with multiple outputs, all at mic level » ; le micro ne voit qu'une entrée, qui lui fournit le 48 V | sans objet             | S43, S44 (Robjohns, 2017 et 2016)      | B      |
| Quand il s'impose           | « Active electronic splitters will most likely be required when splitting microphones to four or more consoles »                                            | à partir de 4 consoles | S42 (Keltz, Whirlwind)                 | B      |
| Nombre de sorties           | 4 par entrée : 2 symétriques électroniques et 2 symétriques à transformateur, isolées                                                                       | 4                      | S40 (Klark Teknik DN1248 Plus, notice) | B      |
| Nombre de voies             | 12 entrées, 48 sorties, dans 3 unités de baie                                                                                                               | sans objet             | S40                                    | B      |
| Gain                        | Unité par défaut (le bruit ramené à l'entrée est donné « @ unity gain ») ; amplification commutable de +30 dB ; atténuateur de -15 dB                       | 0 dB                   | S40                                    | B      |
| Impédance d'entrée          | supérieure à 2 kΩ                                                                                                                                           | 2 kΩ ou plus           | S40                                    | B      |
| Impédance des sorties       | 50 Ω (sorties électroniques) ; 70 Ω (sorties à transformateur)                                                                                              | 50 à 70 Ω              | S40                                    | B      |
| Charge minimale des sorties | 600 Ω ; perte de 3 dB sur 200 Ω pour les sorties à transformateur                                                                                           | sans objet             | S40                                    | B      |
| Niveau maximal              | Entrée : écrêtage au-dessus de +21 dBu. Sorties : +21 dBu (électroniques), +18 dBu (à transformateur)                                                       | +21 dBu                | S40                                    | B      |
| Isolation                   | Deux sorties sur quatre isolées par transformateur ; levée de masse par voie                                                                                | sans objet             | S40                                    | B      |
| Qui fournit le 48 V         | **Le séparateur** : alimentation fantôme de 48 V commutable par voie. Avec la levée de masse, le 48 V ne peut plus être fourni                              | le séparateur          | S40                                    | B      |
| Limite de qualité           | Le préampli d'un séparateur actif vise la sonorisation ; son bruit peut être supérieur à celui d'un bon préampli                                            | sans objet             | S44                                    | B      |

Pour comparaison, séparateur **passif** à transformateur :

| Grandeur                            | Plage publiée                                                                                                                                                 | Source                                  | Indice |
| ----------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------- | ------ |
| Structure                           | Une sortie directe, câblée en parallèle sur l'entrée, et une ou plusieurs sorties isolées par un transformateur de rapport 1:1                                | S42, S41                                | B      |
| Qui fournit le 48 V                 | La console branchée sur la sortie **directe**. Le transformateur bloque le courant continu : une sortie isolée ne transmet jamais le 48 V                     | S42, S43, S45, S41                      | B      |
| Deux consoles envoyant le 48 V      | Aucun dommage pour le micro ni pour les préamplis, mais inutile                                                                                               | S45                                     | B      |
| Levée de masse                      | Une sortie directe dont la masse est levée ne transmet plus le 48 V                                                                                           | S42, S45                                | B      |
| Charge vue par le micro             | Le transformateur ne change pas la charge : les impédances des consoles se reportent sur le micro comme dans un câble en Y                                    | S42                                     | B      |
| Exemple chiffré                     | Entrée d'environ 333 Ω quand les trois sorties sont chargées par 1 kΩ ; impédance de sortie inférieure à 255 Ω ; perte de tension inférieure à 2,5 dB à 1 kHz | S41 (séparateur MST-103, fiche de 2010) | B      |
| Autre exemple                       | Entrée supérieure à 1,1 kΩ ; sortie inférieure à 255 Ω, à 1 kHz                                                                                               | fiche ART S8 (résumé de recherche)      | C      |
| Nombre de sorties sans électronique | « up to three, and in some cases even four »                                                                                                                  | S42                                     | B      |

Je n'ai lu qu'une notice de séparateur actif (S40). Les autres appareils trouvés sous ce nom sont passifs.

## 10. Longueurs de câbles du commerce

Relevé sur le catalogue en ligne d'un fabricant européen de câbles (Cordial, pages lues le 16/12/2026) [S48]. Indice B pour toutes les lignes.

| Câble                                              | Longueurs au catalogue (m)                                     | Plus courantes (présentes dans toutes les gammes lues) |
| -------------------------------------------------- | -------------------------------------------------------------- | ------------------------------------------------------ |
| Micro, XLR femelle vers XLR mâle (4 gammes)        | 0,5 ; 1 ; 1,5 ; 2,5 ; 3 ; 5 ; 6 ; 7,5 ; 10 ; 15 ; 20 ; 25 ; 30 | 1 ; 2,5 ; 5 ; 7,5 ; 10 ; 20                            |
| Instrument, jack 6,35 mm mono (3 gammes)           | 0,3 ; 0,6 ; 0,9 ; 1,5 ; 3 ; 4,5 ; 6 ; 9                        | 3 ; 6 ; 9                                              |
| Jack 6,35 mm stéréo, liaison symétrique (2 gammes) | 0,3 ; 0,6 ; 0,9 ; 1,5 ; 3 ; 6 ; 9                              | 1,5 ; 3                                                |
| XLR femelle vers jack 6,35 mm stéréo               | 0,3 ; 0,6 ; 1,5 ; 3 ; 6 ; 9                                    | sans objet (une gamme)                                 |
| RCA double vers RCA double                         | 0,3 ; 0,6 ; 0,9 ; 1,5 ; 3 ; 6                                  | sans objet (une gamme)                                 |
| Mini-jack 3,5 mm stéréo vers deux RCA              | 0,9 ; 1,5 ; 3 ; 6                                              | sans objet (une gamme)                                 |
| Mini-jack 3,5 mm stéréo vers mini-jack             | 0,6 ; 0,9 ; 1,5 ; 3                                            | sans objet (une gamme)                                 |
| Enceinte, speakON 2 points, 2 × 2,5 mm²            | 1,5 ; 3 ; 5 ; 10 ; 15 ; 20                                     | sans objet (une gamme)                                 |
| Enceinte, speakON 4 points câblé en 2, 2 × 2,5 mm² | 5 ; 10 ; 15 ; 20                                               | 5 ; 10                                                 |
| RJ45 sous capot etherCON, catégorie 5e, sur touret | 25 ; 50 ; 75 ; 100                                             | 50                                                     |

Lecture (déduction) : les câbles à fiches XLR suivent une série métrique (1 ; 2,5 ; 5 ; 10 ; 20), les câbles à fiches jack, RCA et mini-jack une série issue du pied (0,3 ; 0,6 ; 0,9 ; 1,5 ; 3 ; 6 ; 9, soit 1, 2, 3, 5, 10, 20 et 30 pieds). Un catalogue américain donnerait d'autres valeurs.

Non trouvé : les longueurs des cordons RJ45 courts (1 à 20 m) de ce fabricant, dont la page n'a pas livré de liste exploitable ; un second catalogue pour recouper.

Rappel du lot L1 : une entrée ligne grand public de quelques mètres en asymétrique reste dans les usages (moins de 3 m à 6 m selon les sources) ; les longueurs de 6 m et 9 m existent donc au catalogue mais dépassent les conseils les plus prudents.

## 11. Règle d'adaptation en tension (« bridging »)

### 11.1 Formule et valeurs

Source d'impédance Zs, charge d'impédance Zc, toutes deux résistives. Perte de charge : 20 log (Zc / (Zs + Zc)). La formule est donnée sous cette forme par S49.

| Rapport Zc / Zs | Perte (calcul) | Lecture                                           |
| --------------- | -------------- | ------------------------------------------------- |
| 20              | -0,42 dB       | négligeable                                       |
| 10              | -0,83 dB       | règle usuelle                                     |
| 5               | -1,58 dB       | limite basse admise par une partie des auteurs    |
| 3               | -2,50 dB       | en dessous des recommandations                    |
| 2               | -3,52 dB       | nettement en dessous                              |
| 1               | -6,02 dB       | impédances « adaptées » : la moitié de la tension |

### 11.2 Ce que recommandent les sources

| Recommandation                                                                                                                                             | Rapport | Source                                                              | Indice   |
| ---------------------------------------------------------------------------------------------------------------------------------------------------------- | ------- | ------------------------------------------------------------------- | -------- |
| « The destination device should have an impedance of at least ten times that of the sending device. This is known as BRIDGING »                            | 10      | S49 (Sigismondi, ingénieur chez un fabricant de micros, 03/11/2010) | B        |
| « When ZL ≫ ZS (typically by at least ten times), this is called a bridging connection »                                                                   | 10      | S50                                                                 | C        |
| Le rapport 10 est « a handy rule of thumb [...] certainly not cast in stone. Some would argue that anything above a 1:5 ratio is fine »                    | 5 à 10  | S32 (Robjohns, mai 2014)                                            | B        |
| L'entrée du préampli doit valoir « between five and 10 times the output impedance of the mic » : au moins 750 Ω, idéalement 1,5 kΩ, pour un micro de 150 Ω | 5 à 10  | S43 (Robjohns, mai 2017)                                            | B        |
| Micro professionnel : impédance assignée 200 Ω, entrée du préampli d'au moins 1 kΩ                                                                         | 5       | S1, tableau 4 (lu au lot L1)                                        | A (1996) |
| Ligne grand public : source d'au plus 2,2 kΩ, entrée d'au moins 22 kΩ                                                                                      | 10      | S1, tableau 2a                                                      | A (1996) |
| Ligne professionnelle : source d'au plus 1 kΩ, entrée d'au moins 10 kΩ                                                                                     | 10      | S1, tableaux 2b et 9                                                | A (1996) |
| Ligne, usage : l'entrée vaut « typically 100 times » l'impédance de source, pour pouvoir brancher plusieurs appareils en parallèle                         | 100     | S32                                                                 | B        |
| Exemple : 100 Ω sur 20 kΩ donnent -0,04 dB                                                                                                                 | 200     | S52 (Bohn, RaneNote, 1991)                                          | B        |
| Ampli et enceinte : impédance de sortie inférieure au dixième de la charge                                                                                 | 10      | S1, tableau 6                                                       | A (1996) |
| Câble : résistance inférieure au dixième de l'impédance de charge (au centième pour une enceinte)                                                          | 10      | S1, clause 4.1.1.1                                                  | A (1996) |
| « As a rule of thumb, a signal loss of 6 dB is acceptable », attribué au site d'un fabricant de micros                                                     | 1       | S51 (HyperPhysics, source primaire non retrouvée)                   | C        |

À partir de quel rapport les sources parlent de problème :

| Constat                                                                                                                                                                             | Source | Indice |
| ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------ | ------ |
| Sous 5 (moins de 750 Ω pour un micro de 150 Ω) : possible changement de timbre ou de réponse transitoire avec les dynamiques classiques et les statiques à transformateur de sortie | S43    | B      |
| Les statiques sans transformateur et les dynamiques actifs « won't have a problem at all »                                                                                          | S43    | B      |
| Câble en Y vers plusieurs entrées : la charge très basse peut donner « severe headroom and transient distortion issues, as well as a low output level »                             | S44    | B      |
| Rapport 1 (600 Ω sur 600 Ω) : 6 dB de perte. « Fatal? No »                                                                                                                          | S49    | B      |
| Micro haute impédance (10 kΩ) sur une entrée de 3 kΩ : presque 13 dB de perte                                                                                                       | S49    | B      |
| Certains dynamiques anciens ont été conçus pour une charge d'environ 600 Ω                                                                                                          | S32    | B      |

Aucune source lue ne donne un seuil chiffré unique de « problème ». Le consensus lu est : 10 sans réserve, 5 acceptable, en dessous de 5 des effets possibles selon le type de micro.

### 11.3 Impédances d'entrée micro des consoles

| Appareil ou règle                                        | Impédance d'entrée micro | Source                                   | Indice   |
| -------------------------------------------------------- | ------------------------ | ---------------------------------------- | -------- |
| Norme                                                    | au moins 1 kΩ            | S1, tableau 4 (lu au lot L1)             | A (1996) |
| Usage : « between 1000 Ω and 2000 Ω »                    | 1 à 2 kΩ                 | S49                                      | B        |
| Usage : « typically ranging between 1.5 and 2 kΩ »       | 1,5 à 2 kΩ               | S32                                      | B        |
| Usage (lot L1)                                           | 1,5 à 3 kΩ               | lot L1, sources S21 et S22               | B        |
| Séparateur actif                                         | plus de 2 kΩ             | S40                                      | B        |
| Console analogique d'entrée de gamme                     | 2,6 kΩ                   | S29 (Behringer XENYX X2222USB)           | B        |
| Console analogique compacte                              | 3 kΩ                     | S27 (Yamaha MG12)                        | B        |
| Interface audio                                          | 3 kΩ                     | S31 (non ouvert)                         | C        |
| Préamplis à 5 kΩ ; préamplis pour rubans à 18 kΩ ou plus | 5 à 18 kΩ                | S32                                      | B        |
| Entrée micro d'une enceinte active                       | 8 kΩ                     | S23                                      | B        |
| Console numérique                                        | 10 kΩ                    | S28 (Midas M32, fiche de 2019)           | B        |
| « Mixer inputs rarely exceed 1,500 ohms »                | 1,5 kΩ au plus           | article AES de 2005 (non ouvert, résumé) | C        |

La plage « 1,2 à 10 kΩ » de la question est confirmée de 1 kΩ (plancher de la norme) à 10 kΩ (console numérique lue). La valeur de 1,2 kΩ n'apparaît dans aucun document lu.

### 11.4 Cas concret : un micro dynamique de 150 à 300 Ω réparti vers deux consoles

Avec un câble en Y ou un séparateur passif à transformateur 1:1, le micro voit les deux entrées en parallèle [S42, S43, S44]. Pertes de charge calculées avec la formule du 11.1 (calcul, à valider par le responsable) :

| Micro | Entrée de chaque console | Charge vue (deux consoles) | Rapport | Perte, une console | Perte, deux consoles | Écart   |
| ----- | ------------------------ | -------------------------- | ------- | ------------------ | -------------------- | ------- |
| 150 Ω | 10 kΩ                    | 5 kΩ                       | 33      | -0,13 dB           | -0,26 dB             | 0,13 dB |
| 150 Ω | 3 kΩ                     | 1,5 kΩ                     | 10      | -0,42 dB           | -0,83 dB             | 0,41 dB |
| 150 Ω | 2 kΩ                     | 1 kΩ                       | 6,7     | -0,63 dB           | -1,21 dB             | 0,58 dB |
| 150 Ω | 1,5 kΩ                   | 750 Ω                      | 5       | -0,83 dB           | -1,58 dB             | 0,75 dB |
| 150 Ω | 1 kΩ                     | 500 Ω                      | 3,3     | -1,21 dB           | -2,28 dB             | 1,07 dB |
| 300 Ω | 10 kΩ                    | 5 kΩ                       | 17      | -0,26 dB           | -0,51 dB             | 0,25 dB |
| 300 Ω | 3 kΩ                     | 1,5 kΩ                     | 5       | -0,83 dB           | -1,58 dB             | 0,75 dB |
| 300 Ω | 2 kΩ                     | 1 kΩ                       | 3,3     | -1,21 dB           | -2,28 dB             | 1,07 dB |
| 300 Ω | 1,5 kΩ                   | 750 Ω                      | 2,5     | -1,58 dB           | -2,92 dB             | 1,34 dB |
| 300 Ω | 1 kΩ                     | 500 Ω                      | 1,7     | -2,28 dB           | -4,08 dB             | 1,80 dB |

Ce que disent les sources lues sur ce cas :

| Énoncé                                                                                                                                                                        | Source                                   | Indice |
| ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------- | ------ |
| Exemple traité par l'auteur : deux entrées d'environ 3 kΩ et 2 kΩ en parallèle font environ 1,2 kΩ ; avec un micro de 150 Ω, « the mic probably won't notice anything amiss » | S43                                      | B      |
| En parallèle, la charge est « halved for two destinations, a third for three »                                                                                                | S44                                      | B      |
| Un bon séparateur à transformateur à deux sorties est la deuxième meilleure solution après l'actif ; le câble en Y est à éviter « unless you really know what you're doing »  | S44                                      | B      |
| Le câble en Y relie aussi les consoles entre elles, sans isolation en continu : alimentations fantômes en conflit et boucles de masse probables                               | S42, S43                                 | B      |
| Le transformateur « does NOT change the impedance loading of the circuit » : il isole, il n'allège pas la charge                                                              | S42                                      | B      |
| Un micro peut en général être réparti sans électronique vers trois destinations, parfois quatre                                                                               | S42                                      | B      |
| Fiche d'un séparateur passif à trois sorties : source nominale 150 Ω, charges de 1 kΩ recommandées, perte inférieure à 2,5 dB                                                 | S41                                      | B      |
| Avec des transformateurs 1:1, la répartition vers deux consoles ou plus « can seriously degrade mic performance » ; des transformateurs abaisseurs sont proposés              | article AES de 2005 (non ouvert, résumé) | C      |

Lecture pour le simulateur (déduction) : vers deux consoles modernes de 2 à 10 kΩ, un micro de 150 Ω reste au rapport 6,7 ou mieux et perd moins de 0,6 dB de plus qu'avec une seule console. Le cas ne devient défavorable (rapport inférieur à 5) qu'avec un micro de 300 Ω ou des entrées de 1,5 kΩ et moins. La décision de traiter ce cas en avertissement plutôt qu'en erreur est cohérente avec ces chiffres.

## 12. Câble asymétrique

Rien à chercher : traité au lot L1 (`L1-recherche-niveaux-sources.md`, tableau F).

## Points où les sources se contredisent

1. **Puissance de l'ampli par rapport à l'enceinte** : 2 fois la puissance de bruit (S14, S16), 1 à 2 fois (S17), 1 fois (S15), 1 fois au plus en sonorisation (S1). Voir 2.4.
2. **Facteur de crête de la musique** : moins de 6 dB (S14), 10 à 15 dB (S15), 12 dB ou plus (S16).
3. **Essai de tenue en puissance** : 100 h (IEC 60268-5, S4 ; repris par S17) contre 2 h (AES2-1984 d'après S15 et S16) ; impédance assignée (IEC) contre impédance minimale (AES2-1984) ; facteur de crête 6 dB (IEC, AES2-1984) contre 12 dB (AES2-2012, non lue).
4. **Facteur d'amortissement** : S13 écrit qu'un facteur de 100 représente une impédance de sortie de 0,04 Ω. Avec la définition donnée dans la même page (charge de 8 Ω), 8 / 100 font 0,08 Ω ; 0,04 Ω correspondent à un facteur 200. L'un des deux chiffres de la page est faux.
5. **Rapport d'adaptation en tension** : 10 au moins (S49, S50) contre 5 à 10 (S32, S43) contre « 6 dB de perte acceptable », soit un rapport 1 (S51, de seconde main).
6. **Impédance d'entrée micro des consoles** : « rarement plus de 1,5 kΩ » (article de 2005, non ouvert) contre 2,6 kΩ, 3 kΩ et 10 kΩ lus sur des fiches (S29, S27, S28). S49 lui-même écrit 1 à 2 kΩ puis prend 3 kΩ dans son exemple.
7. **Puissance sous 2 Ω** : supérieure à la puissance sous 4 Ω (S7, S9) ou inférieure (S11).
8. **Sensibilité et gain d'un ampli** : 1 V (S1), 1,15 à 1,23 V (S7), 0,775 ou 1,4 V (S9), 26 ou 32 dB (S11). Aucune valeur ne fait norme en vigueur vérifiée.
9. **Niveau nominal grand public** : 0,5 V dans la norme (S1), -10 dBu sur la console lue (S27), -10 dBV dans le PRD.
10. **Sortie casque** : 120 Ω et 5 V dans la norme (S1) contre moins de 24 Ω et 1,2 V sur le matériel lu (S34) ; la norme n'a pas été suivie (S35).

## Ce qui reste sans source

1. Le texte d'AES2 (1984 et 2012) et d'AES48 : non lus. Les éditions en vigueur de l'IEC 60268-3 (2018), de l'IEC 60268-5 (amendement 1 de 2007) et de l'IEC 61938 (2018) : seuls leurs sommaires ont été lus.
2. Un gain « normalisé » de 26 dB ou de 32 dB : aucune norme lue ne fixe ces valeurs ; elles viennent des fiches de fabricants.
3. L'impédance d'entrée de l'ampli Crown XLS ; l'impédance de sortie d'un ampli donnée en ohms par un fabricant (seul le facteur d'amortissement est publié).
4. Le mode pont dans une norme : absent du texte de l'IEC 60268-3:2000.
5. Le « niveau d'entrée nominal » d'une enceinte active : non publié ; seules la sensibilité et le niveau maximal le sont. Les impédances d'entrée de la série QSC K.2.
6. Le SPL maximal **mesuré** d'une enceinte passive : les valeurs lues sont calculées.
7. La fiche d'une enceinte passive d'un troisième fabricant lue directement (EV : accès refusé).
8. Le niveau maximal d'une entrée instrument : une seule fiche lue (+17 dBu), plus une valeur secondaire (+12 dBu). L'impédance de l'entrée instrument de cette console.
9. La sortie casque d'ordinateurs portables d'autres constructeurs : aucune fiche lue, seulement des messages de forum. L'exigence chiffrée d'un programme de certification pour ordinateurs : non trouvée.
10. La numérotation des retours d'un boîtier de scène et le niveau qu'ils portent : aucune source primaire lue. Les formats 16/4 et 24/4 et les longueurs de 20, 40 et 50 m : résumés de recherche seulement.
11. Un second séparateur actif pour recouper le gain, les impédances et le nombre de sorties.
12. Un second catalogue de câbles ; les longueurs des cordons RJ45 courts.
13. Un seuil chiffré unique à partir duquel le rapport d'impédances pose « problème » ; la note Jensen AN-005 et l'article AES de 2005 sur les séparateurs, non ouverts ; la source primaire de la phrase « 6 dB de perte acceptable ».

## Sources

57 références : 48 lues, 9 non ouvertes.

| N°  | Auteur ou organisme, titre, date                                                                                                                                                          | Adresse                                                                                                                                                                             | État                                                      |
| --- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------- |
| S1  | IEC 61938:1996, dans IS 15572:2005 (Bureau of Indian Standards, adoption à l'identique)                                                                                                   | https://law.resource.org/pub/in/bis/S04/is.15572.2005.pdf                                                                                                                           | lu (PDF) ; tableaux 2, 6, 7 et 9 relus sur image          |
| S2  | IEC 60268-3:2000, Amplifiers, dans IS 15596 (Part 3):2005                                                                                                                                 | https://law.resource.org/pub/in/bis/S04/is.15596.3.2005.pdf                                                                                                                         | lu (PDF), clauses 14.5 à 14.7 et 14.10                    |
| S3  | IEC 60268-3:2018, édition 5.0, aperçu officiel                                                                                                                                            | https://www.vde-verlag.de/iec-normen/preview-pdf/info_iec60268-3%7Bed5.0%7Db.pdf                                                                                                    | lu (PDF) : sommaire et avant-propos seulement             |
| S4  | IEC 60268-5:2003, Loudspeakers, dans IS 15596 (Part 5):2005                                                                                                                               | https://law.resource.org/pub/in/bis/S04/is.15596.5.2005.pdf                                                                                                                         | lu (PDF), clauses 4, 16 à 18 et 20 ; 20.3 relue sur image |
| S5  | IEC 60268-5:2003+A1:2007, édition 3.1, aperçus officiels                                                                                                                                  | https://www.vde-verlag.de/iec-normen/preview-pdf/info_iec60268-5%7Bed3.1%7Db.pdf ; https://cdn.standards.iteh.ai/samples/2116/da09e860c907408480d4e55cdd1b6212/IEC-60268-5-2003.pdf | lu (PDF) : sommaire et avant-propos seulement             |
| S6  | AES2-2012, Methods of measuring and specifying the performance of loudspeakers for professional applications, Drive units                                                                 | https://aes.org/standards-store/?id=12                                                                                                                                              | non ouvert (403)                                          |
| S7  | QSC, fiche technique de la série RMX, 21/09/2001                                                                                                                                          | https://images.thomann.de/pics/prod/146740_specs.pdf                                                                                                                                | lu (PDF)                                                  |
| S8  | QSC, notice de la série RMX, TD-000085-00 rév. B, 1999                                                                                                                                    | https://images.static-thomann.de/pics/atg/atgdata/document/manual/146740_manual.pdf                                                                                                 | lu (PDF), sections pont, charges et speakON               |
| S9  | Crown (Harman), fiche technique XLS DriveCore 2, 2015                                                                                                                                     | https://www.jbl.com/on/demandware.static/-/Sites-masterCatalog_Harman/default/dw1d21606b/pdfs/Crown_XLSDC2_DataSheet.pdf                                                            | lu (PDF)                                                  |
| S10 | Crown (Harman), notice XLS DriveCore 2, 2015                                                                                                                                              | https://www.farnell.com/datasheets/2003705.pdf                                                                                                                                      | lu (PDF)                                                  |
| S11 | Yamaha, série PX, page de spécifications (date non indiquée)                                                                                                                              | https://europe.yamaha.com/en/business/audio/products/power-amplifiers/px-series/specs.html                                                                                          | lu (page)                                                 |
| S12 | P. Brown, « Amplifier Sensitivity, Is Yours Optimized? », SynAudCon, 22/10/2024                                                                                                           | https://www.prosoundtraining.com/?p=44890                                                                                                                                           | lu (page, par outil de résumé)                            |
| S13 | Yamaha, micro-tutoriel « Power to the speaker: the damping factor », 15/06/2017 (date tirée de l'adresse)                                                                                 | https://europe.yamaha.com/en/business/audio/resources/self-training/micro-tutorial/20170615/                                                                                        | lu (page)                                                 |
| S14 | Yamaha, micro-tutoriel « Loudspeaker power specifications », 22/02/2018 (date tirée de l'adresse)                                                                                         | https://europe.yamaha.com/en/business/audio/resources/self-training/micro-tutorial/20180222/                                                                                        | lu (page)                                                 |
| S15 | EAW, note d'application « Understanding Loudspeaker Power Handling and Selecting the Proper Power Amplifier », juin 1997                                                                  | https://eaw.com/wp-content/uploads/2020/12/Power_Handling.pdf                                                                                                                       | lu (PDF)                                                  |
| S16 | B&C Speakers, « Power handling » (date non indiquée)                                                                                                                                      | https://bcspeakers.com/en/products-overview/power-handling                                                                                                                          | lu (page, par outil de résumé)                            |
| S17 | JBL Professional, fiche technique JRX212 (copie d'archive, fichier de 2013)                                                                                                               | https://archive.org/download/manualsonline-id-48541f89-22f3-4610-91bb-761b8facd137/48541f89-22f3-4610-91bb-761b8facd137.pdf                                                         | lu (PDF)                                                  |
| S18 | Yamaha, série CBR, page de spécifications                                                                                                                                                 | https://europe.yamaha.com/en/business/audio/products/speakers/cbr/specs.html                                                                                                        | lu (page)                                                 |
| S19 | Yamaha, série CHR, page de spécifications                                                                                                                                                 | https://europe.yamaha.com/en/business/audio/products/speakers/chr/specs.html                                                                                                        | lu (page)                                                 |
| S20 | Yamaha, fiche technique de la série BR (fichier de 2012)                                                                                                                                  | https://ca.yamaha.com/files/download/other_assets/6/322326/BR_Series_datasheet.pdf                                                                                                  | lu (PDF)                                                  |
| S21 | Neutrik, « speakON Wiring Suggestion » (fichier de 2009) ; pages produits NL2FX et NL4FX                                                                                                  | https://www.neutrik.com/media/8027/download/speakon-wiring-suggestion.pdf?v=1 ; https://www.neutrik.com/en/product/nl2fx ; https://www.neutrik.com/en/product/nl4fx                 | lu (PDF et pages)                                         |
| S22 | Electro-Voice, ELX200-12, page produit et fiche technique                                                                                                                                 | https://www.electrovoice.com/product/elx200-12                                                                                                                                      | non ouvert (403) ; résumé de recherche                    |
| S23 | Yamaha, fiche technique DXR12 (fichier de 2017)                                                                                                                                           | https://www.fullcompass.com/common/files/40275-DXR12Datasheet.pdf                                                                                                                   | lu (PDF)                                                  |
| S24 | Yamaha, séries DXR mkII et DBR, pages de spécifications                                                                                                                                   | https://europe.yamaha.com/en/business/audio/products/speakers/dxr/specs.html ; https://europe.yamaha.com/en/business/audio/products/speakers/dbr/specs.html                         | lu (pages)                                                |
| S25 | QSC, fiche technique de la série K.2 (fichier de 2025)                                                                                                                                    | https://www.qscaudio.com/resource-files/productresources/spk/k.2/q_spk_k2_specs.pdf                                                                                                 | lu (PDF)                                                  |
| S26 | QSC, cahier des charges type du K12                                                                                                                                                       | https://www.qscaudio.com/resource-files/productresources/spk/k/k12/q_spk_k_12_archengspecs.txt                                                                                      | non ouvert (404) ; résumé de recherche                    |
| S27 | Yamaha, spécifications techniques MG12XU, MG12X, MG12 (fichier de 2021)                                                                                                                   | https://br.yamaha.com/files/download/other_assets/6/1525326/mg12x_en_ts_a0.pdf                                                                                                      | lu (PDF)                                                  |
| S28 | Midas, fiche technique M32 (fichier de 2019)                                                                                                                                              | https://global-uploads.webflow.com/5f4013c686a8c427bc62226e/5f4013c686a8c4841f62246e_Midas-M32-Data-Sheet.pdf                                                                       | lu (PDF)                                                  |
| S29 | Behringer, XENYX X2222USB, page produit                                                                                                                                                   | https://www.behringer.com/ja/products/0601-ada                                                                                                                                      | lu (page)                                                 |
| S30 | Allen & Heath, fiche technique ZEDi-10, juin 2023                                                                                                                                         | https://www.allen-heath.com/content/uploads/2023/06/ZEDi-10-Technical-Datasheet.pdf                                                                                                 | lu (PDF)                                                  |
| S31 | Focusrite, guide de la Scarlett 2i2 de 4e génération, spécifications                                                                                                                      | https://userguides.focusrite.com/hc/en-gb/articles/28594384158482                                                                                                                   | non ouvert (403) ; résumé de recherche                    |
| S32 | H. Robjohns, « Q. Do I need to think about matching mic and preamp impedances? », Sound On Sound, mai 2014                                                                                | https://www.soundonsound.com/sound-advice/q-do-i-need-think-about-matching-mic-and-preamp-impedances                                                                                | lu (page)                                                 |
| S33 | Apple, « Use high-impedance headphones with your Mac », 25/03/2025                                                                                                                        | https://support.apple.com/en-us/108351                                                                                                                                              | lu (page)                                                 |
| S34 | Apple, « Audio Product-Specific Details », note pour développeurs, 28/04/2008                                                                                                             | https://developer.apple.com/library/archive/documentation/Hardware/Conceptual/HWTech_Audio/Articles/Audio_implementation.html                                                       | lu (page)                                                 |
| S35 | R. Putniņš, « Phones & Ohms », Sound On Sound, octobre 2019                                                                                                                               | https://www.soundonsound.com/techniques/phones-ohms                                                                                                                                 | lu (page)                                                 |
| S36 | Wikipedia, « Audio multicore cable » et « Stage box » (consultées le 16/12/2026)                                                                                                          | https://en.wikipedia.org/wiki/Audio_multicore_cable ; https://en.wikipedia.org/wiki/Stage_box                                                                                       | lu (pages)                                                |
| S37 | Cordial, multipaires CYB 8/4, 12/4, 16/8 et 24/8, pages produits                                                                                                                          | https://www.cordial-cables.com/en/products/cyb-8-4-c (et cyb-12-4-c, cyb-16-8-c, cyb-24-8-c)                                                                                        | lu (pages)                                                |
| S38 | Thomann, pages produits « the sssnake MC 32/8 » et « Cordial Multicore CYB C 16/8 »                                                                                                       | https://www.thomann.co.uk/the_sssnake_mc328.htm ; https://www.thomann.de/ie/cordial_multicore_cyb_c_16_8.htm                                                                        | lu (pages)                                                |
| S39 | Fiches de revendeurs américains de multipaires (numérotation des retours)                                                                                                                 | https://www.musiciansfriend.com/accessories/musicians-gear-stage-snake/j12018000004001                                                                                              | non ouvert (403) ; résumé de recherche                    |
| S40 | Klark Teknik, notice du DN1248 Plus (édition japonaise, tableau de spécifications en anglais, fichier de 2009)                                                                            | https://www.bestecaudio.com/wp/wp-content/uploads/DN1248plus_Manual_mcj.pdf                                                                                                         | lu (PDF)                                                  |
| S41 | Fiche technique du séparateur de micro MST-103 (marque non indiquée dans le texte, fichier de 2010)                                                                                       | https://cdn.shopify.com/s/files/1/1639/9445/files/MST-103.pdf                                                                                                                       | lu (PDF)                                                  |
| S42 | A. Keltz, « Microphone Splitters », Whirlwind, article technique (date non indiquée)                                                                                                      | https://www.whirlwindusa.com/tech-articles/microphone-splitters                                                                                                                     | lu (page)                                                 |
| S43 | H. Robjohns, « Q. How best can I split a mic signal? », Sound On Sound, mai 2017                                                                                                          | https://www.soundonsound.com/sound-advice/q-how-best-can-split-mic-signal                                                                                                           | lu (page)                                                 |
| S44 | H. Robjohns, « Q. Should I use an active or passive mic splitter? », Sound On Sound, juin 2016                                                                                            | https://www.soundonsound.com/sound-advice/q-should-use-active-or-passive-mic-splitter                                                                                               | lu (page)                                                 |
| S45 | H. Robjohns, « Q. How do I use phantom power with a passive mic splitter? », Sound On Sound, mai 2015                                                                                     | https://www.soundonsound.com/sound-advice/q-how-do-use-phantom-power-passive-mic-splitter                                                                                           | lu (page)                                                 |
| S46 | B. Whitlock, « Theory and Construction of Mic Splitters », note Jensen AN-005                                                                                                             | https://www.jensen-transformers.com/wp-content/uploads/2014/08/an005.pdf                                                                                                            | non ouvert (404)                                          |
| S47 | J. Brown, B. Whitlock, article de congrès AES sur les séparateurs de micros, 2005                                                                                                         | https://aes2.org/publications/elibrary-page/?id=13054                                                                                                                               | non ouvert (403) ; résumé de recherche                    |
| S48 | Cordial, pages produits de câbles confectionnés (CCM FM, CFM FM, CPM FM, CIM FM, CCI PP, CXI PP, CPI PP, CFM VV, CIM VV, CFM FV, CFU CC, CFY WCC, CFS WW, CPL LL, CPL LL 2, CSE NN-SD 5e) | https://www.cordial-cables.com/en/products/ccm-fm (et les autres références, même forme d'adresse)                                                                                  | lu (pages)                                                |
| S49 | G. Sigismondi, « Microphone Mythbusters Vol. 5, Impedance Matching », SynAudCon, 03/11/2010                                                                                               | https://www.prosoundtraining.com/2010/11/03/microphone-mythbusters-vol-5-impedance-matching/                                                                                        | lu (page)                                                 |
| S50 | Wikipedia, « Impedance bridging » (consultée le 16/12/2026)                                                                                                                               | https://en.wikipedia.org/wiki/Impedance_bridging                                                                                                                                    | lu (page)                                                 |
| S51 | HyperPhysics (Georgia State University), « Impedance Matching »                                                                                                                           | https://hyperphysics.gsu.edu/hbase/Audio/imped.html                                                                                                                                 | lu (page)                                                 |
| S52 | D. Bohn, « Unity Gain and Impedance Matching: Strange Bedfellows », RaneNote, 1991                                                                                                        | https://www.ranecommercial.com/legacy/pdf/ranenotes/Unity_Gain_&_Impedance_Matching.pdf                                                                                             | lu (PDF)                                                  |
| S53 | JBL Professional, FAQ « Speaker power requirements »                                                                                                                                      | https://www.scribd.com/document/85045415/spkpwfaq                                                                                                                                   | non ouvert ; résumé de recherche                          |
| S54 | Guide de conception PC 99, chapitre 17 (audio)                                                                                                                                            | https://www.tech-insider.org/windows/research/acrobat/990714/pc99_C17.pdf                                                                                                           | non ouvert (410) ; résumé de recherche                    |
| S55 | Allen & Heath, Behringer, Yamaha : pages et fiches déjà citées pour les impédances d'entrée micro                                                                                         | voir S27, S29, S30                                                                                                                                                                  | renvoi                                                    |
| S56 | AES48, norme sur les blindages                                                                                                                                                            | sans objet                                                                                                                                                                          | non ouvert, non recherché                                 |
| S57 | Documents du lot L1 réutilisés : `L1-recherche-niveaux-sources.md` (sources S21, S22, S25) et `L1-recherche-valeurs-officielles.md` (question 6)                                          | dans le dépôt                                                                                                                                                                       | lu                                                        |
