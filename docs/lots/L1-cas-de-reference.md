# Lot L1 : cahier des 50 cas de référence

Critère d'acceptation du PRD (section 11) : « 50 cas calculés à la main retrouvés à 0,1 dB près ».

**Statut : validé par Hervé le 14/12/2026 (D-028), avec deux corrections de rédaction intégrées : tension de référence de 1,23 V eff. au cas 1, et « correspond à » entre niveau analogique et niveau numérique.**

Chaque cas donne les données, le calcul pas à pas et le résultat attendu. Le moteur devra retrouver chaque résultat à 0,1 dB près. Les calculs sont posés un par un par `scripts/generate-l1-reference-cases.mjs`, qui n'utilise pas le moteur : il applique les formules ci-dessous comme à la calculatrice et évite les fautes de frappe.

## Formules et conventions

| Grandeur                  | Formule                                                                                                                   | Origine                                                         |
| ------------------------- | ------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------- |
| Niveau en dBu             | 20 log(U / 0,775 V)                                                                                                       | Définition (PRD, section 6)                                     |
| Niveau en dBV             | 20 log(U / 1 V)                                                                                                           | Définition (PRD, section 6)                                     |
| Pression acoustique       | p = 10^((L - 94) / 20) Pa, avec 94 dB SPL = 1 Pa                                                                          | PRD, section 6                                                  |
| Tension à vide d'un micro | e = sensibilité × p                                                                                                       | PRD, section 6                                                  |
| Alignement numérique      | -18 dBFS correspond à 0 dBu ; le niveau numérique correspondant à un niveau analogique s'obtient en lui retranchant 18 dB | EBU R 68 (PRD, section 6)                                       |
| Pont diviseur             | perte = 20 log(Zc / (Zs + Zc))                                                                                            | Décision D-023                                                  |
| Charges en parallèle      | Zc = 1 / (1 / Z1 + 1 / Z2 + ...)                                                                                          | Loi d'Ohm                                                       |
| Gain, atténuateur         | addition des décibels                                                                                                     |                                                                 |
| Loi de distance           | L(d) = L(1 m) - 20 log(d / 1 m)                                                                                           | Champ libre ; modèle validé par Hervé le 14/12/2026 (réponse G) |
| Transformateur idéal n:1  | tension divisée par n ; impédance ramenée au primaire = n² × charge                                                       | Modèle validé par Hervé le 14/12/2026 (réponse G)               |

Conventions : les niveaux des sources et des micros sont donnés **à vide** (sans charge) ; la perte due à la charge est calculée par le pont diviseur. Les câbles et les multipaires sont sans perte en V1 (PRD, section 4). Les résultats sont arrondis à 0,01 dB ; les valeurs intermédiaires affichées sont arrondies, le calcul garde toute la précision.

Un niveau analogique (en dBu) et un niveau numérique (en dBFS) ne sont pas égaux : ce sont deux grandeurs différentes, que l'alignement fait correspondre. Le cahier écrit donc « correspond à », jamais « = », entre les deux domaines.

Les valeurs d'appareils utilisées ici (sensibilités, impédances, rapports) sont des **données de test** : elles servent à vérifier les formules et ne décrivent pas le catalogue. Les valeurs du catalogue sont proposées dans `docs/lots/L1-hypotheses.md`.

## A. Conversions de niveaux

### Cas 1 : Tension de référence de la ligne professionnelle

Données :

- Tension : 1,23 V eff. (valeur de référence d'usage pour +4 dBu).

Calcul :

1. 20 log(1,23 / 0,775) = +4,01 dBu.
2. La tension de référence de 1,23 V eff. correspond donc à +4 dBu ; la valeur exacte pour +4 dBu est 1,2283 V.

**Résultat attendu : Niveau = +4,01 dBu**

### Cas 2 : Niveau grand public en dBu

Données :

- Niveau : -10 dBV.

Calcul :

1. Tension : 1 V × 10^(-10 / 20) = 0,3162 V.
2. 20 log(0,3162 / 0,775) = -7,79 dBu.

**Résultat attendu : Niveau = -7,79 dBu**

### Cas 3 : Tension de 2 V vers dBu

Données :

- Tension : 2 V eff.

Calcul :

1. 20 log(2 / 0,775) = +8,23 dBu.

**Résultat attendu : Niveau = +8,23 dBu**

### Cas 4 : Niveau professionnel en dBV

Données :

- Niveau : +4 dBu.

Calcul :

1. Tension : 0,775 V × 10^(4 / 20) = 1,2283 V.
2. 20 log(1,2283 / 1) = +1,79 dBV.

**Résultat attendu : Niveau = +1,79 dBV**

### Cas 5 : Niveau d'alignement en numérique

Données :

- Niveau analogique : 0 dBu.
- Alignement : -18 dBFS correspond à 0 dBu.

Calcul :

1. Niveau numérique correspondant : 0 - 18 = -18,00 dBFS.

**Résultat attendu : Niveau = -18,00 dBFS**

### Cas 6 : Niveau professionnel en numérique

Données :

- Niveau analogique : +4 dBu.
- Alignement : -18 dBFS correspond à 0 dBu.

Calcul :

1. Niveau numérique correspondant : 4 - 18 = -14,00 dBFS.

**Résultat attendu : Niveau = -14,00 dBFS**

### Cas 7 : Niveau grand public en numérique

Données :

- Niveau analogique : -10 dBV.
- Alignement : -18 dBFS correspond à 0 dBu.

Calcul :

1. -10 dBV = -7,79 dBu (cas 2).
2. Niveau numérique correspondant : -7,79 - 18 = -25,79 dBFS.

**Résultat attendu : Niveau = -25,79 dBFS**

### Cas 8 : Conversion numérique vers analogique

Données :

- Niveau numérique : -6 dBFS.
- Alignement : -18 dBFS correspond à 0 dBu.

Calcul :

1. Niveau analogique correspondant : -6 + 18 = +12,00 dBu.

**Résultat attendu : Niveau = +12,00 dBu**

## B. Niveau de sortie à vide d’un microphone

### Cas 9 : Exemple du PRD

Données :

- Sensibilité : 2,0 mV/Pa.
- Niveau acoustique à la capsule : 94 dB SPL.

Calcul :

1. Pression : p = 10^((94 - 94) / 20) = 1,0000 Pa.
2. Tension à vide : e = 2,0 mV/Pa × 1,0000 Pa = 2,000 mV.
3. Niveau à vide : 20 log(0,002000 / 0,775) = -51,77 dBu.

**Résultat attendu : Niveau à vide = -51,77 dBu**

### Cas 10 : Même micro, 20 dB de plus

Données :

- Sensibilité : 2,0 mV/Pa.
- Niveau acoustique à la capsule : 114 dB SPL.

Calcul :

1. Pression : p = 10^((114 - 94) / 20) = 10,0000 Pa.
2. Tension à vide : e = 2,0 mV/Pa × 10,0000 Pa = 20,000 mV.
3. Niveau à vide : 20 log(0,020000 / 0,775) = -31,77 dBu.

**Résultat attendu : Niveau à vide = -31,77 dBu**

### Cas 11 : Micro dynamique, source faible

Données :

- Sensibilité : 1,5 mV/Pa.
- Niveau acoustique à la capsule : 74 dB SPL.

Calcul :

1. Pression : p = 10^((74 - 94) / 20) = 0,1000 Pa.
2. Tension à vide : e = 1,5 mV/Pa × 0,1000 Pa = 0,150 mV.
3. Niveau à vide : 20 log(0,000150 / 0,775) = -74,26 dBu.

**Résultat attendu : Niveau à vide = -74,26 dBu**

### Cas 12 : Micro statique

Données :

- Sensibilité : 25,0 mV/Pa.
- Niveau acoustique à la capsule : 94 dB SPL.

Calcul :

1. Pression : p = 10^((94 - 94) / 20) = 1,0000 Pa.
2. Tension à vide : e = 25,0 mV/Pa × 1,0000 Pa = 25,000 mV.
3. Niveau à vide : 20 log(0,025000 / 0,775) = -29,83 dBu.

**Résultat attendu : Niveau à vide = -29,83 dBu**

### Cas 13 : Micro à ruban

Données :

- Sensibilité : 0,5 mV/Pa.
- Niveau acoustique à la capsule : 94 dB SPL.

Calcul :

1. Pression : p = 10^((94 - 94) / 20) = 1,0000 Pa.
2. Tension à vide : e = 0,5 mV/Pa × 1,0000 Pa = 0,500 mV.
3. Niveau à vide : 20 log(0,000500 / 0,775) = -63,81 dBu.

**Résultat attendu : Niveau à vide = -63,81 dBu**

### Cas 14 : Micro dynamique, niveau très fort

Données :

- Sensibilité : 4,0 mV/Pa.
- Niveau acoustique à la capsule : 130 dB SPL.

Calcul :

1. Pression : p = 10^((130 - 94) / 20) = 63,0957 Pa.
2. Tension à vide : e = 4,0 mV/Pa × 63,0957 Pa = 0,2524 V.
3. Niveau à vide : 20 log(0,252383 / 0,775) = -9,74 dBu.

**Résultat attendu : Niveau à vide = -9,74 dBu**

### Cas 15 : Niveau moyen et niveau de crête

Données :

- Sensibilité : 2,0 mV/Pa.
- Niveau acoustique moyen à la capsule : 86 dB SPL.
- Facteur de crête de la source : 14 dB.

Calcul :

1. Niveau acoustique de crête : 86 + 14 = 100 dB SPL.
2. Crête. Pression : p = 10^((100 - 94) / 20) = 1,9953 Pa.
3. Crête. Tension à vide : e = 2,0 mV/Pa × 1,9953 Pa = 3,991 mV.
4. Crête. Niveau à vide : 20 log(0,003991 / 0,775) = -45,77 dBu.
5. Niveau moyen : -45,77 - 14 = -59,77 dBu.

**Résultat attendu : Niveau de crête à vide = -45,77 dBu**

### Cas 16 : Effet de la distance

Données :

- Sensibilité : 2,0 mV/Pa.
- Source : 60 dB SPL à 1 m.
- Distance de la capsule : 0,10 m.

Calcul :

1. Loi en 1/r : 60 - 20 log(0,10 / 1) = 60 + 20,00 = 80 dB SPL à la capsule.
2. Pression : p = 10^((80 - 94) / 20) = 0,1995 Pa.
3. Tension à vide : e = 2,0 mV/Pa × 0,1995 Pa = 0,399 mV.
4. Niveau à vide : 20 log(0,000399 / 0,775) = -65,77 dBu.

**Résultat attendu : Niveau à vide = -65,77 dBu**

_Modèle validé par Hervé le 14/12/2026 (réponse G) : loi en 1/r appliquée entre la source et la capsule (champ libre)._

## C. Pont diviseur entre impédance de source et impédance de charge

### Cas 17 : Micro sur la charge minimale

Données :

- Impédance du micro : 200 Ω.
- Impédance d'entrée : 1 kΩ.

Calcul :

1. Pont diviseur : 20 log(1 kΩ / (200 Ω + 1 kΩ)) = -1,58 dB.

**Résultat attendu : Perte = -1,58 dB**

### Cas 18 : Micro sur une entrée micro

Données :

- Impédance du micro : 150 Ω.
- Impédance d'entrée : 2 kΩ.

Calcul :

1. Pont diviseur : 20 log(2 kΩ / (150 Ω + 2 kΩ)) = -0,63 dB.

**Résultat attendu : Perte = -0,63 dB**

### Cas 19 : Micro sur une entrée micro de 3 kΩ

Données :

- Impédance du micro : 200 Ω.
- Impédance d'entrée : 3 kΩ.

Calcul :

1. Pont diviseur : 20 log(3 kΩ / (200 Ω + 3 kΩ)) = -0,56 dB.

**Résultat attendu : Perte = -0,56 dB**

### Cas 20 : Sortie ligne sur une entrée ligne

Données :

- Impédance de sortie : 100 Ω.
- Impédance d'entrée : 10 kΩ.

Calcul :

1. Pont diviseur : 20 log(10 kΩ / (100 Ω + 10 kΩ)) = -0,09 dB.

**Résultat attendu : Perte = -0,09 dB**

### Cas 21 : Guitare passive sur une entrée ligne

Données :

- Impédance de l'instrument : 10 kΩ.
- Impédance d'entrée : 10 kΩ.

Calcul :

1. Pont diviseur : 20 log(10 kΩ / (10 kΩ + 10 kΩ)) = -6,02 dB.

**Résultat attendu : Perte = -6,02 dB**

### Cas 22 : Guitare passive sur une entrée instrument

Données :

- Impédance de l'instrument : 10 kΩ.
- Impédance d'entrée : 1 MΩ.

Calcul :

1. Pont diviseur : 20 log(1 MΩ / (10 kΩ + 1 MΩ)) = -0,09 dB.

**Résultat attendu : Perte = -0,09 dB**

### Cas 23 : Guitare passive sur une entrée micro

Données :

- Impédance de l'instrument : 10 kΩ.
- Impédance d'entrée : 2 kΩ.

Calcul :

1. Pont diviseur : 20 log(2 kΩ / (10 kΩ + 2 kΩ)) = -15,56 dB.

**Résultat attendu : Perte = -15,56 dB**

### Cas 24 : Un micro sur deux entrées en parallèle

Données :

- Impédance du micro : 200 Ω.
- Deux entrées de 2 kΩ en parallèle (câble en Y).

Calcul :

1. Charge : 1 / (1 / 2000 + 1 / 2000) = 1 kΩ.
2. Pont diviseur : 20 log(1 kΩ / (200 Ω + 1 kΩ)) = -1,58 dB.

**Résultat attendu : Perte = -1,58 dB**

### Cas 25 : Un micro sur trois entrées en parallèle

Données :

- Impédance du micro : 150 Ω.
- Trois entrées de 1,5 kΩ en parallèle.

Calcul :

1. Charge : 1 / (3 / 1500) = 500 Ω.
2. Pont diviseur : 20 log(500 Ω / (150 Ω + 500 Ω)) = -2,28 dB.

**Résultat attendu : Perte = -2,28 dB**

### Cas 26 : Source et charge égales

Données :

- Impédance de sortie : 600 Ω.
- Impédance d'entrée : 600 Ω.

Calcul :

1. Pont diviseur : 20 log(600 Ω / (600 Ω + 600 Ω)) = -6,02 dB.

**Résultat attendu : Perte = -6,02 dB**

## D. Chaînes micro, entrée et gain

### Cas 27 : Micro, entrée et gain de 40 dB

Données :

- Micro : 2,0 mV/Pa, 200 Ω, 94 dB SPL à la capsule.
- Entrée micro : 2 kΩ.
- Gain : +40 dB.

Calcul :

1. Pression : p = 10^((94 - 94) / 20) = 1,0000 Pa.
2. Tension à vide : e = 2,0 mV/Pa × 1,0000 Pa = 2,000 mV.
3. Niveau à vide : 20 log(0,002000 / 0,775) = -51,77 dBu.
4. Pont diviseur : 20 log(2 kΩ / (200 Ω + 2 kΩ)) = -0,83 dB.
5. Niveau à l'entrée : -51,77 - 0,83 = -52,59 dBu.
6. Après le gain : -52,59 + 40 = -12,59 dBu.

**Résultat attendu : Niveau après le gain = -12,59 dBu**

### Cas 28 : Gain nécessaire pour atteindre 0 dBu

Données :

- Même chaîne que le cas précédent.
- Cible : 0 dBu après le gain.

Calcul :

1. Niveau à l'entrée : -52,59 dBu (cas précédent).
2. Gain : 0 - (-52,59) = 52,59 dB.

**Résultat attendu : Gain = 52,59 dB**

### Cas 29 : Voix forte, gain de 30 dB

Données :

- Micro : 2,0 mV/Pa, 150 Ω, 104 dB SPL à la capsule.
- Entrée micro : 3 kΩ.
- Gain : +30 dB.

Calcul :

1. Pression : p = 10^((104 - 94) / 20) = 3,1623 Pa.
2. Tension à vide : e = 2,0 mV/Pa × 3,1623 Pa = 6,325 mV.
3. Niveau à vide : 20 log(0,006325 / 0,775) = -41,77 dBu.
4. Pont diviseur : 20 log(3 kΩ / (150 Ω + 3 kΩ)) = -0,42 dB.
5. Niveau à l'entrée : -42,19 dBu.
6. Après le gain : -42,19 + 30 = -12,19 dBu.

**Résultat attendu : Niveau après le gain = -12,19 dBu**

### Cas 30 : Micro statique sur une source forte, atténuateur de 20 dB

Données :

- Micro : 25,0 mV/Pa, 50 Ω, 120 dB SPL à la capsule.
- Entrée micro : 2 kΩ.
- Atténuateur (pad) : -20 dB. Gain : +20 dB.

Calcul :

1. Pression : p = 10^((120 - 94) / 20) = 19,9526 Pa.
2. Tension à vide : e = 25,0 mV/Pa × 19,9526 Pa = 0,4988 V.
3. Niveau à vide : 20 log(0,498816 / 0,775) = -3,83 dBu.
4. Pont diviseur : 20 log(2 kΩ / (50 Ω + 2 kΩ)) = -0,21 dB.
5. Niveau à l'entrée : -4,04 dBu.
6. Après l'atténuateur : -4,04 - 20 = -24,04 dBu.
7. Après le gain : -24,04 + 20 = -4,04 dBu.

**Résultat attendu : Niveau après le gain = -4,04 dBu**

### Cas 31 : Micro à ruban, gain de 60 dB

Données :

- Micro : 0,5 mV/Pa, 300 Ω, 94 dB SPL à la capsule.
- Entrée micro : 1,5 kΩ.
- Gain : +60 dB.

Calcul :

1. Pression : p = 10^((94 - 94) / 20) = 1,0000 Pa.
2. Tension à vide : e = 0,5 mV/Pa × 1,0000 Pa = 0,500 mV.
3. Niveau à vide : 20 log(0,000500 / 0,775) = -63,81 dBu.
4. Pont diviseur : 20 log(1,5 kΩ / (300 Ω + 1,5 kΩ)) = -1,58 dB.
5. Niveau à l'entrée : -65,39 dBu.
6. Après le gain : -65,39 + 60 = -5,39 dBu.

**Résultat attendu : Niveau après le gain = -5,39 dBu**

### Cas 32 : Micro, gain et conversion en numérique

Données :

- Micro : 2,0 mV/Pa, 200 Ω, 94 dB SPL à la capsule.
- Entrée micro : 2 kΩ. Gain : +45 dB.
- Alignement : -18 dBFS correspond à 0 dBu.

Calcul :

1. Niveau à l'entrée : -52,59 dBu (cas 27).
2. Après le gain : -52,59 + 45 = -7,59 dBu.
3. Niveau numérique correspondant : -7,59 - 18 = -25,59 dBFS.

**Résultat attendu : Niveau = -25,59 dBFS**

### Cas 33 : Gain pour une crête à -12 dBFS

Données :

- Micro : 2,0 mV/Pa, 200 Ω.
- Niveau acoustique moyen : 94 dB SPL ; facteur de crête : 14 dB.
- Entrée micro : 2 kΩ. Cible : crête à -12 dBFS.

Calcul :

1. Niveau acoustique de crête : 94 + 14 = 108 dB SPL.
2. Crête. Pression : p = 10^((108 - 94) / 20) = 5,0119 Pa.
3. Crête. Tension à vide : e = 2,0 mV/Pa × 5,0119 Pa = 10,024 mV.
4. Crête. Niveau à vide : 20 log(0,010024 / 0,775) = -37,77 dBu.
5. Pont diviseur : 20 log(2 kΩ / (200 Ω + 2 kΩ)) = -0,83 dB.
6. Crête à l'entrée : -38,59 dBu.
7. Cible analogique correspondante : -12 + 18 = +6,00 dBu.
8. Gain : +6,00 - (-38,59) = 44,59 dB.

**Résultat attendu : Gain = 44,59 dB**

### Cas 34 : Lecteur grand public sur une entrée ligne

Données :

- Source : -10 dBV à vide, impédance de sortie 1 kΩ.
- Entrée ligne : 10 kΩ. Gain : +12 dB.

Calcul :

1. -10 dBV = -7,79 dBu (cas 2).
2. Pont diviseur : 20 log(10 kΩ / (1 kΩ + 10 kΩ)) = -0,83 dB.
3. Niveau à l'entrée : -8,61 dBu.
4. Après le gain : -8,61 + 12 = +3,39 dBu.

**Résultat attendu : Niveau après le gain = +3,39 dBu**

## E. Boîte de direct

### Cas 35 : DI passive de rapport 12:1

Données :

- Transformateur abaisseur de rapport 12:1, supposé idéal.

Calcul :

1. Transformateur 12:1 : -20 log(12) = -21,58 dB.

**Résultat attendu : Gain en tension = -21,58 dB**

_Modèle validé par Hervé le 14/12/2026 (réponse G) : transformateur idéal (tension divisée par le rapport, impédance multipliée par le carré du rapport)._

### Cas 36 : DI passive de rapport 10:1

Données :

- Transformateur abaisseur de rapport 10:1, supposé idéal.

Calcul :

1. Transformateur 10:1 : -20 log(10) = -20,00 dB.

**Résultat attendu : Gain en tension = -20,00 dB**

_Modèle validé par Hervé le 14/12/2026 (réponse G) : transformateur idéal (tension divisée par le rapport, impédance multipliée par le carré du rapport)._

### Cas 37 : Guitare passive, DI passive, entrée micro de 1,5 kΩ

Données :

- Guitare : -20,00 dBu à vide, 10 kΩ.
- DI passive : transformateur 12:1, supposé idéal.
- Entrée micro : 1,5 kΩ.
- Gain : +40 dB.

Calcul :

1. Impédance vue par l'instrument : 12² × 1,5 kΩ = 216 kΩ.
2. Pont diviseur à l'entrée de la DI : 20 log(216 kΩ / (10 kΩ + 216 kΩ)) = -0,39 dB.
3. Niveau au primaire : -20,00 - 0,39 = -20,39 dBu.
4. Transformateur 12:1 : -20 log(12) = -21,58 dB.
5. Niveau à l'entrée micro : -20,39 - 21,58 = -41,98 dBu.
6. Après le gain : -41,98 + 40 = -1,98 dBu.

**Résultat attendu : Niveau après le gain = -1,98 dBu**

_Modèle validé par Hervé le 14/12/2026 (réponse G) : transformateur idéal (tension divisée par le rapport, impédance multipliée par le carré du rapport)._

### Cas 38 : Guitare passive, DI passive, entrée micro de 1 kΩ

Données :

- Guitare : -20,00 dBu à vide, 10 kΩ.
- DI passive : transformateur 12:1, supposé idéal.
- Entrée micro : 1 kΩ.

Calcul :

1. Impédance vue par l'instrument : 12² × 1 kΩ = 144 kΩ.
2. Pont diviseur à l'entrée de la DI : 20 log(144 kΩ / (10 kΩ + 144 kΩ)) = -0,58 dB.
3. Niveau au primaire : -20,00 - 0,58 = -20,58 dBu.
4. Transformateur 12:1 : -20 log(12) = -21,58 dB.
5. Niveau à l'entrée micro : -20,58 - 21,58 = -42,17 dBu.

**Résultat attendu : Niveau à l'entrée micro = -42,17 dBu**

_Modèle validé par Hervé le 14/12/2026 (réponse G) : transformateur idéal (tension divisée par le rapport, impédance multipliée par le carré du rapport)._

### Cas 39 : Guitare passive, DI active

Données :

- Guitare : -20 dBu à vide, 10 kΩ.
- DI active : entrée 1 MΩ, gain 0 dB, sortie 150 Ω.
- Entrée micro : 2 kΩ.

Calcul :

1. Pont diviseur à l'entrée de la DI : 20 log(1 MΩ / (10 kΩ + 1 MΩ)) = -0,09 dB.
2. Niveau dans la DI : -20 - 0,09 = -20,09 dBu.
3. Pont diviseur en sortie de la DI : 20 log(2 kΩ / (150 Ω + 2 kΩ)) = -0,63 dB.
4. Niveau à l'entrée micro : -20,09 - 0,63 = -20,71 dBu.

**Résultat attendu : Niveau à l'entrée micro = -20,71 dBu**

### Cas 40 : Clavier, DI active avec atténuateur

Données :

- Clavier : +4 dBu à vide, 100 Ω.
- DI active : entrée 1 MΩ, atténuateur -20 dB, sortie 150 Ω.
- Entrée micro : 1,5 kΩ.

Calcul :

1. Pont diviseur à l'entrée de la DI : 20 log(1 MΩ / (100 Ω + 1 MΩ)) = 0,00 dB.
2. Après l'atténuateur : 4 - 0,00 - 20 = -16,00 dBu.
3. Pont diviseur en sortie de la DI : 20 log(1,5 kΩ / (150 Ω + 1,5 kΩ)) = -0,83 dB.
4. Niveau à l'entrée micro : -16,00 - 0,83 = -16,83 dBu.

**Résultat attendu : Niveau à l'entrée micro = -16,83 dBu**

## F. Sorties en parallèle et répartition

### Cas 41 : Deux sorties identiques en parallèle

Données :

- Deux sorties ligne de 100 Ω reliées ensemble (câble en Y).
- Entrée ligne : 10 kΩ.

Calcul :

1. Chaque sortie débite dans l'autre sortie en parallèle avec l'entrée : 1 / (1 / 100 + 1 / 10000) = 99,01 Ω.
2. Pont diviseur : 20 log(99,01 Ω / (100 Ω + 99,01 Ω)) = -6,06 dB.
3. Chaque signal arrive affaibli de cette valeur. Le moteur signale le défaut « deux sorties en parallèle ».

**Résultat attendu : Perte sur chaque signal = -6,06 dB**

_Modèle validé par Hervé le 14/12/2026 (réponse G) : chaque sortie est une source de tension en série avec son impédance (théorème de Millman)._

### Cas 42 : Deux sorties différentes en parallèle

Données :

- Une sortie de 100 Ω et une sortie de 1 kΩ reliées ensemble.
- Entrée ligne : 10 kΩ.

Calcul :

1. Charge vue par la sortie de 100 Ω : 1 / (1 / 1000 + 1 / 10000) = 909,09 Ω.
2. Signal de la sortie de 100 Ω : 20 log(909,09 Ω / (100 Ω + 909,09 Ω)) = -0,91 dB.
3. Charge vue par la sortie de 1 kΩ : 1 / (1 / 100 + 1 / 10000) = 99,01 Ω.
4. Signal de la sortie de 1 kΩ : 20 log(99,01 Ω / (1 kΩ + 99,01 Ω)) = -20,91 dB.
5. La sortie de plus faible impédance domine. Le moteur signale le défaut.

**Résultat attendu : Perte sur le signal de la sortie de 1 kΩ = -20,91 dB**

**Résultat attendu : Perte sur le signal de la sortie de 100 Ω = -0,91 dB**

_Modèle validé par Hervé le 14/12/2026 (réponse G) : chaque sortie est une source de tension en série avec son impédance (théorème de Millman)._

### Cas 43 : Splitter passif à transformateur 1:1

Données :

- Micro : 200 Ω.
- Splitter passif : une sortie directe et une sortie isolée par un transformateur 1:1, supposé idéal.
- Chaque sortie alimente une entrée micro de 2 kΩ.

Calcul :

1. La sortie isolée ramène au primaire 1² × 2 kΩ = 2 kΩ.
2. Charge du micro : 1 / (1 / 2000 + 1 / 2000) = 1 kΩ.
3. Pont diviseur : 20 log(1 kΩ / (200 Ω + 1 kΩ)) = -1,58 dB.
4. Les deux consoles reçoivent le même niveau.

**Résultat attendu : Perte sur chaque sortie = -1,58 dB**

_Modèle validé par Hervé le 14/12/2026 (réponse G) : transformateur idéal (tension divisée par le rapport, impédance multipliée par le carré du rapport)._

### Cas 44 : Lecteur grand public, DI passive

Données :

- Lecteur (-10 dBV) : -7,79 dBu à vide, 1 kΩ.
- DI passive : transformateur 12:1, supposé idéal.
- Entrée micro : 1,5 kΩ.

Calcul :

1. Impédance vue par l'instrument : 12² × 1,5 kΩ = 216 kΩ.
2. Pont diviseur à l'entrée de la DI : 20 log(216 kΩ / (1 kΩ + 216 kΩ)) = -0,04 dB.
3. Niveau au primaire : -7,79 - 0,04 = -7,83 dBu.
4. Transformateur 12:1 : -20 log(12) = -21,58 dB.
5. Niveau à l'entrée micro : -7,83 - 21,58 = -29,41 dBu.

**Résultat attendu : Niveau à l'entrée micro = -29,41 dBu**

_Modèle validé par Hervé le 14/12/2026 (réponse G) : transformateur idéal (tension divisée par le rapport, impédance multipliée par le carré du rapport)._

## G. Numérique, crêtes et chaînes complètes

### Cas 45 : Écrêtage du convertisseur

Données :

- Niveau analogique à l’entrée du convertisseur : +20 dBu.
- Alignement : -18 dBFS correspond à 0 dBu ; 0 dBFS correspond donc à +18 dBu.

Calcul :

1. Niveau numérique correspondant : 20 - 18 = +2,00 dBFS, au-dessus de la pleine échelle.
2. Le signal est écrêté : le niveau est borné à 0 dBFS et le port passe à l’état « saturation ».

**Résultat attendu : Niveau = 0,00 dBFS**

### Cas 46 : Crête en numérique après un gain de 50 dB

Données :

- Micro : 2,0 mV/Pa, 200 Ω.
- Niveau acoustique de crête : 108 dB SPL.
- Entrée micro : 2 kΩ. Gain : +50 dB.

Calcul :

1. Crête à l'entrée : -38,59 dBu (cas 33).
2. Après le gain : -38,59 + 50 = +11,41 dBu.
3. Niveau numérique correspondant : +11,41 - 18 = -6,59 dBFS.

**Résultat attendu : Niveau de crête = -6,59 dBFS**

### Cas 47 : Niveau moyen de la même chaîne

Données :

- Même chaîne que le cas précédent.
- Niveau acoustique moyen : 94 dB SPL.

Calcul :

1. Niveau moyen à l'entrée : -52,59 dBu (cas 27).
2. Après le gain : -52,59 + 50 = -2,59 dBu.
3. Niveau numérique correspondant : -2,59 - 18 = -20,59 dBFS.

**Résultat attendu : Niveau moyen = -20,59 dBFS**

### Cas 48 : Sortie analogique d’un appareil numérique

Données :

- Niveau numérique : -20 dBFS.
- Sortie ligne : 100 Ω. Entrée suivante : 10 kΩ.

Calcul :

1. Niveau analogique correspondant : -20 + 18 = -2,00 dBu à vide.
2. Pont diviseur : 20 log(10 kΩ / (100 Ω + 10 kΩ)) = -0,09 dB.
3. Niveau à l'entrée suivante : -2,00 - 0,09 = -2,09 dBu.

**Résultat attendu : Niveau = -2,09 dBu**

### Cas 49 : Caisse claire en proximité

Données :

- Source : crête de 120 dB SPL à 1 m.
- Micro dynamique : 1,5 mV/Pa, à 0,05 m.

Calcul :

1. Loi en 1/r : 120 - 20 log(0,05 / 1) = 120 + 26,02 = 146,02 dB SPL à la capsule.
2. Pression : p = 10^((146,02 - 94) / 20) = 399,1 Pa.
3. Tension à vide : 1,5 mV/Pa × 399,1 Pa = 0,5986 V.
4. Niveau à vide : 20 log(0,5986 / 0,775) = -2,24 dBu.
5. Un micro dynamique en proximité sort ici un niveau proche du niveau ligne.

**Résultat attendu : Niveau de crête à vide = -2,24 dBu**

_Modèle validé par Hervé le 14/12/2026 (réponse G) : loi en 1/r appliquée entre la source et la capsule (champ libre)._

### Cas 50 : Chaîne complète : guitare, DI passive, multipaire, gain, convertisseur

Données :

- Guitare : -20 dBu à vide, 10 kΩ.
- DI passive 12:1, supposée idéale. Multipaire : sans perte en V1.
- Entrée micro : 2 kΩ. Gain : +35 dB. Alignement : -18 dBFS correspond à 0 dBu.

Calcul :

1. Impédance vue par la guitare : 12² × 2 kΩ = 288 kΩ.
2. Pont diviseur à l'entrée de la DI : 20 log(288 kΩ / (10 kΩ + 288 kΩ)) = -0,30 dB.
3. Niveau au primaire : -20,30 dBu.
4. Transformateur 12:1 : -20 log(12) = -21,58 dB.
5. Niveau à l'entrée micro : -41,88 dBu.
6. Après le gain : -41,88 + 35 = -6,88 dBu.
7. Niveau numérique correspondant : -6,88 - 18 = -24,88 dBFS.

**Résultat attendu : Niveau = -24,88 dBFS**

_Modèle validé par Hervé le 14/12/2026 (réponse G) : transformateur idéal (tension divisée par le rapport, impédance multipliée par le carré du rapport)._

## Récapitulatif

| Cas | Intitulé                                                               | Résultat attendu     |
| --- | ---------------------------------------------------------------------- | -------------------- |
| 1   | Tension de référence de la ligne professionnelle                       | +4,01 dBu            |
| 2   | Niveau grand public en dBu                                             | -7,79 dBu            |
| 3   | Tension de 2 V vers dBu                                                | +8,23 dBu            |
| 4   | Niveau professionnel en dBV                                            | +1,79 dBV            |
| 5   | Niveau d'alignement en numérique                                       | -18,00 dBFS          |
| 6   | Niveau professionnel en numérique                                      | -14,00 dBFS          |
| 7   | Niveau grand public en numérique                                       | -25,79 dBFS          |
| 8   | Conversion numérique vers analogique                                   | +12,00 dBu           |
| 9   | Exemple du PRD                                                         | -51,77 dBu           |
| 10  | Même micro, 20 dB de plus                                              | -31,77 dBu           |
| 11  | Micro dynamique, source faible                                         | -74,26 dBu           |
| 12  | Micro statique                                                         | -29,83 dBu           |
| 13  | Micro à ruban                                                          | -63,81 dBu           |
| 14  | Micro dynamique, niveau très fort                                      | -9,74 dBu            |
| 15  | Niveau moyen et niveau de crête                                        | -45,77 dBu           |
| 16  | Effet de la distance                                                   | -65,77 dBu           |
| 17  | Micro sur la charge minimale                                           | -1,58 dB             |
| 18  | Micro sur une entrée micro                                             | -0,63 dB             |
| 19  | Micro sur une entrée micro de 3 kΩ                                     | -0,56 dB             |
| 20  | Sortie ligne sur une entrée ligne                                      | -0,09 dB             |
| 21  | Guitare passive sur une entrée ligne                                   | -6,02 dB             |
| 22  | Guitare passive sur une entrée instrument                              | -0,09 dB             |
| 23  | Guitare passive sur une entrée micro                                   | -15,56 dB            |
| 24  | Un micro sur deux entrées en parallèle                                 | -1,58 dB             |
| 25  | Un micro sur trois entrées en parallèle                                | -2,28 dB             |
| 26  | Source et charge égales                                                | -6,02 dB             |
| 27  | Micro, entrée et gain de 40 dB                                         | -12,59 dBu           |
| 28  | Gain nécessaire pour atteindre 0 dBu                                   | 52,59 dB             |
| 29  | Voix forte, gain de 30 dB                                              | -12,19 dBu           |
| 30  | Micro statique sur une source forte, atténuateur de 20 dB              | -4,04 dBu            |
| 31  | Micro à ruban, gain de 60 dB                                           | -5,39 dBu            |
| 32  | Micro, gain et conversion en numérique                                 | -25,59 dBFS          |
| 33  | Gain pour une crête à -12 dBFS                                         | 44,59 dB             |
| 34  | Lecteur grand public sur une entrée ligne                              | +3,39 dBu            |
| 35  | DI passive de rapport 12:1                                             | -21,58 dB            |
| 36  | DI passive de rapport 10:1                                             | -20,00 dB            |
| 37  | Guitare passive, DI passive, entrée micro de 1,5 kΩ                    | -1,98 dBu            |
| 38  | Guitare passive, DI passive, entrée micro de 1 kΩ                      | -42,17 dBu           |
| 39  | Guitare passive, DI active                                             | -20,71 dBu           |
| 40  | Clavier, DI active avec atténuateur                                    | -16,83 dBu           |
| 41  | Deux sorties identiques en parallèle                                   | -6,06 dB             |
| 42  | Deux sorties différentes en parallèle                                  | -20,91 dB ; -0,91 dB |
| 43  | Splitter passif à transformateur 1:1                                   | -1,58 dB             |
| 44  | Lecteur grand public, DI passive                                       | -29,41 dBu           |
| 45  | Écrêtage du convertisseur                                              | 0,00 dBFS            |
| 46  | Crête en numérique après un gain de 50 dB                              | -6,59 dBFS           |
| 47  | Niveau moyen de la même chaîne                                         | -20,59 dBFS          |
| 48  | Sortie analogique d’un appareil numérique                              | -2,09 dBu            |
| 49  | Caisse claire en proximité                                             | -2,24 dBu            |
| 50  | Chaîne complète : guitare, DI passive, multipaire, gain, convertisseur | -24,88 dBFS          |
