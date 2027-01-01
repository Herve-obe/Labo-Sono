# Journal des décisions techniques

Chaque décision est datée et numérotée. Une décision ne contredit jamais le PRD ; en cas de doute, la question est posée à Hervé et sa réponse est consignée ici.

## 26/11/2026

### D-001 : PRD et référence versés au dépôt

`docs/PRD.md` (v1.0 gelée) et `docs/reference/labo-reseau-audio.html` sont des copies identiques des fichiers fournis par Hervé (empreintes SHA-256 vérifiées). Ils ne sont jamais modifiés ni reformatés.

## 09/12/2026

### D-002 : hébergement sur GitHub Pages

- **Contexte** : le PRD laisse le choix entre Cloudflare Pages et GitHub Pages. Le dépôt était privé, ce qui excluait GitHub Pages en offre gratuite. Hervé a passé le dépôt en public le 09/12/2026.
- **Décision** : GitHub Pages, déployé par GitHub Actions. Aucun compte supplémentaire, aucun secret.
- **Conséquence** : le code source est lisible par tous. La licence reste propriétaire (PRD, décision 10) : un dépôt public sans licence d'utilisation ne donne aucun droit de réutilisation.
- **À confirmer par Hervé** : ce choix est déduit de sa réponse « je viens de passer le dépôt en public ». Le passage à Cloudflare Pages reste possible en changeant l'étape de publication (`.github/workflows/ci.yml` et `scripts/deploy-pages.sh`).
- **Réglage à faire par Hervé** : activer GitHub Pages sur la branche `gh-pages` (procédure clic par clic dans `docs/DEPLOIEMENT.md`). Tant que ce réglage n'est pas fait, le site répond « 404 ».

### D-003 : aperçu de chaque branche de lot

- **Contexte** : Hervé valide un lot avant sa fusion dans `main` (règle 9). GitHub Pages ne publie qu'un seul site par dépôt.
- **Décision** : le site est stocké dans la branche `gh-pages`. `main` est publiée à la racine ; chaque branche `lot/...` est publiée dans `apercu/<nom-de-branche>/` (la barre oblique devient un tiret). Le service worker de la racine ne gère pas les adresses sous `apercu/`.
- **Précision du 09/12/2026 (relecture)** : une page d'aperçu peut être contrôlée un court instant par le service worker de la racine, qui ne sert rien pour `apercu/`. L'application n'annonce donc « Disponible hors ligne » que lorsque le service worker actif a exactement la portée de l'application.

### D-004 : identité visuelle reprise du Labo Réseau Audio

- **Décision d'Hervé** : la palette de couleurs (thèmes clair et sombre) et les trois polices (Barlow Condensed, Barlow, JetBrains Mono) du Labo Réseau Audio sont reprises telles quelles.
- **Mise en oeuvre** : les polices sont embarquées dans l'application (paquets `@fontsource`, licence SIL OFL 1.1) pour le fonctionnement hors ligne. Aucune requête vers un serveur de polices.
- **Reprise de code, à signaler à Hervé (règle « pas de copie sans le dire »)** : au-delà des couleurs et des polices, quelques règles CSS de mise en forme reprennent presque mot pour mot celles de la référence (lignes 46 à 57 de `labo-reseau-audio.html`) : barre du haut (`.top`), marque (`.brand`), barre de navigation (`.nav`, `.nav button`), contour de focus, classe `.mono`. Aucun code JavaScript de la référence n'est repris.

### D-005 : site non indexé jusqu'à la V1 publique

- **Décision d'Hervé** : une adresse non référencée suffit avant le test avec les étudiants.
- **Mise en oeuvre** : balise `noindex` dans la page. À retirer au lot L8, au moment de la publication.
- **Limite connue** : le fichier `robots.txt` livré avec l'application est sans effet sur GitHub Pages, car les robots ne lisent que le `robots.txt` placé à la racine de l'hôte (`herve-obe.github.io/robots.txt`), et le site vit dans le sous-dossier `/Labo-Sono/`. Seule la balise `noindex` protège le site. Le fichier est gardé pour le cas d'un hébergement à la racine d'un domaine.

### D-006 : outils et versions

| Outil           | Version                | Remarque                                                                                                    |
| --------------- | ---------------------- | ----------------------------------------------------------------------------------------------------------- |
| Node.js         | 22                     | Version du poste de développement et de l'intégration continue                                              |
| pnpm            | 10                     | Espaces de travail (`packages/*`)                                                                           |
| TypeScript      | 6.0                    | La 7.0 existe, mais l'outil de contrôle de style (`typescript-eslint` 8) exige une version inférieure à 6.1 |
| Vite            | 8                      |                                                                                                             |
| React           | 19                     | Imposé par le PRD                                                                                           |
| Zustand         | 5                      | Imposé par le PRD                                                                                           |
| Zod             | 4                      | Imposé par le PRD                                                                                           |
| Vitest          | 5                      | Imposé par le PRD                                                                                           |
| Playwright      | 1.63.0 (version figée) | Doit correspondre au navigateur installé sur le poste de développement                                      |
| vite-plugin-pwa | 2                      | Service worker généré par Workbox                                                                           |

### D-007 : frontières entre paquets

- Les types du domaine (ports, équipements, câbles) vivent dans `engine`, qui reste sans dépendance.
- Les schémas Zod vivent dans `content` et sont vérifiés à la compilation contre les types de `engine`.
- Le point d'entrée du Web Worker vit dans `app` (`src/worker/`) : il reçoit les messages et appelle une fonction pure du moteur. Le moteur ignore qu'il tourne dans un Worker.
- Les paquets sont consommés directement en TypeScript (pas d'étape de compilation intermédiaire).
- Ces frontières sont contrôlées par ESLint (`eslint.config.js`) et par les bibliothèques déclarées dans chaque `tsconfig.json` (pas de bibliothèque `DOM` pour `engine` ni pour `content`).

### D-008 : captures et synthèses de lecture versées au dépôt

- Les captures Playwright de chaque lot sont rangées dans `docs/captures/<lot>/`, pour qu'Hervé les consulte sans outil.
- Les synthèses de lecture de la référence sont rangées dans `docs/reference/analyse/`. Elles évitent à chaque agent de relire 4054 lignes.

### D-009 : résolution minimale mesurée sur la zone d'affichage

- **Contexte** : le PRD fixe « 1280 × 720 pixels CSS de fenêtre de navigateur » et conseille le plein écran sur un écran 1366 × 768.
- **Décision** : la mesure porte sur la zone d'affichage de la page (`innerWidth` × `innerHeight`). En dessous de 1280 de large ou de 720 de haut, l'application affiche un message et n'ouvre pas les vues de travail. Le message conseille le plein écran (touche F11 ; raccourci macOS ajouté après relecture).

### D-010 : schémas de données du lot L0

- Schémas complets au lot L0 : valeurs de référence (PRD, section 6), niveaux d'exercice, modules, gammes de console, catalogue de pannes (libellé, symptôme, niveau minimal, tels qu'écrits dans le PRD, section 7).
- Schémas en première version, à enrichir par les lots qui les utilisent : équipement et ports (L1), câble (L1), gabarit de scène et exercice guidé (L6). Le comportement d'injection des pannes arrive au lot L6.
- Le micro et le câble d'exemple du lot L0 ne servent qu'à éprouver les schémas ; toute valeur sans source officielle est marquée « hypothèse du simulateur ».

### D-011 : contrat de lot versé au dépôt

- **Contexte** : le code et les tests du lot L0 citent un « contrat du lot L0 » qui n'existait que dans les notes de travail du chef de projet.
- **Décision** : le contrat de chaque lot est versé dans `docs/lots/<lot>-contrat.md` avant l'écriture des tests. Il fixe ce que le PRD ne nomme pas et dont les agents ont besoin pour travailler séparément.
- **Choix portés par le contrat du lot L0** (aucun ne touche une valeur technique du PRD) :
  - genre des connecteurs : `male`, `female` (le PRD exige de refuser « ce qui est mécaniquement impossible » sans nommer le genre) ;
  - ordre et identifiants des listes de constantes du moteur (connecteurs, natures de signal, unités, familles d'équipement, provenances) ;
  - protocole de messages du moteur réduit à `ping` et `pong` au lot L0, avec des erreurs en français et sans exception levée ;
  - identifiants de test de l'interface (`data-testid`) et clé de mémorisation du thème (`labo-sono-theme`).
- **Identifiants des vues** : `plateau`, `console`, `racks`, `exercices`, `memo`. Ce sont les noms des cinq vues du PRD (section 9), gardés tels quels pour la traçabilité, alors que la convention demande des identifiants en anglais. Écart assumé, limité à ces cinq noms.

### D-012 : marquage des hypothèses du simulateur dans les données

- **Décision** : dans une fiche d'équipement, toute valeur qui ne vient ni du PRD ni d'une norme qu'il cite est inscrite dans la liste `assumptions` de la fiche : chemin du champ concerné et note reprise dans le Mémo. Le schéma refuse un chemin qui ne désigne aucun champ.
- Les valeurs de référence (PRD, section 6) portent une `provenance` (`norme`, `reglementation`, `definition`, `prd`). La valeur `hypothese` y est refusée : une valeur de référence a toujours une source.
- **Reste à faire au lot L1**, avant d'écrire le catalogue : faire refuser par le schéma toute valeur chiffrée d'un port (impédance, niveau, sensibilité) qui n'est ni sourcée ni inscrite dans `assumptions`. Aujourd'hui, rien ne l'impose.

### D-013 : la DI et les adaptateurs sont des appareils

- **Contexte** : le PRD (section 4) cite la boîte de direct et les adaptateurs XLR vers jack dans la phrase des câbles et connecteurs.
- **Décision** : ils sont décrits comme des équipements (avec des ports), pas comme des connecteurs. Une DI transforme le signal (symétrisation, niveau, impédance) ; un adaptateur a deux connecteurs différents. Interprétation à confirmer au lot L1, quand le moteur les calculera.

### D-014 : corrections après relecture du lot L0

Le relecteur a validé la fusion sous réserve de trois corrections bloquantes. Elles sont faites :

- **Script de publication** (`scripts/deploy-pages.sh`) : une panne passagère du clonage pouvait vider le site publié, parce que l'arrêt sur erreur était désactivé dans la fonction de publication. La fonction s'exécute maintenant dans un sous-shell qui s'arrête à la première erreur ; elle vérifie le dossier de travail avant toute suppression et la présence d'`index.html` avant chaque tentative. Scénario de panne rejoué sur un dépôt jetable : plus aucun fichier touché, publication réussie à la tentative suivante.
- **Site non servi** : GitHub Pages n'était pas activé. La procédure pour Hervé est dans `docs/DEPLOIEMENT.md`.
- **Documentation de suivi** : `PROGRESS.md` à jour, contrat versé (D-011), référence de fichier corrigée (D-002).

Corrections non bloquantes retenues :

- intégration continue : un groupe de concurrence par branche (un groupe unique faisait annuler le déploiement en attente d'une autre branche) ; le jeton d'écriture n'est plus laissé dans la configuration Git (`persist-credentials: false`), il n'est transmis qu'à l'étape de publication ;
- verrous ESLint : le contenu ne peut importer du moteur que des types et des constantes ; dans le moteur, `Date` et les contournements de `Math.random` sont refusés ;
- interface : repère sans couleur sur la vue active, contrastes du contour de focus et du texte d'erreur, état d'erreur si le service worker ne s'enregistre pas, raccourci de plein écran pour macOS (tests écrits avant les corrections).

Réserves non traitées, en connaissance de cause :

- les actions GitHub sont référencées par leur étiquette de version (`@v7`) et non par leur empreinte. Ce sont des actions officielles de GitHub ; l'épinglage par empreinte pourra être fait au lot L8 ;
- la couleur de la barre du navigateur (`theme-color`) ne suit pas le thème choisi à la main (lot L8).

### D-015 : retouche d'un test d'acceptation après écriture du code

Le test « capture : fenêtre trop petite à 1024 × 700 » attend maintenant que le moteur et le cache hors ligne soient prêts avant de prendre la capture, comme les autres captures. Sans cette attente, l'image dépendait de la vitesse de la machine. Aucune vérification n'est retirée. Retouche faite par le chef de projet et validée par le relecteur.

### D-016 : état hors ligne de la barre d'état

- « Disponible hors ligne » n'est affiché que lorsque le service worker de l'application elle-même (même portée que son dossier de déploiement) est activé et contrôle la page.
- Si le service worker ne peut pas s'enregistrer ou s'installer, la barre d'état affiche « Hors ligne : indisponible. L'application a besoin du réseau pour s'ouvrir. » au lieu de rester sur « préparation en cours ».
- En développement (`pnpm dev`), il n'y a pas de service worker : la barre d'état affiche ce même état d'erreur. C'est attendu et sans effet sur la version déployée.
- **Limites connues, reportées au point ouvert O-6** : à la première visite d'un aperçu alors que le site principal est déjà installé, la page se recharge une fois toute seule ; après un rechargement forcé (Ctrl + Maj + R), la page n'est contrôlée par aucun service worker et l'état reste « préparation en cours » jusqu'au rechargement suivant.

### D-017 : test de bout en bout corrigé par le testeur

Le test « contrôlée par un service worker de portée parente » lisait `navigator.serviceWorker.ready`, dont le résultat dépend du moment de sa première lecture par l'application. Il expirait avec la correction de l'interface alors que le comportement visé était atteint. Le testeur l'a réécrit pour lire le contrôleur et les enregistrements. Les assertions sur l'application sont inchangées, et le test échoue toujours contre l'ancien code (20 exécutions sur 20).

### D-018 : « speakON » et « etherCON » gardés tels quels

- **Contexte** : ce sont des marques déposées d'un fabricant de connecteurs. Le PRD les emploie (sections 4 et 7) et interdit par ailleurs tout nom de marque (point ouvert O-7).
- **Décision d'Hervé (09/12/2026)** : « on utilise les vrais termes speakON et etherCON ». Ce sont les noms d'usage du métier pour ces connecteurs.
- **Portée** : exception limitée à ces deux noms de connecteurs, dans les libellés et les identifiants. Aucun nom de fabricant, aucun logo, aucune autre marque.

### D-019 : lot L0 validé par Hervé

- GitHub Pages a été activé sur le dépôt : l'aperçu `https://herve-obe.github.io/Labo-Sono/apercu/lot-L0-socle/` répond et sert le dernier déploiement (constaté le 09/12/2026).
- **Validation d'Hervé (09/12/2026)** : « je valide ». La branche `lot/L0-socle` est fusionnée dans `main`.
- **Question restée ouverte** : Hervé indique ne pas comprendre le principe de l'hébergement, « le but est d'utiliser cette page en local ». Le PRD (section 10) retient une PWA diffusée par un lien, qui fonctionne hors ligne après la première visite. L'explication lui est donnée et la question lui est posée : ce mode de diffusion lui convient-il, ou attend-il aussi un fichier à ouvrir par double-clic comme le Labo Réseau Audio ? Voir le point ouvert O-10.

## 10/12/2026

Réponses d'Hervé au plan du lot L1.

### D-020 : diffusion par GitHub seulement, et version locale

- **Demande d'Hervé** : « je ne veux pas avoir besoin d'héberger le logiciel, je préfère uploader le logiciel depuis github ou depuis un disque dur mais je ne veux pas devoir l'héberger sur internet ou sur un site autre que sur github ».
- **Décision** :
  - aucun hébergeur autre que GitHub. Cloudflare Pages, laissé ouvert par le PRD (section 10), est écarté. Le site GitHub Pages du dépôt reste le lien de diffusion de la PWA ; il confirme D-002 ;
  - une **version locale** s'ajoute à la PWA : un fichier que l'on télécharge depuis GitHub ou que l'on copie depuis un disque dur, et qui s'ouvre sur le poste sans serveur et sans Internet. C'est un ajout au PRD, demandé par Hervé ; la PWA du PRD est conservée.
- **Mise en oeuvre** : essai de faisabilité en cours (fichier unique `labo-sono.html`). Le résultat et la forme retenue seront consignés ici avant tout développement. Clôt le point ouvert O-10.

### D-021 : valeurs des hypothèses du simulateur

- **Décision d'Hervé** : le chef de projet propose des valeurs génériques, avec plusieurs plages par source ; Hervé les valide.
- **Mise en oeuvre** : tableau proposé dans le cahier du lot L1, chaque valeur avec sa source documentaire quand il en existe une, et marquée « hypothèse du simulateur » dans les données et dans le Mémo.

### D-022 : seuils et valeurs cibles

- **Décision d'Hervé** : on prend les valeurs cibles recommandées par les documents techniques officiels (EBU, ITU, etc.). Si une autre valeur reste nécessaire, la demande lui est faite précisément, valeur par valeur.

### D-023 : impédance calculée

- **Décision d'Hervé** : le moteur calcule la perte de niveau du pont diviseur entre l'impédance de source Zs et l'impédance de charge Zc : perte = 20 log10(Zc / (Zs + Zc)), en dB. C'est une formule, pas une valeur supposée.

### D-024 : câble USB ajouté

- **Décision d'Hervé** : le câble USB est ajouté à la liste des câbles. Le PRD cite une « interface USB » (section 4) sans câble USB. Clôt le point ouvert O-4.

### D-025 : banc d'essai provisoire du moteur

- **Décision d'Hervé** : accord pour une page provisoire qui affiche les 50 cas de référence du lot L1 (valeur attendue, valeur calculée, écart). Elle sert à la validation du lot et sera retirée au lot L2.

### D-026 : version locale, résultat de l'essai de faisabilité

- **Contexte** : D-020 annonçait un essai. Il a été fait le 10/12/2026 sur une copie de travail ; rien n'est encore intégré à l'application.
- **Résultat** : concluant. Une construction particulière (`vite build --mode singlefile`) produit un seul fichier `labo-sono.html` d'environ 470 ko (471 267 octets à l'essai), qui s'ouvre par double-clic, sans serveur et sans Internet. Le moteur tourne dans un Web Worker créé depuis le fichier lui-même ; les polices sont intégrées ; il n'y a pas de service worker.
- **Vérifié** : 13 contrôles au vert sous Chromium sans écran, en `file://` (moteur prêt, cinq vues, thème, stockage local, aucune requête réseau). Dans la copie de travail : types, style, 285 tests unitaires et 236 parcours au vert.
- **Non vérifié** : double-clic sur un poste réel (Chrome, Edge), Firefox, Safari, dialogues de choix de fichier, fichier marqué « téléchargé depuis Internet » par le système. Le fichier d'essai a été remis à Hervé pour un essai sur son poste.
- **Limites connues sous `file://`** : le stockage du navigateur est partagé entre tous les fichiers ouverts depuis le disque ; l'application ne s'installe pas et ne se met pas à jour seule (on remplace le fichier) ; le dossier Rendus du mode examen (lot L7) devra être étudié à part.
- **Conséquences** : la barre d'état reçoit un nouvel état « Version locale : fonctionne sans Internet » (`data-state="local"`), ce qui complète le contrat du lot L0. Le correctif de l'essai est gardé dans `docs/lots/essais/version-locale.patch`.
- **Décision technique** : le fichier est construit par l'intégration continue et publié sur le site GitHub Pages du dépôt, à côté de la PWA, avec un lien de téléchargement. Rien n'est hébergé ailleurs que sur GitHub (D-020). L'intégration se fait dans le lot L1, par les tâches 9 à 11 de `docs/PROGRESS.md`, si l'essai d'Hervé sur son poste est concluant.

### D-027 : documents du lot L1 soumis à Hervé

- **Contexte** : D-021 et D-022 demandent des valeurs proposées par le chef de projet et des seuils tirés des documents officiels.
- **Fait le 10/12/2026** :
  - `docs/lots/L1-recherche-valeurs-officielles.md` et `docs/lots/L1-recherche-niveaux-sources.md` : ce que disent les textes et les sources publiées, avec leur niveau de fiabilité ;
  - `docs/lots/L1-hypotheses.md` : valeurs proposées (trois plages par source, micros, boîtes de direct, entrées et sorties) et sept questions sur ce qu'aucun document officiel ne fixe ;
  - `docs/lots/L1-cas-de-reference.md` : les 50 cas, posés par `scripts/generate-l1-reference-cases.mjs`, qui n'utilise pas le moteur.
- **Règle** : aucun code du moteur avant la validation des 50 cas et des réponses aux sept questions par Hervé.

## 14/12/2026

### D-028 : cahier des 50 cas validé, réponses aux sept questions

- **Décision d'Hervé** : les 50 cas sont validés, avec deux corrections de rédaction (cas 1 : tension de référence de 1,23 V eff. pour +4 dBu ; voir D-029). Le code du lot L1 peut commencer.
- **Réponses aux questions de `docs/lots/L1-hypotheses.md`** :

| Question                                             | Réponse d'Hervé                                                                                           |
| ---------------------------------------------------- | --------------------------------------------------------------------------------------------------------- |
| A. Fenêtre cible de crête en analogique              | 0 à +9 dBu, pour respecter l'ITU-R BS.645 (niveau maximal permis à 9 dB au-dessus du niveau d'alignement) |
| B. Signal entre le haut de la cible et la saturation | État « correct », avec l'avertissement « marge réduite »                                                  |
| C. Seuil « trop faible »                             | Crête sous -18 dBFS, ou sous 0 dBu en analogique, jugé seulement sur les points de niveau ligne           |
| D. Écrêtage des étages analogiques                   | +22 dBu pour les entrées et sorties ligne professionnelles génériques (hypothèse du simulateur)           |
| E. Liaison asymétrique signalée                      | Au-delà de 6 m                                                                                            |
| F. Défaut d'impédance                                | Charge inférieure à 5 fois l'impédance de source                                                          |
| G. Modèles                                           | Loi en 1/r jusqu'à 0,05 m ; transformateur idéal ; sorties en parallèle calculées                         |

- **Conséquence** : la fenêtre cible n'est plus la même dans les deux domaines. En numérique : -18 à -6 dBFS (PRD). En analogique : 0 à +9 dBu, ce qui correspond à -18 à -9 dBFS. Le contrat du lot porte les deux fenêtres.
- **Version locale** : Hervé a ouvert le fichier d'essai par double-clic sur son poste ; il s'ouvre et affiche les bonnes informations. Les tâches 9 à 11 du lot L1 sont lancées (D-026).
- **Valeurs** : parties 2 (sources électriques) et splitter passif validés tels quels. Batterie : voir D-031. Micros et boîte de direct active : voir D-030.

### D-029 : rédaction « correspond à » entre analogique et numérique

- **Décision d'Hervé** : un niveau analogique n'est pas égal à un niveau numérique. On n'écrit pas « -18 dBFS = 0 dBu » mais « -18 dBFS correspond à 0 dBu ».
- **Portée** : interface, Mémo, messages du moteur, données du paquet de contenu, documentation, commentaires. Le PRD, gelé, garde sa rédaction ; le texte de la valeur de référence `alignment-level` du contenu, qui recopiait le PRD, est corrigé au lot L1.

### D-030 : micros et boîte de direct génériques alignés sur des modèles de référence

- **Décision d'Hervé** : les appareils génériques prennent les valeurs de modèles courants qu'il a désignés : dynamique chant, micro de surface, col de cygne, micros cravate (moyenne de deux fabricants), serre-tête, boîte de direct active. Les dynamiques instrument admettent jusqu'à 160 dB SPL.
- **Mise en oeuvre** : les valeurs sont relevées dans les documents des fabricants et consignées, avec leur source, dans `docs/lots/L1-recherche-modeles-de-reference.md` (document interne). Les noms de modèles et de marques n'apparaissent ni dans l'application, ni dans les données, ni dans le Mémo : la note d'hypothèse dit « valeur alignée sur un modèle courant du commerce ».
- **Statut des valeurs** : elles restent des hypothèses du simulateur (D-012), puisqu'aucune norme ne les fixe.

### D-031 : niveaux des éléments de batterie relevés

- **Décision d'Hervé** : les niveaux proposés étaient trop bas. Repères donnés : caisse claire jouée fort 115, voire 120 dB SPL ; tom 105 à 110 dB SPL ; cymbale (de type china) 105 dB SPL ; grosse caisse 140 dB SPL à la sortie de la peau de résonance.
- **Lecture retenue par le chef de projet, confirmée par Hervé le 16/12/2026 (D-040)** : ces repères sont des niveaux de crête, à 1 m pour la caisse claire, le tom et la cymbale, et au contact de la peau (0,05 m) pour la grosse caisse, soit 114 dB à 1 m par la loi en 1/r. Le niveau moyen s'en déduit par un facteur de crête de 20 dB, hypothèse sans source. Motif : cette lecture recoupe la valeur publiée de 120 dB crête à 1 m pour une caisse claire et donne des niveaux plausibles en sortie de micro ; l'autre lecture (repères pris comme niveaux moyens) donne jusqu'à +19 dBu en sortie de micro. Question posée à Hervé le 14/12/2026, avec deux autres confirmations (sensibilité du dynamique chant, versions des micros cravate) : `docs/lots/L1-hypotheses.md`, partie 7.

### D-032 : banc d'essai et version locale, choix de réalisation

- **Conversions du banc d'essai** : 16 des 50 cas sont de simples conversions d'unités. Le banc les fait calculer dans le Web Worker par un message provisoire `bench-conversion`, propre à l'application ; le protocole du moteur (`ping`, `evaluate`, `check-connection`) n'est pas modifié. Ce message disparaît avec le banc d'essai au lot L2 (D-025).
- **Construction** : `pnpm build` produit le site complet en trois temps : version locale (`vite build --mode singlefile`), PWA, puis copie du fichier dans `telecharger/labo-sono.html`. L'intégration continue n'a pas changé : elle publie toujours `packages/app/dist`. `pnpm build:local` construit la version locale seule. Le script `build:pwa` n'existe que dans le paquet `app` : il sert d'étape à `pnpm build` et ne se lance pas seul, car il donne un site dont le lien de téléchargement ne mène à rien.
- **Fichier local hors précache** : le service worker ne met pas `telecharger/labo-sono.html` en cache. Le téléchargement demande donc une connexion ; une fois le fichier sur le disque, il n'en demande plus.
- **Choix d'interface non prévus par le contrat** : colonne « Grandeur » dans le tableau du banc ; verdicts écrits en toutes lettres (« Retrouvé », « Non retrouvé », « En attente ») en plus de la pastille, pour ne pas porter l'information par la seule couleur ; code du banc chargé à la demande ; lien « Télécharger la version locale » visible même quand la fenêtre est trop petite ; lien absent dans la version locale elle-même.
- **Catalogue transmis à chaque requête** : le moteur est sans mémoire (`evaluate(catalog, installation)`). Suffisant pour le lot L1 ; à revoir au lot L2 si le coût se voit à l'usage.

### D-033 : simplifications ajoutées par le moteur

Le contrat du lot ne disait rien de ces cas. Le moteur les traite ainsi ; chacun porte la marque `HYPOTHÈSE DU SIMULATEUR` dans le code et sera repris dans le Mémo (lot L8) :

| Cas                                                                                    | Traitement                                                                                                        |
| -------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| Câble entre un port analogique et un port numérique, ou vers un port sans niveau audio | Aucun signal ne passe ; la conversion se fait dans un appareil (étages `adc` et `dac`), jamais dans un câble      |
| Sortie sans impédance déclarée                                                         | Source de tension parfaite (0 Ω)                                                                                  |
| Entrée sans impédance déclarée                                                         | Ne charge pas la source                                                                                           |
| Gain ou atténuateur sur un chemin passif                                               | Rapport de tension idéal, à la manière d'un transformateur : les impédances sont ramenées par le carré du rapport |
| Micro placé devant plusieurs sources                                                   | Il capte la plus forte à sa capsule (pas de somme acoustique en V1)                                               |
| Plusieurs signaux sur un même point                                                    | Pas d'addition avant le lot L3 (bus de mixage) : le niveau retenu est celui du signal le plus fort                |
| Liaison entre un port symétrique et un port asymétrique                                | Niveau inchangé ; le défaut « liaison asymétrique longue » s'applique au-delà de 6 m (D-028, E)                   |
| Coupure (`mute`) active sur un chemin passif                                           | Le chemin est ouvert : rien ne passe, et les ports en aval sont à l'état « coupure »                              |
| Signal qui reviendrait par un port de son propre trajet                                | Il n'y repasse pas (une boucle ne tourne pas sans fin)                                                            |
| Boucle de transformateurs dont les rapports ne se referment pas                        | Résultat stable et fini, mais sans valeur physique ; aucun défaut du PRD ne s'y prête, aucun n'est ajouté         |
| Chemin actif entre deux domaines sans étage de conversion                              | Conversion par l'alignement quand même ; le schéma du contenu refuse cette description                            |
| Câble portant le même identifiant qu'un câble déjà posé                                | `checkConnection` ne le compte pas comme occupant : c'est le même câble que l'on déplace                          |
| Générateur posé sur un port numérique                                                  | Niveau converti par l'alignement                                                                                  |
| Étage `adc` sur un signal déjà numérique, ou `dac` sur un signal déjà analogique       | Sans effet ; le schéma du contenu refuse cette description                                                        |

Après la première relecture (14/12/2026), deux cas ne sont plus traités en silence : un transformateur sur un chemin actif et un paramètre hors bornes lèvent une erreur (D-037).

### D-034 : fenêtre cible analogique tirée de l'ITU-R BS.645

- **Constat** : la section 6 du PRD cite EBU R 68, EBU R 128 et ITU-R BS.1770, pas l'ITU-R BS.645. La fenêtre cible analogique de 0 à +9 dBu (D-028, question A) vient de ce dernier texte.
- **Statut** : décision explicite d'Hervé du 14/12/2026, dans le cadre fixé par D-022 (valeurs des documents officiels EBU et ITU). La fenêtre numérique du PRD (-18 à -6 dBFS) est inchangée. À signaler comme complément au PRD dans le compte rendu du lot.

### D-035 : natures de signal admises par une entrée (`accepts`)

- **Contexte** : le défaut « niveau inadapté » comparait la nature du signal à celle du port. Un clavier (décrit comme `instrument`) sur une entrée ligne, ou un lecteur (`line`) sur la boîte de direct active, était signalé à tort. Relevé par le chef de projet, confirmé par le relecteur.
- **Décision technique** : un port d'entrée peut déclarer la liste `accepts` des natures qu'il admet ; sans elle, il n'admet que la sienne. Le clavier sort un signal de nature `line` asymétrique ; l'entrée de la boîte de direct active admet `instrument` et `line`. Aucune valeur chiffrée ne change.
- **Conséquence à montrer à Hervé** : le port du clavier est désormais jugé comme un point de niveau ligne (D-028, réponse C). Joué doucement (crête à -10 dBu), il est « trop faible » ; à l'effort moyen, sa crête est juste à 0 dBu, donc « trop faible » dès qu'il est chargé. Le lecteur et le smartphone, de niveau grand public, sont dans la même situation (voir O-15).

### D-036 : règle D-012 resserrée

- **Contexte** : réserve bloquante du relecteur. Le schéma acceptait un rattachement à une valeur de référence sans comparer les valeurs (un niveau nominal de 17 dBu rattaché à « +4 dBu » passait), et une seule hypothèse écrite sur `ports` ou `generators` couvrait toutes les valeurs de l'appareil.
- **Décision technique** : un rattachement désigne une valeur feuille, et le schéma vérifie que valeur et unité égalent une grandeur de la valeur de référence citée. Une hypothèse descend au moins jusqu'à un port, un étage ou un générateur. Détail : `docs/lots/L1-contrat.md`, partie 8, points 33 et 34.
- **Tests du lot L0 relâchés** : les tests qui fixaient la sensibilité de 2 mV/Pa et « aucune autre valeur » dans le catalogue ont été réécrits au lot L1, puisque D-030 change ces valeurs. Ils sont remplacés par un tableau de test qui fixe chaque valeur du catalogue d'après `docs/lots/L1-hypotheses.md` (point 41 du contrat).

### D-037 : bornes contrôlées par le moteur

- **Contexte** : le moteur ne vérifiait que le genre d'un paramètre. Une atténuation de +13 sur la boîte de direct active (bornes -40 à 0) était calculée comme un gain.
- **Décision technique** : le moteur refuse, par une erreur en français, un paramètre numérique hors des bornes `min` et `max` de son modèle, une longueur de câble négative, et un transformateur décrit sur un chemin actif. Le pas n'est pas contrôlé. Motif : le moteur est le seul garde-fou pour une installation importée ou un rendu d'examen (lots L6 et L7) ; l'interface, elle, ne propose que des valeurs valides.

### D-038 : captures vivantes

- **Contexte** : relevé par le relecteur. `pnpm e2e` réécrit à chaque passage les captures de tous les lots. Celles de `docs/captures/L0/` ont changé au lot L1, parce que la vue Plateau porte le bouton du banc d'essai et la barre d'état le lien de téléchargement.
- **Décision technique** : les captures sont vivantes. Le dossier `docs/captures/<lot>/` montre l'état actuel des écrans que ce lot a introduits, pas leur état au jour de la validation. L'état validé par Hervé se retrouve dans l'historique Git, au commit de fusion du lot dans `main`.
- **Conséquences** : une capture qui change sans raison apparente est un signal à examiner en relecture. Les captures `plateau-bouton-banc-clair` du lot L1 doublent aujourd'hui `plateau-clair` du lot L0 ; elles disparaissent avec le banc d'essai au lot L2 (D-025).

### D-039 : relectures du lot L1, fusion validée sous réserve

- **Trois passes** du relecteur, qui n'a écrit aucun code : moteur, contenu, tests et documents ; interface, version locale et construction ; contrôle final de la branche entière.
- **Deux réserves bloquantes, levées** : la règle D-012 se contournait (D-036) ; les parcours passaient avec un banc d'essai qui n'interrogeait pas le moteur (52 parcours le détectent désormais).
- **Verdict du contrôle final** : fusion validée sous réserve, aucune réserve bloquante sur le code, les données ou les tests. Condition : corriger `docs/PROGRESS.md`, où des états du lot L1 avaient été écrits par erreur dans le tableau du lot L0. Corrigé le 14/12/2026.
- **Corrigé après le contrôle final** : section « Simplifications retenues » de `docs/lots/L1-hypotheses.md` complétée ; écriture des additions dans le cahier (« - 0,83 » au lieu de « -0,83 ») ; test du refus de rattacher un rapport de transformateur ; note du catalogue qui citait un numéro de lot.
- **Accepté sans correction** : l'appel du contrôle d'unité par le banc n'a pas de test propre, et les annonces aux lecteurs d'écran du banc ne sont pas prouvées par un parcours. Le banc est provisoire et disparaît au lot L2 (D-025).
- **Reporté** : voir O-17 et O-18.

## 16/12/2026

### D-040 : lot L1 validé par Hervé

- **Décision d'Hervé** : le lot L1 est validé. Les sept étapes de la procédure de test sont concluantes, y compris la version locale ouverte sans connexion. Essais refaits par Hervé sous Firefox : tous concluants.
- **Valeurs confirmées** : les repères de batterie de D-031 sont des niveaux de crête ; le micro dynamique chant garde 1,85 mV/Pa ; le micro cravate garde 19 mV/Pa (D-030). Aucune donnée ne change : c'étaient les lectures retenues.
- **Suite** : la branche `lot/L1-moteur` est fusionnée dans `main`. Les trois conséquences des valeurs validées (O-15 : défaut d'impédance sur le splitter passif, sources de niveau ligne jugées « trop faible », 48 V manquant sur un micro non relié) n'ont pas reçu de réponse ; elles sont reposées au début du lot L2.

### D-041 : plan du lot L2 accepté, trois règles d'état revues

- **Décisions d'Hervé (16/12/2026)**, en réponse au plan du lot L2 (`docs/PROGRESS.md`) :

| Question                                                                        | Réponse d'Hervé                                                                                                                                                                                                                                                                                                                 |
| ------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1. Chaîne du critère d'acceptation (« micro, DI, ampli, enceinte »)             | Accord : un micro chant et une guitare avec sa boîte de direct, deux entrées micro génériques, un ampli 2 canaux, deux enceintes passives, câblés à la souris en moins de 2 min                                                                                                                                                 |
| 2. Catalogue du lot L2                                                          | Accord : entrées pour le lecteur (RCA) et le smartphone (mini-jack), entrée instrument, ordinateur ; boîtier de scène et multipaire analogiques, splitter actif ; ampli 2 canaux, enceinte passive, enceinte active, retour. Le HF, les traitements, le processeur, l'écoute et l'enregistrement viennent avec les lots L3 à L5 |
| 3. Charge inférieure à 5 fois l'impédance de la source (cas du splitter passif) | Devient un avertissement, plus un défaut                                                                                                                                                                                                                                                                                        |
| 4. État « trop faible »                                                         | Jugé seulement après le premier étage de gain                                                                                                                                                                                                                                                                                   |
| 5. « Alimentation fantôme manquante »                                           | Signalée seulement quand l'appareil est relié à une entrée                                                                                                                                                                                                                                                                      |

- **Conséquences** : les règles D-028 (réponses C et F) sont modifiées par les réponses 3 et 4. Le point ouvert O-15 est clos. Le moteur, ses tests et le Mémo suivent au lot L2.
- **À préciser avec Hervé** : la réponse 3 laisse le simulateur sans aucun défaut d'impédance au lot L2. Un seuil plus bas, sous lequel la charge redevient un défaut, est proposé dans `docs/lots/L2-hypotheses.md`.

## 17/12/2026

### D-042 : valeurs du lot L2 validées par Hervé

Hervé a validé sans correction les six points de `docs/lots/L2-hypotheses.md` (partie 12). Le contrat du lot devient ferme ; les valeurs y sont reprises champ par champ (partie 7).

| Point                                           | Décision                                                                                                                                                           |
| ----------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Ampli 2 canaux                                  | 500 W sous 8 Ω par canal (+38,2 dBu), gain fixe de 32 dB, sensibilité de +6,2 dBu, atténuateur de -40 à 0 dB, ouvert par défaut                                    |
| Enceinte passive et retour                      | 8 Ω, 96 dB SPL (1 W, 1 m), 250 W de puissance de bruit                                                                                                             |
| Enceinte active, entrées génériques, ordinateur | Parties 3, 4 et 5 du document                                                                                                                                      |
| Transport                                       | Boîtier de scène 8/4 avec 30 m de multipaire ; splitter actif à 3 sorties, qui fournit le 48 V                                                                     |
| Câbles et plan                                  | Longueurs du commerce par type ; plan « Petite salle » de 16 m sur 12 m                                                                                            |
| Règles du moteur                                | Avertissement « source chargée » sous le rapport 5 ; défaut d'impédance sous le rapport 1 ; visée d'un micro jusqu'à 10 m ; faisabilité d'un câble en ligne droite |

Choix de réalisation ajoutés par le contrat, à reprendre dans le Mémo comme hypothèses du simulateur :

- le défaut « liaison asymétrique longue » ne s'applique pas à une liaison d'enceinte : c'était déjà la règle du lot L1 (il ne concerne que les réseaux de nature micro, ligne ou instrument), rien n'a été ajouté (corrigé le 18/12/2026) ;
- la distance entre un micro et sa source se saisit dans l'inspecteur et ne dépend pas des positions sur le plan ; l'inspecteur propose 0,10 m ;
- une liaison stéréo (mini-jack, paire de RCA) est un seul signal par connecteur ;
- au lot L2, l'ampli écrête sur sa tension de sortie, quelle que soit la charge ; charge minimale, puissance sous 4 Ω, mode pont, position « fermé » de l'atténuateur et embase de renvoi des enceintes passives viennent au lot L5.

La recherche (`docs/lots/L2-recherche-valeurs.md`) n'a lu les normes IEC 61938, 60268-3 et 60268-5 que dans leurs éditions de 1996, 2000 et 2003 ; AES2 n'a pas été lue. Clôt O-13.

## 18/12/2026

### D-043 : précisions du contrat du lot L2 et effets sur le lot L1

Les testeurs ont relevé les points que le contrat laissait ouverts ; ils sont tranchés dans les parties 8 et 9 de `docs/lots/L2-contrat.md`. Aucun ne touche au PRD ni aux valeurs validées par Hervé. Ceux qui changent un acquis du lot L1 :

| Sujet                     | Décision                                                                                                                                                                                                                                                                               |
| ------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Entrée d'un chemin passif | Elle peut déclarer une impédance, mise en parallèle avec la charge ramenée par le chemin (enceinte active et son renvoi ; au lot L5, enceintes passives en parallèle). Le point 35 du contrat du lot L1 est modifié d'autant                                                           |
| Règle D-012 (O-18)        | Un rattachement chiffré nomme sa grandeur (`quantity`), et chaque grandeur liste les champs qu'elle admet (`fields`). Un niveau maximal de +4 dBu ne se rattache plus au niveau ligne professionnel. Clôt O-18, avec deux tests du moteur ajoutés pour les deux cas restés sans preuve |
| Tests du lot L1           | Une vingtaine de tests du moteur adaptés (27 lignes d'attente retirées ou remplacées, 3 dans le contenu) aux trois règles d'état de D-041 ; les décomptes du catalogue passent à 29 équipements, 21 profils et 10 réglages. Aucun niveau en dB ne change                               |
| Cas de référence          | Un câble a désormais des longueurs obligatoires : les 32 câbles de test des 50 cas reçoivent une liste de longueurs. Intitulés, installations et résultats attendus sont inchangés                                                                                                     |
| Banc d'essai du lot L1    | Parcours et captures retirés (D-025) ; les 50 cas restent prouvés par les tests du contenu                                                                                                                                                                                             |
| Liaison d'enceinte longue | Aucune règle ajoutée : le défaut de liaison asymétrique ne concernait déjà que les niveaux micro, ligne et instrument (lot L1). La mention contraire de D-042 est corrigée                                                                                                             |

### D-044 : simplifications et lectures du moteur au lot L2

Le moteur traite ainsi les cas que le contrat ne détaillait pas. Les trois premières lignes portent la marque `HYPOTHÈSE DU SIMULATEUR` dans le code et seront reprises dans le Mémo (lot L8).

| Cas                                                                           | Traitement                                                                                                                                                               |
| ----------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Distance à couvrir par un câble                                               | Ligne droite entre les parties qui portent les deux ports ; ni cheminement, ni mou                                                                                       |
| Distance entre un micro et sa source                                          | Saisie, indépendante des positions sur le plan                                                                                                                           |
| Pose d'un appareil en plusieurs parties                                       | Si le retour à la grille éloignait une partie au-delà de la liaison, elle est posée sur la première                                                                      |
| Marge d'arrondi de 1e-9 m                                                     | Appliquée aussi aux bords du plan et au retour à la grille ; sans effet avec le pas de 0,25 m                                                                            |
| Distance écrite dans un message                                               | Arrondie au centimètre supérieur, pour ne jamais écrire qu'un câble de 5 m est trop court pour « 5 m »                                                                   |
| Ordre des contrôles de `add-cable`                                            | Références, longueur dans la liste du modèle, branchement, distance                                                                                                      |
| Messages                                                                      | Aucun identifiant : un appareil est nommé par le libellé de son modèle, un port et un réglage par leur libellé, un câble par son libellé et sa longueur                  |
| Document importé                                                              | Un nombre illisible donne `invalid-value`, un objet manquant ou mal typé `invalid-document` ; les champs en trop sont ignorés ; des positions hors grille sont acceptées |
| `aim-microphone`                                                              | La visée est remplacée à sa place ; contrôles dans l'ordre : micro et source introuvables, appareil sans capsule, distance                                               |
| `unaim-microphone` sans visée                                                 | Accepté, sans effet                                                                                                                                                      |
| Action ou requête illisible                                                   | Refus `invalid-value` ou réponse `error`, jamais d'exception                                                                                                             |
| Action d'un genre connu dont une référence manque (modèle, extrémités, câble) | Refus `unknown-reference`                                                                                                                                                |
| Erreur du calcul après une action acceptée                                    | Réponse `error`, session inchangée                                                                                                                                       |
| `phantom-missing`                                                             | « Relié » se lit sur le réseau électrique de la sortie, chemins passifs compris ; un câble entre deux domaines ne compte pas                                             |

### D-045 : suites de la première relecture du lot L2 (moteur et contenu)

- **Contexte** : le relecteur a relu `packages/engine` et `packages/content` (2348 tests verts, une centaine de mutations du moteur, 121 du contenu). Aucune réserve bloquante ; quatre points à corriger.
- **Décisions** (contrat du lot L2, partie 8.5) :

| Point                                | Décision                                                                                                                                                                                                           |
| ------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Rapport d'impédance exactement 1     | Les seuils se comparent avec une marge relative de 1e-9 : le résultat ne dépend plus de l'arrondi du calcul à travers un transformateur. Le test du lot L1 affaibli (« défaut ou avertissement ») redevient strict |
| Longueurs des câbles                 | Hypothèse du simulateur comme les autres : chaque câble du catalogue la porte dans une liste `assumptions`, que le Mémo reprendra. Pas d'exemption à la règle D-012                                                |
| Liaison stéréo                       | Hypothèse portée par le connecteur de tout port mini-jack ou RCA du catalogue (entrée grand public, ordinateur, lecteur, smartphone)                                                                               |
| Deux visées d'un même micro (import) | Document refusé (`invalid-document`)                                                                                                                                                                               |
| Position d'une partie inconnue       | `invalid-document` (position sans objet) ; le texte du contrat est aligné sur le moteur                                                                                                                            |
| Champ en trop dans un fichier        | Refusé à l'import et à la relecture de la sauvegarde : le schéma du document est exact. La tolérance du moteur notée en D-044 reste une seconde barrière, hors du chemin de l'import                               |
| Règles sans test                     | Un test par règle signalée par le relecteur (huit pour le moteur, cinq pour les schémas du contenu)                                                                                                                |

- **Laissé tel quel, en connaissance de cause** : `set-param` vers la valeur par défaut ajoute une entrée d'historique ; `reduceSession` rend le document présent par référence (sans effet à travers le Worker, qui copie) ; deux types nommés `Probe` coexistent (cas de référence du contenu, sonde du moteur).
- **Point ouvert O-19** : lecture d'une sonde entre deux ports d'un même domaine.

## 01/01/2027

### D-046 : captures des lots validés gelées, trois parcours du lot L2 corrigés

- **Contexte** : `pnpm e2e` réécrivait sept captures versionnées de lots déjà validés par Hervé (cinq sous `docs/captures/L0`, deux sous `docs/captures/L1`), parce que les parcours de ces lots photographient la vue Plateau, qui change au lot L2. Par ailleurs, au premier passage complet sur l'interface du lot L2, 7 parcours échouaient aux deux tailles (776 réussis, 14 échecs) à cause de trois erreurs dans les tests.
- **Décision** : les captures d'un lot validé sont une archive ; un parcours ne les réécrit plus. La liste des lots gelés (`FROZEN_LOTS`, aujourd'hui `L0` et `L1`) est dans `packages/app/e2e/support/screen.ts`. Pour un lot gelé, le parcours garde tous ses contrôles sur l'image mais l'écrit dans le dossier de sortie non versionné de Playwright (`packages/app/test-results/captures/<lot>/`). Le parcours `captures-archive.spec.ts` contrôle la règle. Un lot s'ajoute à la liste quand Hervé l'a validé.
- **Conséquence acceptée** : en intégration continue, les images fraîches des lots gelés ne sont conservées qu'en cas d'échec. L'archive versionnée suffit.
- **Parcours corrigés par le testeur** (aucun défaut de l'application) :

| Parcours                     | Erreur                                                                                                    | Correction                                                                                               |
| ---------------------------- | --------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------- |
| `plateau-critere.spec.ts`    | 13 ports attendus, alors que la chaîne du critère en compte 14                                            | Constante `CRITERION_PORTS = 14`, addition en commentaire                                                |
| `plateau-sauvegarde.spec.ts` | Deux documents écrits à la main avec les bouts du câble XLR à l'envers (refus du genre avant la longueur) | Bouts dans le sens du modèle : `ends[0]` reçoit l'extrémité 0 du câble                                   |
| `version-locale.spec.ts`     | « correct » attendu avec 35 dB de gain sur une voix au niveau moyen (-1,66 dBu, donc « trop faible »)     | Voix au niveau fort : -29,66 dBu à 0 dB (« trop faible »), +5,34 dBu à 35 dB (« correct »), calcul écrit |

### D-047 : suites de la seconde relecture du lot L2 (interface)

- **Contexte** : le relecteur a relu l'interface au commit `99b65fe` (types, style et 2558 tests verts chez lui, sondes sur la règle ESLint, banc du magasin de session, 22 mutations du client du Worker, calcul des contrastes). Verdict : validé sous réserve. Aucun défaut de code qui casse le contrat ; une réserve bloquante et onze points à corriger.
- **Réserve bloquante, levée par la mise en conformité** : le PRD (section 10) demande « IndexedDB local » ; la sauvegarde du plateau utilisait le stockage simple du navigateur, et le contrat (4.6) ne précisait pas. On suit le PRD : le document est écrit dans IndexedDB (contrat, point 13). La préférence de thème reste dans le stockage simple, où le lot L0 validé l'a mise pour être lue avant le premier affichage : écart mineur, à signaler à Hervé à la livraison.
- **Décisions** (contrat du lot L2, partie 9.3) :

| Point                                  | Décision                                                                                                                                                                         |
| -------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Échec de sauvegarde                    | Dit à l'utilisateur (`storage-unavailable`), visible par `data-save` ; le bandeau de mise à jour n'affirme plus une sauvegarde qui n'a pas eu lieu                               |
| Import sans borne                      | Fichier de plus de 1 Mo refusé sans lecture (hypothèse de l'interface) ; import inactif hors session                                                                             |
| Délai de garde dépassé                 | La vue le traite comme une panne : erreur jusqu'au rechargement, Worker arrêté, file vidée. Plus de désynchronisation possible entre le moteur et l'affichage                    |
| Réponse `error` du moteur              | Refus de code `engine-error`, moteur toujours « prêt »                                                                                                                           |
| Champ numérique                        | Envoi à la validation et non à chaque frappe : plus de refus en rafale pendant la saisie de « 0,05 »                                                                             |
| Touche Entrée dans le choix du câble   | Dialogue modal, Entrée agit sur le bouton qui a le focus, plus d'écoute globale                                                                                                  |
| Port « correct » qui porte des défauts | La ligne du port dans l'inspecteur reprend la marque du plan et le mot « défaut » ou « avertissement » ; chaque phrase nomme son port. Le mot « correct » reste l'état du signal |
| Styles de boutons écrasés              | L'action principale et l'état armé retrouvent leur fond distinct                                                                                                                 |
| Contraste des câbles en thème clair    | Au moins 3 pour 1 sur chaque zone, avec les jetons existants, sans toucher à la palette validée                                                                                  |
| Règle ESLint de frontière (O-17)       | Trois contournements fermés ; le contrat dit désormais « types et constantes »                                                                                                   |
| Valeurs non marquées                   | Seuil de glisser unique et délai de révocation marqués comme hypothèses de l'interface                                                                                           |
| Dix choix de l'interface hors contrat  | Six acceptés tels quels (point 29), quatre corrigés (délai de garde, champ numérique, Entrée, réponse `error` consignée)                                                         |

- **Tests** : le testeur écrit d'abord les parcours des points 13 à 29 et comble les trous relevés (ordre de tabulation, tracés « trop faible » et « saturation », réponses vides, sauvegarde vide, désarmement, « Fermer », rangée de chiffres, trois tests du client du Worker). L'agent interface corrige ensuite. Quatorze mutations listées par le relecteur sont rejouées à la fin.
- **Laissé pour le lot L8, en connaissance de cause** : chaque port est un arrêt de tabulation (pas de tabulation itinérante) ; barre d'outils sans navigation aux flèches ; plan redessiné en entier à chaque mouvement du pointeur ; à 1280 × 720 le choix du câble masque les deux appareils reliés ; les câbles traversent les symboles ; la panne du Worker est définitive, sans relance.
- **Point ouvert O-20** : contraste du bord des champs et des boutons.

### D-048 : suites de la relecture finale du lot L2

- **Contexte** : après les corrections de l'interface (commits `c7828f3` et `f58df37`), contrôle du chef de projet sur `f58df37` : `pnpm typecheck`, `pnpm lint`, `pnpm test` (38 fichiers, 2602 tests) et `pnpm e2e` (1034 parcours aux deux tailles) au vert, aucune capture modifiée après le passage. Relecture finale par un relecteur qui n'a rien écrit de ce code : validé sous réserve, aucune réserve bloquante, six points à corriger avant la livraison.
- **Décisions** (contrat du lot L2, partie 9.4) :

| Point                                              | Décision                                                                                                                                                                    |
| -------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Test du champ numérique à l'attente trop lâche     | Corrigé par le testeur : la valeur déjà envoyée ne repart pas, compte exact                                                                                                 |
| Règle ESLint contournable par un gabarit de chaîne | Fermé : gabarit sans expression traité comme une chaîne, import dynamique non littéral refusé (point 35)                                                                    |
| Ctrl + Z pendant une saisie non validée            | Abandonne la saisie comme Échap, n'annule rien sur le plateau (point 33)                                                                                                    |
| Lecture en échec à l'ouverture                     | Le plateau neuf n'est pas écrit avant la première action acceptée : une sauvegarde intacte n'est pas recouverte (point 30)                                                  |
| Touche Entrée maintenue sur un port                | Répétition ignorée dans le plan et dans le choix du câble (point 34)                                                                                                        |
| `data-save` après un échec                         | Reste `failed` jusqu'à une écriture réussie ; rappel `save-failed-note` sous le plan (points 30 et 31)                                                                      |
| Choix de l'interface hors contrat                  | Neuf acceptés tels quels et consignés (point 36), dont le nouveau dessin des câbles, à montrer à Hervé à la livraison                                                       |
| Attentes de test trop lâches                       | Resserrées par le testeur : épaisseur minimale du trait mesuré (point 26), repère numéroté d'une sonde (point 29), retour de `failed` à `saved`, texte `pending` du bandeau |

- **Ancienne sauvegarde** : un plateau écrit sous la clé `labo-sono:document` par un aperçu antérieur n'est ni relu ni migré. Aucune version validée par Hervé n'a écrit sous cette clé : seul un plateau d'essai de l'aperçu du lot L2 est concerné. À dire dans la note de livraison.
- **Laissé pour le lot L8** : message brut d'une exception de l'interface dans la barre d'état ; champ qui garde une valeur refusée jusqu'à la sortie du champ ; texte non numérique ignoré sans message ; sélecteur `dialog:modal` dans les raccourcis ; dessin d'un câble, d'un appareil ou d'un port qui ne répond pas à un clic synthétique d'une aide technique ; réponse `error` à l'ouverture de la session ; fermer un message par Échap désélectionne aussi ; couleur du voile écrite hors jetons.
- **Mutations** (prévues par D-047) : 61 mutations jouées par le testeur sur le commit `82b7ae1`, une à la fois. 54 tuées d'emblée ; 4 survivantes tuées par un test ajouté ou resserré (garde du glisser pendant la réponse du moteur, marque de défaut et d'avertissement dans l'inspecteur, retenue d'écriture levée par une action refusée) ; 3 sans effet observable, laissées telles quelles : « Nouveau plateau » est désarmé par deux chemins dont chacun suffit (écoute du pointeur, perte du focus), et la répétition d'Espace n'agit pas dans le plan.
- **Aperçu déployé** : essayé par le chef de projet sous Chromium, en ligne et en version locale téléchargée puis ouverte en `file://` : pose, câble, sauvegarde dans IndexedDB, rechargement. Non vérifié sous Firefox ni Safari.
- **Points ouverts O-21 et O-22** : voir le tableau.

## Points ouverts pour les lots suivants

| #    | Point                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              | Lot concerné         |
| ---- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------- |
| O-1  | Pénalités : le PRD (section 7) applique une pénalité pour tout nouveau problème créé. La référence ne l'applique qu'aux 10 exercices guidés (0,5 point par problème, plafond 1,5) ; les exercices générés ont une exigence « propre » à 1 point.                                                                                                                                                                                                                                                                                                                                                                                                   | L6                   |
| O-2  | Le PRD exige que le générateur résolve chaque exercice avant de le proposer. La référence n'a pas de solveur : c'est un développement neuf.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        | L6                   |
| O-3  | Le numéro d'exercice de la référence ne contient pas de version du générateur : toute évolution du générateur change les exercices derrière un même numéro.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        | L6, L7               |
| O-4  | Le PRD cite une « interface USB » parmi les équipements, mais aucun câble USB dans la liste des câbles. **Clos : voir D-024.**                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     | L1                   |
| O-5  | « Attendus de l'épreuve » du référentiel du BTS : valeurs à relever par Hervé (PRD, section 6).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    | L8 au plus tard      |
| O-6  | Mise à jour de l'application : en mode `autoUpdate`, toute page ouverte se recharge seule quand une nouvelle version est déployée, donc possiblement en plein travail ou en plein examen. À remplacer par une mise à jour proposée à l'utilisateur, jamais appliquée pendant un exercice ou un examen. **Clos pour le lot L2 (D-047, D-048) : mise à jour proposée par un bandeau, jamais appliquée sans un clic. Reste pour le lot L7 : ne pas la proposer pendant un examen.**                                                                                                                                                                   | L2, L7               |
| O-7  | « speakON » et « etherCON » sont des marques déposées d'un fabricant de connecteurs. Le PRD les emploie (sections 4 et 7) et interdit par ailleurs tout nom de marque. Ils figurent aujourd'hui dans un libellé de panne et dans des identifiants de connecteurs. Question posée à Hervé le 09/12/2026. **Clos : voir D-018.**                                                                                                                                                                                                                                                                                                                     | L1                   |
| O-8  | Raccourcis clavier de changement de vue (PRD, section 9) : absents au lot L0, qui ne les exige pas. **Clos : raccourcis 1 à 5 de changement de vue, annuler et rétablir (contrat du lot L2, parties 4.4 et 9.3).**                                                                                                                                                                                                                                                                                                                                                                                                                                 | L2                   |
| O-9  | Identifiants des 31 pannes : inventés en anglais par l'agent contenu à partir des libellés du PRD. À relire avant d'écrire les injections.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         | L6                   |
| O-10 | Diffusion « en local » : confirmer avec Hervé que la PWA (un lien, une première visite, puis usage hors ligne) répond à son besoin, ou étudier en plus un fichier unique à ouvrir par double-clic. Faisabilité du fichier unique non vérifiée (Web Worker, stockage, dossier Rendus). **Clos : voir D-020.**                                                                                                                                                                                                                                                                                                                                       | à trancher par Hervé |
| O-11 | Le PRD (section 6) cite EBU R 128 v4 : « -23 LUFS, tolérance ±0,5 LU hors direct ». La version en vigueur (v5, novembre 2023) donne -23,0 LUFS, ±0,2 LU pour les erreurs de mesure et ±1,0 LU en direct. Valeur à retenir pour le Mémo et les exigences : à trancher par Hervé.                                                                                                                                                                                                                                                                                                                                                                    | L5, L8               |
| O-12 | Port bidirectionnel : la règle « un signal ne repasse pas par un port de son trajet » interdit un aller-retour par un même port. Ne pas décrire un insert par un port `bidir` ; le transport des ports `network` (aucun niveau audio aujourd'hui) est à concevoir.                                                                                                                                                                                                                                                                                                                                                                                 | L3, L4               |
| O-13 | Clos par D-042 : entrées instrument et ligne grand public ajoutées au catalogue du lot L2.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         | L2                   |
| O-14 | Performances : la résolution du modèle et le parcours des signaux croissent comme le carré de la taille (4000 ports en 0,1 s). Suffisant au lot L1 ; à remesurer avec une console de 48 voies.                                                                                                                                                                                                                                                                                                                                                                                                                                                     | L3, L4               |
| O-15 | Conséquences des valeurs validées, à montrer à Hervé : (1) le dynamique chant (300 Ω) ou le ruban sur le splitter passif vers deux entrées de 2 kΩ lève le défaut d'impédance (charge de 1000 Ω pour 1500 Ω exigés, perte de 2,3 dB) ; (2) le smartphone est « trop faible » aux trois volumes, le lecteur au volume faible, le clavier joué doucement ; (3) un micro statique ou une boîte de direct active posés sans câble portent déjà « alimentation fantôme manquante ». **Clos : voir D-041.**                                                                                                                                              | L1 (questions), L2   |
| O-16 | Chemins internes et ports sans niveau audio (`network`, `clock`, `phantom`) : la règle des étages `adc` et `dac` (contrat du lot L1, point 35) ne juge pas un chemin entre un port audio et un tel port. À trancher avec le transport en réseau (boîtier de scène).                                                                                                                                                                                                                                                                                                                                                                                | L4                   |
| O-17 | Client du Worker (`packages/app/src/engine/client.ts`), code qui survit au banc d'essai : aucun test unitaire ; une réponse vide lève une exception dans l'écouteur ; une réponse d'identifiant inconnu laisse la requête en attente sans fin ; une exception non rattrapée dans le Worker rompt toutes les requêtes sans prévenir la barre d'état. À durcir, avec un délai de garde. Aucune règle ESLint n'interdit encore à l'interface d'importer des fonctions du moteur hors du Worker. **Clos (D-047, D-048) : client testé (mutations tuées), délai de garde, panne signalée à la barre d'état, règle ESLint `labo-sono/engine-boundary`.** | L2                   |
| O-18 | Clos par D-043 : rattachement par grandeur (`quantity`, `fields`) et deux tests du moteur ajoutés. Reste hors règle : un gain fixe caché dans un paramètre aux bornes égales.                                                                                                                                                                                                                                                                                                                                                                                                                                                                      | L2                   |
| O-19 | Sonde : dans un même domaine, elle lit l'extrémité 0 du câble (côté sortie sur un XLR). Une entrée qui écrête à l'autre bout ne se lit donc pas sur la sonde, mais sur l'état du port. À revoir quand la console affichera ses propres niveaux.                                                                                                                                                                                                                                                                                                                                                                                                    | L3                   |
| O-20 | Contraste du bord des champs et des boutons : 1,4 à 1,6 pour 1 dans les deux thèmes, sous le seuil de 3 pour 1 des composants d'interface. La palette est celle du Labo Réseau Audio, validée par Hervé : tout changement passe par lui. À traiter avec la passe d'accessibilité.                                                                                                                                                                                                                                                                                                                                                                  | L8                   |
| O-21 | Base IndexedDB `labo-sono` : commune au site publié et aux aperçus `apercu/<branche>/` (même origine), et à deux onglets (le dernier qui écrit l'emporte) ; une sauvegarde illisible est recouverte à la première action ; ni `onblocked` ni délai de garde à l'ouverture de la base. À trancher avant le mode examen et au premier changement de version de la base.                                                                                                                                                                                                                                                                              | L6, L7               |
| O-22 | Les tracés « coupure » et « absent » d'un câble sont proches. À revoir quand l'état « coupure » devient atteignable.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               | L6                   |
