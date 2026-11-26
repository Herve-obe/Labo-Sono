# Labo Sono : PRD v1.0

26/11/2026 · Hervé OBEJERO

## Statut et décisions prises

Version 1.0, gelée le 26/11/2026 : toutes les questions sont tranchées (section 13). Le développement par l'équipe d'agents part de cette version. « Labo Sono » est le nom retenu, cohérent avec Labo Réseau Audio et Labo des effets temporels.

| Décision | Choix retenu | Origine |
| --- | --- | --- |
| Diffusion | Gratuite et publique d'abord, offre payante possible ensuite | Hervé |
| Périmètre | Plusieurs types de prestations (live, radio, TV, conférence...) | Hervé |
| Nature | Simulateur d'installation, de câblage, de routage et de réglages, pas un logiciel de synoptique | Hervé |
| Inspiration | SoundcheckPro (consoles virtuelles, patchbay, flux de signal) | Hervé |
| Consoles | Génériques, 4 gammes : petite analogique, grosse analogique, numérique compacte, grosse numérique | Hervé |
| Supports | Ordinateur, avec une résolution minimale ; version tablette en attente | Hervé |
| Mode examen | Repris du Labo Réseau Audio | Hervé |
| Développement | Équipe d'agents (Claude Code), à partir du PRD gelé | Hervé |
| Forme | Web app progressive (PWA) installable, utilisable hors ligne | Retenue, voir section 10 |
| Outils voisins | AV Diagram (synoptique) et Labo Réseau Audio (réseau) restent des outils séparés ; Labo Sono ne les duplique pas | Hervé |

Conventions : unités SI, niveaux en dBu (0 dBu = 0,775 V eff.), dBV (0 dBV = 1 V eff.) et dBFS ; ligne pro à +4 dBu (1,228 V eff.), ligne grand public à -10 dBV (0,316 V eff.).

## 1. Vision et objectifs

Labo Sono permet de s'entraîner chez soi à installer, câbler, router et régler un système audio complet, du micro à l'enceinte, sur ordinateur. L'utilisateur part d'une demande (fiche technique, cahier des charges, panne signalée), agit sur des équipements simulés, et l'application vérifie le résultat critère par critère.

**Problème.** Les étudiants n'ont pas de console ni de système de diffusion chez eux. Les séances pratiques en établissement sont rares et limitées par le matériel disponible. Les outils existants couvrent soit le synoptique (AV Diagram), soit le réseau (Labo Réseau Audio), soit la console seule (SoundcheckPro, simulateurs SAE), en anglais et surtout côté studio.

**Ce qui distingue Labo Sono :**

- la chaîne entière, plateau compris : scène, boitier de scène, multipaire, console, traitements, processeur, amplis, enceintes, retours ;
- des consoles qu'on manipule vraiment (gain, 48 V, EQ, dynamique, aux, groupes, matrices, patch), dans quatre gammes ;
- un niveau de signal calculé à chaque point de la chaîne, donc des erreurs de gain, d'impédance ou de niveau visibles et corrigées ;
- des exercices générés, une correction déterministe et un mode examen, en français.

**Objectifs de la V1 (mesurables) :**

1. Un utilisateur réalise de bout en bout une sono de petite jauge (6 à 12 sources, 2 à 4 retours) avec chacune des deux consoles de la V1 (A1 et N1).
2. Le générateur produit au moins 5 niveaux d'exercices, reproductibles par numéro, pour chaque type de prestation de la V1.
3. Un examen de 4 exercices en 45 min se crée, se passe et se note sans serveur, comme dans le Labo Réseau Audio.
4. L'application reste fluide (60 images/s sur le plateau, réponse aux gestes sous 100 ms) sur un portable d'entrée de gamme.

## 2. Public et usages

Trois profils utilisent la même application ; seul le formateur a des fonctions en plus (création d'examen, mode formateur, vérification des rapports).

| Profil | Qui | Usage principal |
| --- | --- | --- |
| Étudiant | BTS Audiovisuel Métiers du Son, DN MADE, licences pro, écoles privées (ESRA, SAE, 3iS, YNOV) | Entraînement à la maison, examen en salle |
| Formateur | Enseignants et formateurs son | Démonstration en cours, sujets d'examen, correction |
| Autodidacte | Techniciens en reconversion, intermittents, bénévoles d'associations ou de lieux de culte | Découverte d'une gamme de console, révision avant une prestation |

**Cas d'usage de référence :**

1. Un étudiant charge un exercice de niveau 3 « conférence, 2 pannes », trouve un 48 V coupé et un retour envoyé en post-fader, puis clique sur « Vérifier et corriger ».
2. Un formateur projette le bac à sable « concert trio » en classe et montre l'effet d'un gain mal réglé sur toute la chaîne.
3. Un formateur crée un examen (niveaux 2 à 5, 4 exercices, 60 min, sujet différent par étudiant), envoie le lien, puis récupère les résultats dans le dossier Rendus.
4. Un autodidacte qui connaît une petite analogique passe sur la gamme « numérique compacte » pour comprendre le patch logiciel et les couches.

V1 sans compte utilisateur ni donnée personnelle sur un serveur ; les comptes et les classes arrivent avec l'offre payante (section 11).

## 3. Prestations simulées

Chaque type de prestation est un « module » : un jeu d'équipements, des gabarits de scène et des règles métier propres. Tous partagent le même moteur. La V1 livre les deux premiers modules, les suivants arrivent par lots (section 11).

| Module | Version | Scénarios types | Compétences spécifiques |
| --- | --- | --- | --- |
| Conférence et discours | V1 | Pupitre, table ronde 4 à 8 micros col de cygne, HF main et serre-tête, diffusion distribuée | Gain avant larsen, automixer, délais de ligne, enregistrement et sortie pour la vidéo |
| Concert petite et moyenne jauge | V1 | Bar trio, groupe rock 5 musiciens, chorale, acoustique | Fiche technique, patch, retours en pré-fader, aux, inserts, effets, gestion du sub |
| Plateau radio | V2 | Matinale 3 micros + invité téléphone, duplex par codec IP, podcast vidéo | N-1 (mix-minus), PFL, coupure HP studio à l'ouverture micro, lampe ON AIR, talkback, normes de diffusion |
| Concert grande jauge | V2 | Festival : façade, retours séparés, splitter, ear monitors | Split actif et passif, deux consoles, gestion de la HF, multipistes |
| Plateau TV et captation | V3 | Talk-show, captation de concert, émission en public | Mix antenne, clean feed, N-1 pour les duplex, ordres, intercom, synchro, sortie pour la régie vidéo |
| Théâtre et spectacle | V3 | Pièce avec micros HF, diffusion sonore, scènes mémorisées | Scènes et rappels, DCA par scène, lecteur de cues |
| Événementiel | V3 | Mariage, gala, soirée d'entreprise, DJ + discours | Plusieurs zones, sources grand public, adaptations de niveaux |

Ordre après la V1 : plateau radio en premier dans la V2 (section 13).

## 4. Bibliothèque d'équipements et câbles

Tous les équipements sont génériques, inspirés de matériels réels, sans marque ni logo. Chacun est décrit par un fichier de données : des ports typés, des paramètres et un comportement. Ajouter un appareil ne demande donc pas de code.

**Description d'un port :** connecteur, sens (entrée, sortie, bidirectionnel), nature du signal (micro, ligne, instrument, HP, numérique, réseau, alimentation fantôme, horloge), symétrie, niveau nominal et maximal, impédance, sensibilité ou puissance selon le cas.

| Famille | Équipements V1 | Caractéristiques simulées |
| --- | --- | --- |
| Micros | Dynamique chant et instrument, statique petite et grosse membrane, ruban, cravate, serre-tête, PZM, col de cygne (pupitre et table de conférence, 48 V) | Sensibilité (mV/Pa), SPL max, directivité, besoin de 48 V, risque sur un ruban |
| HF | Récepteur 1 et 4 voies, émetteur main et ceinture, ear monitor | Niveau de sortie micro ou ligne, groupe et canal de fréquence (sans calcul d'intermédulation en V1) |
| Sources | DI passive et active, instrument, lecteur, ordinateur, smartphone | Impédance, niveau grand public ou pro, symétrisation |
| Transport | Boitier de scène et multipaire analogiques 8 à 48 voies, splitter passif et actif, stagebox numérique générique | Numérotation, retours, transformateur de split |
| Consoles | 4 gammes (section 5) | Section 5 |
| Traitements externes | Compresseur, gate, égaliseur graphique 31 bandes, réverbération, délai, automixer | Insert, envoi et retour, niveaux |
| Diffusion | Processeur 2×4 et 4×8, ampli 2 et 4 canaux, enceinte passive et active, sub, retour, colonne | Gain, filtres, délai, limiteur, impédance minimale, puissance, mode pont, sensibilité (dB SPL 1 W / 1 m) et SPL max |
| Écoute | Casque, ampli casque, enceintes de proximité | Niveau et impédance |
| Enregistrement | Enregistreur stéréo et multipiste, interface USB | Niveau d'entrée, nombre de pistes |

**Câbles et adaptateurs :** XLR 3 points, jack 6,35 TRS et TS, mini-jack 3,5, RCA, speakON NL2 et NL4, RJ45 et etherCON, BNC, multipaire, DI comme adaptateur, adaptateurs XLR vers jack. Les câbles ont une longueur ; la V1 l'utilise pour la faisabilité (un câble de 10 m ne relie pas deux points à 25 m), pas pour les pertes.

**Règle de branchement.** L'application refuse ce qui est mécaniquement impossible (un speakON dans une XLR). Elle laisse passer les erreurs électriques plausibles : sortie ligne dans une entrée micro, sortie casque vers un ampli, ampli chargé sous son impédance minimale, 48 V sur un ruban, deux sorties en parallèle. L'utilisateur doit pouvoir se tromper pour apprendre.

## 5. Consoles génériques

Les quatre gammes reposent sur un même moteur de mixage ; elles diffèrent par leurs capacités et par leur surface de contrôle. On apprend ainsi les mêmes notions sur des ergonomies différentes : une commande par fonction en analogique, une tranche sélectionnée et des couches en numérique.

| Gamme | Inspirée de | Capacités (valeurs par défaut) | Ergonomie |
| --- | --- | --- | --- |
| A1 Petite analogique | Mackie, petites Yamaha MG | 8 à 16 entrées, EQ 3 bandes à médium semi-paramétrique, 2 à 4 aux, 1 effet interne, 48 V global | Une commande par fonction, tout visible |
| A2 Grosse analogique | Midas, Yamaha PM analogiques | 24 à 48 entrées, EQ 4 bandes paramétrique, 8 à 16 aux, 8 groupes, matrices, VCA, inserts, mute groups, 48 V par voie | Une commande par fonction, sections master séparées |
| N1 Numérique compacte | Allen & Heath SQ, Yamaha QL | 32 à 48 voies, patch logiciel, dynamique par voie, 12 à 16 mix, DCA, scènes, racks d'effets, stagebox numérique | Tranche sélectionnée, couches de faders, écran tactile |
| N2 Grosse numérique | DiGiCo, Yamaha Rivage, Midas Heritage | 96 voies et plus, aliases et snapshots avancés, macros, matrices complètes, bus N-1 (mix-minus) dédiés pour duplex, téléphone, codecs et plateau TV, plusieurs stagebox | Plusieurs écrans, banques personnalisables |

**Fonctions communes du moteur :** gain, pad, 48 V, phase, HPF, EQ, gate, compresseur, insert, envois aux pré ou post-fader (pré ou post EQ en numérique), panoramique, routage vers bus, groupes, matrices, VCA et DCA, mute, solo PFL et AFL, vumètres, talkback, oscillateur, sorties directes, patch d'entrées et de sorties.

**Synchronisation (gammes N1 et N2).** Chaque appareil numérique (console, stagebox, enregistreur, interface, carte d'extension) choisit sa référence d'horloge : interne, word clock sur BNC 75 Ω, horloge portée par la liaison (AES3, MADI, AES50) ou PTP par la carte réseau. Fréquences proposées : 44,1, 48 et 96 kHz. Le moteur vérifie qu'il y a un seul maître, que chaque esclave reçoit sa référence et que les fréquences concordent ; sinon il signale une alerte d'horloge (LED SYNC) et dégrade le signal : clics, glissements ou coupure. Pannes associées pour les exercices : stagebox en horloge interne, boucle de synchronisation, fréquence différente, chaîne word clock sans terminaison 75 Ω. La logique reprend celle du Labo Réseau Audio (un maître, chaque appareil calé sur l'entrée qui vient du maître).

**Contraintes :**

- aucune reproduction d'interface réelle (disposition, couleurs, typographie ou noms de menus propres à un fabricant) : la parenté se limite aux capacités et à la logique de travail ;
- chaque gamme existe en 2 ou 3 tailles définies par fichier de données (ex. A1-8, A1-12, A1-16) ;
- décision : A1 et N1 en V1, A2 et N2 en V2 (point 3 de la section 13).

## 6. Moteur de simulation du signal

Le moteur calcule l'état de toute l'installation à chaque modification : quel signal arrive où, à quel niveau, avec quels défauts. C'est une simulation par niveaux et par états, pas un traitement audio réel. Le moteur est écrit en TypeScript pur, sans dépendance à l'interface, et il est déterministe : les mêmes entrées donnent toujours le même résultat.

**Modèle.** L'installation est un graphe : les appareils sont des nœuds, leurs ports des points de connexion, les câbles des arêtes, et chaque appareil a un routage interne. Le moteur propage les signaux depuis chaque source et tient à jour, pour chaque port :

- l'origine du signal (quelle source, par quel chemin) ;
- son niveau crête et moyen, en dBu dans l'analogique et en dBFS dans le numérique ;
- son état : absent, correct, trop faible (rapport signal/bruit dégradé), saturation, coupure par mute ou par un routage manquant ;
- les défauts électriques : niveau inadapté, impédance, 48 V absent ou dangereux, asymétrie sur une grande longueur, polarité inversée ; en numérique, la perte de synchronisation (horloge absente, deux maîtres, fréquences différentes).

**Sources simulées.** Chaque source a un profil de niveau acoustique (voix parlée, chant, caisse claire, ampli guitare) en dB SPL. Le niveau micro se calcule avec sa sensibilité : 94 dB SPL = 1 Pa, et un micro de 2 mV/Pa donne environ -51,8 dBu à 94 dB SPL. On attend un niveau crête entre -18 et -6 dBFS, ou autour de 0 dBu en analogique.

**Valeurs de référence.** Le moteur, les exigences et le Mémo n'utilisent que des valeurs tirées de normes officielles ou du référentiel du BTS, chacune citée avec sa source dans le Mémo. Une valeur sans source officielle (profil de niveau d'une source, sensibilité d'un micro générique) est signalée comme hypothèse du simulateur, comme dans le Labo Réseau Audio.

| Grandeur | Valeur | Source |
| --- | --- | --- |
| Niveau d'alignement numérique | -18 dBFS = 0 dBu (signal sinusoïdal de 1 kHz) | EBU R 68 |
| Loudness d'un programme diffusé | -23 LUFS, tolérance ±0,5 LU hors direct | [EBU R 128](https://tech.ebu.ch/docs/r/r128v4_0.pdf) |
| Crête vraie maximale | -1 dBTP | [EBU R 128](https://tech.ebu.ch/docs/r/r128v4_0.pdf) |
| Mesure du loudness et de la crête vraie | Algorithme normalisé | ITU-R BS.1770 |
| Alimentation fantôme P48 | 48 V ± 4 V | IEC 61938 |
| Exposition du public aux sons amplifiés | 102 dB(A) et 118 dB(C) sur 15 min ; 94 dB(A) et 104 dB(C) pour les activités destinées aux enfants jusqu'à 6 ans | [Décret n° 2017-1244 du 7 août 2017](https://www.legifrance.gouv.fr/eli/decret/2017/8/7/2017-1244/jo/texte) |
| Pression acoustique de référence | 94 dB SPL = 1 Pa (0 dB SPL = 20 µPa) | Définition |
| Niveaux électriques | 0 dBu = 0,775 V eff. ; 0 dBV = 1 V eff. | Définition |
| Attendus de l'épreuve | Valeurs et méthodes exigées | Référentiel du BTS Audiovisuel, à relever par Hervé |

**Diffusion.** L'ampli vérifie sa charge (deux enceintes de 8 Ω en parallèle = 4 Ω ; trois = 2,67 Ω, sous un minimum de 4 Ω) et sa puissance. Le moteur estime le SPL au point d'écoute à partir de la sensibilité de l'enceinte, de la puissance et de la distance (-6 dB par doublement de distance en champ libre), dans la limite du SPL max.

**Larsen (V1 simplifiée).** Le moteur estime un risque de larsen à partir du gain total de la boucle micro, console, retour, du type de micro et de sa position par rapport aux enceintes. Le risque s'affiche par un indicateur et compte dans la correction ; le son du larsen n'est pas joué en V1.

**Son réel (V2).** L'architecture prévoit dès la V1 un rendu audio (Web Audio API) branché sur le même graphe, livré en V2 : pistes multiples jouées dans la console, saturation, phase, sifflement de larsen audible.

## 7. Exercices, niveaux et correction

Les exercices reprennent les 5 niveaux du Labo Réseau Audio, adaptés à la sono. Un exercice est un scénario généré à partir d'une graine : le même numéro (ex. `S3-48213`) redonne toujours le même exercice, ce qui permet de corriger en classe ou de comparer deux solutions.

| Niveau | Intitulé | Point de départ | Travail demandé |
| --- | --- | --- | --- |
| 1 | Réglage guidé | Installation câblée et routée | Gains, 48 V, HPF, niveaux des retours |
| 2 | Une panne | Installation complète avec 1 défaut | Trouver et corriger sans casser le reste |
| 3 | Plusieurs pannes | 2 à 3 défauts de nature différente | Diagnostiquer à partir des symptômes signalés |
| 4 | Terminer l'installation | Environ 60 % du câblage et du routage retirés | Compléter selon la fiche technique |
| 5 | Concevoir | Plateau vide, matériel disponible listé | Choisir, placer, câbler, router, régler selon le cahier des charges |

**Deux formats de consigne,** comme dans le Labo Réseau Audio : « cahier des charges » (le résultat attendu et le matériel) ou « détaillée » (les étapes à suivre). La consigne reste affichée dans un panneau, avec des cases à cocher personnelles sans effet sur la note.

**Génération.** Un gabarit par module fixe les variables : effectif, instruments, nombre de retours, taille de salle, distance régie-scène, gamme de console, matériel disponible. Le générateur tire les valeurs avec la graine, construit l'installation de référence, vérifie qu'elle est juste, puis applique le niveau (pannes, retraits, plateau vide). Les pannes viennent du catalogue ci-dessous. Aucune IA n'intervient dans la génération ni dans la correction.

**Correction par exigences.** Chaque exercice porte une liste d'exigences pondérées, vérifiées sur l'état calculé par le moteur, et non par comparaison avec une solution type. Plusieurs solutions justes sont donc acceptées (le chant sur la voie 1 ou la voie 5). Types d'exigences prévus :

- `signal` : telle source arrive à telle destination (sortie façade, retour 2, enregistreur) ;
- `niveau` : crête dans la plage attendue en tel point ;
- `routage` : envoi pré ou post-fader, bus, groupe, matrice ;
- `alimentation` : 48 V présent là où il faut, absent sur un ruban ou une source asymétrique ;
- `charge` : impédance et puissance des amplis ;
- `spl` : niveau au public dans la plage demandée, sans dépasser les seuils du décret 2017-1244 (102 dB(A) et 118 dB(C) sur 15 min) ;
- `larsen` : risque sous le seuil ;
- `horloge` : un seul maître, chaque appareil numérique synchronisé sur sa référence, fréquences identiques ;
- `n-1` : chaque intervenant distant (téléphone, codec, duplex) reçoit le programme sans sa propre voix ;
- `existe` : équipements présents, nommés et reliés (niveau 5) ;
- `propre` : aucune alerte restante.

Comme dans le Labo Réseau Audio, une pénalité s'applique pour tout nouveau problème créé par l'utilisateur. « Vérifier et corriger » affiche la note critère par critère, avec ce qui reste faux et pourquoi. Le bouton « Indice » donne une piste sans la solution.

**Exercices guidés et bacs à sable.** En plus du générateur : 6 à 10 exercices rédigés par module, et un bac à sable fonctionnel par module (« casse et répare »).

### Catalogue de pannes de la V1

Les pannes reprennent celles qu'on rencontre réellement en prestation. Le symptôme est ce que l'étudiant reçoit dans la consigne ; la cause reste à trouver. Liste ouverte, à compléter par Hervé.

**Câblage, alimentation et HF**

| Panne | Symptôme signalé | Niveau mini |
| --- | --- | --- |
| Câble XLR avec un point coupé | Voie faible et bruyante | 2 |
| Inversion de deux voies au boitier de scène | « La caisse claire sort sur la voie du charley » | 2 |
| Polarité inversée sur un câble ou une enceinte | Grave qui disparaît entre les deux enceintes | 3 |
| Liaison asymétrique sur une grande longueur | Ronflette et bruit sur une source | 3 |
| Boucle de masse (ordinateur, vidéoprojecteur) | Ronflette à 50 Hz dès qu'on branche l'ordinateur | 3 |
| speakON NL4 câblé sur 2+/2- alors que l'ampli sort sur 1+/1- | Enceinte muette, ampli qui indique du signal | 3 |
| 48 V oublié sur un statique ou une DI active | Aucun signal sur la voie | 1 |
| 48 V sur une source asymétrique ou un ruban ancien | Bruit, risque pour le micro | 3 |
| Pile vide (DI, émetteur HF) | Coupures puis plus de signal | 2 |
| Émetteur et récepteur HF sur des fréquences différentes | Micro HF muet | 2 |
| Sortie ligne du récepteur HF sur une entrée micro | Voix saturée même gain au minimum | 2 |

**Console**

| Panne | Symptôme signalé | Niveau mini |
| --- | --- | --- |
| Gain trop haut ou trop bas | Saturation ou souffle | 1 |
| Pas de HPF sur les micros de voix | Bourdonnement et accrochage dans le grave | 1 |
| Pad enclenché par erreur | Voie faible malgré le gain au maximum | 2 |
| Mute, mute group ou VCA/DCA à zéro | Voie muette en façade | 2 |
| Voie non assignée au bus principal | Signal au vumètre, rien en façade | 2 |
| Envoi de retour en post-fader | « Mon retour change quand tu bouges la façade » | 2 |
| Talkback assigné à la façade | Le public entend les consignes de la régie | 2 |
| Patch logiciel d'entrée erroné (N1) | Mauvaise source sur une voie | 2 |
| Mauvaise couche ou banque de faders (N1) | « Le fader ne fait rien » | 2 |
| Solo en place (SIP) laissé actif | La façade ne diffuse plus qu'une voie | 3 |
| Insert enclenché sans appareil en retour | Voie muette après le préampli | 3 |

**Numérique, diffusion et larsen**

| Panne | Symptôme signalé | Niveau mini |
| --- | --- | --- |
| Liaison numérique scène-régie débranchée | Toutes les voies de scène muettes | 2 |
| Stagebox en horloge interne ou fréquence différente | Clics réguliers, alerte de synchronisation | 3 |
| Atténuateur d'entrée de l'ampli fermé | Une enceinte muette | 2 |
| Ampli chargé sous son impédance minimale | Coupures, ampli en protection | 3 |
| Sub sur la sortie du processeur prévue pour les tops | Grave dans les tops, sub muet | 3 |
| Limiteur du processeur réglé trop bas | Niveau insuffisant malgré la console | 3 |
| Délai des enceintes de rappel non réglé | Son en double au fond de la salle | 3 |
| Retour trop fort face à un micro cardioïde | Larsen au retour du chanteur | 2 |
| N-1 de l'invité contenant sa propre voix (V2) | L'invité s'entend en écho | 3 |

## 8. Mode examen

Le mode examen reprend celui du Labo Réseau Audio à l'identique, sans serveur, et ajoute les réglages propres à la sono (modules et gammes de console).

**Côté formateur :**

- paramètres : niveau de départ et niveau final (la difficulté progresse sur l'ensemble des exercices), 1 à 8 exercices, durée de 15 à 180 min, format de consigne, sujet identique ou différent par étudiant (calculé à partir du nom), note et correction affichées à la fin ou réservées au formateur (par défaut) ;
- paramètres ajoutés : modules autorisés et gammes de console autorisées (comme les « liaisons travaillées » du Labo Réseau Audio) ;
- le sujet devient un code d'examen qui contient tous les paramètres et la graine, et un lien qui ouvre l'onglet Examen avec le code prérempli ;
- « Tester ce sujet ici » avant de l'envoyer ;
- « Vérifier un rapport » : contrôle de l'empreinte d'un rapport collé.

**Côté étudiant :**

- code, nom et prénom, puis départ immédiat du chronomètre ;
- navigation libre entre les exercices, travail conservé sur chacun, « Réinitialiser l'exercice » ;
- indices, mode formateur, import et entraînement désactivés pendant l'épreuve ;
- rendu automatique à la fin du temps ;
- résultat enregistré dans le dossier Rendus (même mécanisme que le Labo Réseau Audio), rapport texte de secours avec empreinte, « Remise à zéro » pour l'utilisateur suivant.

**Rapport :** note sur 20 (arrondie au demi-point), points et temps passé par exercice, détail des critères, pénalités, correction attendue.

**Limite connue.** L'empreinte est calculée dans le navigateur : elle détecte une retouche faite à la main, mais une personne qui lit le code peut en fabriquer une fausse. C'est acceptable pour des épreuves surveillées en salle. Pour une offre payante avec des examens à distance, la signature devra se faire sur un serveur (section 11).

## 9. Interface et ergonomie

Résolution minimale : 1280 × 720 pixels CSS de fenêtre de navigateur. Cette taille couvre la plupart des portables ; sur un écran 1366 × 768, le plein écran du navigateur est conseillé. En dessous, l'application affiche un message et ne s'ouvre pas en mode travail. Tablettes et smartphones hors périmètre pour l'instant.

**Cinq vues,** sur le modèle du Labo Réseau Audio :

1. **Plateau** : plan de scène et de salle, placement des appareils, câblage, positions micros et enceintes.
2. **Console** : surface de la console choisie, plein écran.
3. **Racks** : traitements, processeur, amplis, avec leurs faces avant.
4. **Exercices et examen.**
5. **Mémo** : repères techniques sourcés, calculateurs (dBu, SPL et distance, impédance).

**Souris, trackpad et clavier :**

- câbler : cliquer un port, puis le port de destination (Échap ou clic dans le vide pour annuler) ; glisser d'un port à l'autre fonctionne aussi ;
- fader : glisser vertical ou molette, double clic pour saisir une valeur exacte ;
- potentiomètre : glisser vertical ou molette (pas de geste circulaire), Maj enfoncée pour un réglage fin ;
- grosses consoles : un zoom sur une section remplace les commandes trop petites ;
- molette ou pincement du trackpad pour zoomer, barre d'espace et glisser pour déplacer le plateau ;
- raccourcis clavier pour annuler, rétablir, changer de vue et de couche de faders ;
- la gestion des événements de pointeur (Pointer Events) est prévue dès la V1, pour qu'une version tablette reste possible sans réécriture.

**Lecture de l'état :** vumètres par voie et par bus, LED 48 V, clip et signal, sondes que l'utilisateur pose sur un câble pour lire le niveau et l'origine du signal, panneau Diagnostic en mode formateur.

**Accessibilité et confort :** thèmes clair et sombre, information jamais portée par la seule couleur, navigation au clavier, animations réductibles.

## 10. Architecture technique

Choix : une web app progressive (PWA), pas un logiciel à installer. Elle se diffuse par un simple lien, pourra tourner plus tard sur tablette sans App Store, s'installe sur l'écran d'accueil et fonctionne hors ligne après la première visite, ce qui convient aux salles d'examen. Les mises à jour sont centralisées. Si l'offre payante exige un jour une version poste fixe (établissements sans Internet), le même code s'emballe avec Tauri, sans réécriture.

**Pile retenue :**

| Couche | Choix | Raison |
| --- | --- | --- |
| Langage | TypeScript strict | Typage du modèle d'équipements, sûreté du travail en agents |
| Interface | React 19 + Vite | Écosystème, rapidité de build |
| État | Zustand, historique annuler/rétablir | Léger, sérialisable pour l'export et l'examen |
| Plateau | SVG (comme le Labo Réseau Audio), Canvas si les performances l'exigent | Contrôle fin, accessibilité |
| Consoles | Composants HTML/CSS et SVG | Lisibilité, précision à la souris |
| Moteur | Paquet TypeScript pur, sans dépendance à l'interface, exécuté dans un Web Worker | Déterministe, testable, ne fige pas l'affichage |
| Contenu | Fichiers JSON validés par schéma (Zod) : équipements, gabarits, pannes, exercices guidés | Ajout de matériel sans code |
| Stockage | IndexedDB local, export et import JSON, dossier Rendus selon le mécanisme du Labo Réseau Audio | Sans serveur en V1 |
| Tests | Vitest (moteur, générateur), Playwright (parcours, captures à 1280 × 720 et 1920 × 1080) | Critères d'acceptation automatisables |
| Hébergement | Site statique (Cloudflare Pages ou GitHub Pages), dépôt GitHub | Gratuit, intégration continue |
| Plus tard | Supabase en région UE : comptes, classes, résultats, signature des rapports | Offre payante |

Le dépôt est organisé en trois paquets : `engine` (moteur, générateur, correction), `content` (données) et `app` (interface). Le moteur ne connaît pas l'interface ; l'interface n'écrit jamais l'état calculé.

```mermaid
flowchart TB
  subgraph APP["app : interface React"]
    A1[Plateau]
    A2[Console]
    A3[Racks]
    A4[Exercices]
    A5[Examen]
    A6[Mémo]
  end
  subgraph CONTENT["content : JSON"]
    C1[Équipements, gabarits, pannes, exercices guidés]
  end
  subgraph ENGINE["engine : Web Worker, TypeScript pur"]
    E1[Moteur de signal]
    E2[Générateur]
    E3[Correction]
  end
  subgraph STORE["Stockage local, sans serveur en V1"]
    S1[IndexedDB]
    S2[Export, import JSON]
    S3[Dossier Rendus]
    S4[Plus tard : serveur UE]
  end
  APP -- actions --> ENGINE
  ENGINE -- état calculé --> APP
  CONTENT -- données --> ENGINE
  APP -- sauvegarde, export, rendus --> STORE
```

Le moteur tourne à part : l'interface lui envoie les actions et affiche l'état qu'il renvoie, sans jamais le modifier.

## 11. Feuille de route et lots de développement

La V1 se construit en 9 lots successifs. Chacun livre une version déployée et testable, et Hervé la valide avant le lot suivant. Échéance : au plus vite. Les lots s'enchaînent sans pause ; seule la validation d'Hervé rythme le passage au suivant.

```mermaid
flowchart LR
  L0[L0 Socle] --> L1[L1 Moteur] --> L2[L2 Plateau] --> L3[L3 Console A1] --> L4[L4 Console N1]
  L4 --> L5[L5 Diffusion] --> L6[L6 Exercices] --> L7[L7 Examen] --> L8[L8 Finition]
  L8 --> V1{{V1 publique après test avec 3 à 5 étudiants}}
  V1 --> V2[V2 : consoles A2 et N2, plateau radio, concert grande jauge, son réel]
  V2 --> V3[V3 : TV, théâtre, événementiel, comptes, classes, offre payante]
```

La V1 n'est publique qu'après le test du lot L8 avec de vrais étudiants.

**Organisation de l'équipe d'agents (Claude Code) :** un agent chef de projet découpe chaque lot en tâches et tient le journal des décisions. Des agents spécialisés se répartissent le moteur, le contenu (données d'équipements, gabarits, pannes) et l'interface. Un agent de test écrit les tests d'acceptation avant le code, et un agent relecteur, qui n'a pas écrit le code, valide chaque fusion. Une fusion exige des tests au vert et une capture Playwright à 1280 × 720 et à 1920 × 1080.

| Lot | Contenu | Critère d'acceptation |
| --- | --- | --- |
| L0 Socle | Dépôt, intégration continue, PWA vide déployée, schémas de données | Un commit déploie le site ; l'application s'installe et s'ouvre hors ligne |
| L1 Moteur de signal | Graphe, ports typés, câbles, propagation des niveaux, défauts électriques | 50 cas calculés à la main retrouvés à 0,1 dB près |
| L2 Plateau | Vue Plateau, palette, câblage à la souris, sondes, annuler, export et import | Une chaîne micro, DI, ampli, enceinte se câble à la souris en moins de 2 min |
| L3 Console A1 | Moteur de mixage commun + surface petite analogique | Un mix 8 voies avec 2 retours se règle entièrement à la souris, dans une fenêtre de 1280 × 720 |
| L4 Console N1 | Patch logiciel, couches, tranche sélectionnée, scènes, stagebox, synchronisation | Même exercice réussi sur A1 et sur N1 |
| L5 Diffusion | Processeur, amplis, enceintes, SPL, charge, larsen simplifié | SPL et charges conformes aux calculs de référence |
| L6 Exercices | Générateur, pannes, exigences, correction, 5 niveaux, modules conférence et concert petite jauge, exercices guidés, bacs à sable | 10 000 graines par niveau générées et résolues sans échec |
| L7 Examen | Portage du mode examen du Labo Réseau Audio | Parcours complet d'examen automatisé ; rapport vérifié |
| L8 Finition | Mémo, accessibilité, performances, test avec 3 à 5 étudiants | Objectifs de la section 1 atteints ; corrections du test faites |

**Après la V1 :** V2 avec les consoles A2 et N2, le plateau radio, le concert grande jauge et le son réel ; V3 avec la TV, le théâtre, l'événementiel, les comptes, les classes et l'offre payante.

## 12. Hors périmètre et risques

**Hors périmètre V1 :** tablette (en attente, architecture compatible), smartphone, distribution électrique et habilitations, éclairage et vidéo, calcul de prédiction acoustique (déjà couvert par les logiciels constructeurs), coordination de fréquences HF, réseau audio avancé (renvoi vers Labo Réseau Audio), multijoueur en temps réel, rendu audio réel (prévu en V2).

| Risque | Impact | Parade |
| --- | --- | --- |
| Périmètre trop large (7 modules, 4 gammes) | V1 jamais livrée | V1 limitée à 2 modules et 2 consoles ; chaque lot livre un incrément utilisable |
| Grosses consoles illisibles sur un écran de portable | Commandes trop petites, réglages imprécis | Zoom par section, banques de faders, test à 1280 × 720 dès le lot 3 |
| Modèle de niveaux faux ou trop simplifié | Mauvaises habitudes enseignées | Valeurs de référence officielles (section 6) validées par Hervé, tests automatiques sur des cas calculés à la main |
| Exercice généré impossible à résoudre | Perte de confiance, examen contestable | Le générateur résout chaque exercice avant de le proposer ; test sur 10 000 graines par niveau |
| Ressemblance avec une interface réelle | Litige avec un fabricant | Interfaces originales, aucun nom de marque dans l'application, revue avant publication |
| Triche à distance | Notes non fiables | Examens notés en salle ; signature serveur avec l'offre payante |
| Dépendance à un seul mainteneur | Projet figé | Code documenté, contenu en fichiers de données, tests en intégration continue |
| Données personnelles (offre payante) | Obligations RGPD | V1 sans données côté serveur ; hébergement UE et registre des traitements avant les comptes |

## 13. Décisions de gel

Toutes les questions ouvertes ont reçu une réponse le 26/11/2026 ; le PRD est gelé en v1.0.

| # | Question | Décision |
| --- | --- | --- |
| 1 | Son réel (Web Audio) | V2, architecture prévue dès la V1 |
| 2 | Modules de la V1 | Conférence et concert petite jauge ; plateau radio en premier dans la V2 |
| 3 | Consoles de la V1 | A1 et N1 ; A2 et N2 en V2 |
| 4 | Supports et résolution | Ordinateur seul, fenêtre minimale 1280 × 720 CSS ; tablette en attente |
| 5 | Dossier Rendus | Même mécanisme que le Labo Réseau Audio |
| 6 | Nom | Labo Sono |
| 7 | Échéance | Au plus vite |
| 8 | Catalogue de pannes | Pannes récurrentes observées en prestation réelle (section 7), à compléter |
| 9 | Valeurs de référence | Normes officielles (EBU, ITU, IEC, réglementation française) et référentiel du BTS (section 6) |
| 10 | Licence du code | Propriétaire |
