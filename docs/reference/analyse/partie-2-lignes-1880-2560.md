# Labo Réseau Audio : analyse des lignes 1880 à 2560

Fichier : `/home/user/Labo-Sono/docs/reference/labo-reseau-audio.html` (4054 lignes).
Plage lue intégralement : 1880 à 2564, sans saut. Quelques lignes hors plage ont été consultées ponctuellement pour répondre aux questions sur le chargement et les boutons (2686-2692, 3282-3302, 3468-3503, 3731, 3772-3786) ; elles sont signalées par « hors plage ».

## 1. Plan de la plage

| Lignes | Section | Rôle |
|---|---|---|
| 1882-1905 | VUE APPAREIL (fenêtre) | `openDev`, `renderModal` : fenêtre modale d'un appareil, sélecteur d'appareil, onglets calculés selon ses capacités. |
| 1906-2019 | INTERFACES MULTI-PROTOCOLES : patch, liaisons, flux AES67/Ravenna | `syncLine`, `ioStatusRows`, `mLinks` (onglet « Liaisons et horloge »), `mPatch` (onglet « Patch », 1933-1969), `mRav` (flux émis/reçus), `mCfg2` (configuration des appareils non Dante), `mAes67Tx`. |
| 2020-2056 | Sous-titre « Gestionnaire AES67 / Ravenna » | `ravVis`, `ravManager` : contrôleur à 4 onglets (Flux, Abonnements, Horloge PTPv2, Appareils). |
| 2057-2091 | AVB / MILAN : vue appareil | `avbFound`, `mAvb` : domaine AVB, flux émis (talker), connexions reçues (listener). |
| 2092-2110 | ST 2110 : vidéo (ST 2110-20) émise et reçue | `mVid` : flux vidéo émis et reçus. La section a bien un titre, contrairement à ce qui était attendu. |
| 2111-2143 | CONTRÔLEUR AVB / MILAN (AVDECC) | `avbManager` : onglets Entités, Flux et connexions, gPTP, Réservations SRP. Titrée aussi. |
| 2144-2173 | CONTRÔLEUR NMOS (ST 2110) : registre IS-04, connexions IS-05, PTP | `nmosManager` : onglets Registre, Émetteurs, Récepteurs, Horloge PTP. Titrée aussi. |
| 2175-2255 | Bloc sans titre | Onglets de la vue appareil Dante : `mRx` (Réception), `mTx` (Émission), `mStatus` (Statut), `mLat` (Latence), `mCfg` (Config. appareil), `mNet` (Config. réseau). Seul vrai bloc sans titre de la zone 2092-2256. |
| 2257-2372 | EXERCICES | Aides de construction, `buildConcert()`, tableau `EXS` des 10 exercices guidés. |
| 2373-2522 | CORRECTION AUTOMATIQUE : critères notés, messages calculés sur l'état réel | `crit`, `subsDiag`, table `GR` (barème par exercice), `inScope`, `gradeCurrent`, `gradeHTML`, `showCorrection`. |
| 2524-2564 | GÉNÉRATEUR D'EXERCICES (début) | `rngOf`, `Rg`, `hashStr`, `LEVELS`, `THEMES`, aides de texte, début de `genScene`. |

## 2. Exercices

### Les 10 exercices rédigés à la main (`EXS`, lignes 2286-2372)

| id | Niv. | Titre | Objectif (résumé) | Panne installée |
|---|---|---|---|---|
| `patch` | 1 | Premier patch | Câbler au switch puis router Mic 1 à 8 de STAGE-1 vers Ch 1 à 8 de FOH | Rien n'est câblé |
| `rename` | 1 | Plus de son après le renommage | Retrouver 16 voies sur FOH | Stage box renommée STAGE-JARDIN après routage |
| `fs` | 1 | L'enregistreur reste muet | Mic 1 à 16 sur Trk 1 à 16 de REC | REC à 96 kHz, le reste à 48 kHz |
| `ip` | 2 | Console au mauvais sous-réseau | Rétablir Ch 1 à 16 sans erreur d'adressage | FOH en IP statique 192.168.0.50/24 |
| `clock` | 2 | Horloge capricieuse | FOH leader, aucune instabilité | Switch non géré (EEE), aucun leader préféré |
| `mcast` | 2 | Les amplis décrochent | Supprimer la saturation, rétablir les deux amplis | Multicast sans IGMP snooping |
| `red` | 3 | Redondance mal câblée | Vraie redondance sur deux réseaux | Ports secondaires sur le switch primaire |
| `loop` | 3 | Le réseau s'effondre | Rétablir le réseau et 16 voies | Deux câbles entre deux switchs, RSTP coupé |
| `latency` | 3 | Clics dans les retours | Supprimer les paquets en retard sur MON | Câble défectueux à 100 Mbit/s, latence 0,25 ms |
| `video` | 3 | Audio et vidéo sur le même réseau | Supprimer gigue et retards sans couper la vidéo | Switchs sans QoS, deux caméras à 180 Mbit/s |

Soit 3, 3 et 4 exercices aux niveaux 1, 2 et 3. Les niveaux 4 et 5 n'existent que dans le générateur.

### Forme d'un objet exercice

Champs déclarés dans `EXS` :
- `id` : identifiant court (sert aussi de clé de chargement et de clé dans `GR`).
- `lvl` : 1 à 3.
- `title`, `ctx` (mise en situation, une à deux phrases), `goal` (objectif formulé à l'impératif, tutoiement).
- `hint` : un seul indice, qui oriente vers l'endroit où regarder sans donner la réponse.
- `fix` : la correction attendue, en clair.
- `build()` : construit l'installation dans `state` (appareils, câbles, routage, panne) et renvoie un dictionnaire de références `{s:id, f:id, ...}` vers les appareils utiles à la correction.
- `check()` : renvoie `{ok, msg}` (verdict binaire).

Champs ajoutés par fusion à la ligne 2497 (`EXS.forEach(e=>Object.assign(e,GR[e.id]))`) :
- `scope` : liste de préfixes de clés de problèmes qui font partie du sujet (voir section 3).
- `why` : paragraphe d'explication du principe.
- `grade()` : renvoie un tableau de critères notés.

Aides de construction : `add(type,x,y,nom,cfg)`, `link(a,portA,b,portB,défaut)`, `route(R,r0,T,t0,n)`, `audioProfile(sw)`, `mflow(T,canaux)`. `R_('f')` retrouve l'appareil référencé par `build()`.

### Chargement (hors plage, 3289-3302)

`loadEx(key)` appelle `freshEx(key)` : si la clé correspond à `KEYRE` c'est un exercice généré, sinon `state=newState()` puis `ex.build()`, et `state.ex={id,refs,res:null,hint:false}`. Ensuite la simulation tourne une fois (`run(true)`) et deux valeurs de référence sont figées :
- `state.ex.base` : les clés de tous les problèmes non informatifs présents au départ ;
- `state.ex.raw0` : la somme des points des critères dans l'état de départ.

La vue repasse ensuite sur l'installation, et la consigne s'affiche pour les exercices générés. Dans la liste, le bouton est « Charger (remplace le plan) ».

### Vérification

Le bandeau d'exercice (hors plage, 3475-3478) affiche le titre, le numéro pour les générés, l'objectif, le dernier résultat, puis les boutons « Consigne » (générés seulement), « Vérifier et corriger », « Indice », « Quitter ».

- **« Indice »** (`exhint`) : bascule `state.ex.hint` et redessine le bandeau. Le libellé devient « Masquer l'indice » et le texte apparaît dans le bandeau, précédé de « Indice : ». Aucune pénalité, aucun compteur, un seul indice par exercice guidé.
- **« Vérifier et corriger »** (`excheck`) : appelle `showCorrection(false)`. Le résultat est mémorisé dans `state.ex.res` (« Réussi : 5 / 5 » ou « Score : 2,5 / 5 ») et affiché dans le bandeau, puis la fenêtre de correction s'ouvre. Tant que l'exercice n'est pas réussi, l'explication et la correction attendue restent masquées derrière le bouton « Afficher l'explication et la correction » (`corr-full`). Le nombre de vérifications n'est pas limité.
- Les deux boutons sont bloqués en examen (« Indisponible pendant l'examen. »).

### Niveaux et intitulés exacts

Exercices guidés (hors plage, 3501) : « Niveau 1 · découverte », « Niveau 2 · intermédiaire », « Niveau 3 · avancé ».

Générateur (`LEVELS`, 2535-2540) :
1. « Routage et patch » : installation câblée et configurée, plan de routage à réaliser.
2. « Routage et réglages » : routage à compléter, une erreur de réglage à retrouver.
3. « Dépannage » : installation complète en panne, plusieurs défauts.
4. « Installation à terminer » : switchs sortis d'usine, câblage partiel.
5. « Conception complète » : plan vide et cahier des charges.

La part laissée à l'élève augmente donc à chaque niveau, de « il reste le routage » à « plan vide ».

## 3. Correction automatique

### Forme d'un critère (ligne 2376)

```js
const crit=(label,max,ratio,lines)=>({label,max,
  pts:Math.round(max*Math.max(0,Math.min(1,ratio))*4)/4,
  lines:(lines||[]).filter(Boolean)});
```

- `label` : phrase affirmative décrivant l'état attendu (« FOH est leader d'horloge », « Aucun lien saturé »).
- `max` : points du critère. Dans les 10 exercices guidés, chaque barème totalise exactement 5 points, répartis sur 2 ou 3 critères (2+3, 4+1, 3+1+1, 3+2, 2+2+1, 3+1+1...).
- `ratio` : degré d'atteinte, borné entre 0 et 1.
- `pts` : `max × ratio`, arrondi au quart de point le plus proche.
- `lines` : explications de ce qui reste faux, valeurs vides retirées.

Trois familles de ratio :
1. **Proportionnel** : nombre de canaux corrects sur le nombre attendu (`a.ok/16`, `(x.ok+y.ok)/8`, `(a.ok+b.ok)/64`), ou nombre d'appareils corrects (`per.filter(p=>p.ok).length/3`).
2. **Binaire** : 0 ou 1 selon la présence d'un problème dans la simulation (`ov.length?0:1`).
3. **Qualité de la solution**, avec crédit partiel quand le symptôme disparaît par un contournement :
   - `fs` : tout le système passé à 96 kHz au lieu de corriger REC : 0,5.
   - `ip` : adressage cohérent mais FOH encore en statique : 0,75.
   - `mcast` : flux multicast supprimés au lieu d'être filtrés : 0,5.
   - `loop` : câble retiré au lieu d'activer RSTP : 0,5 ; lien bloqué par RSTP : 1.
   - `latency` : latence supérieure à 1 ms : 0,25 ; 1 ms avec câble remplacé : 0,75 ; canaux pas tous corrects : 0.
   - `video` : la vidéo doit toujours arriver (au moins 340 Mbit/s sur 360 attendus), sinon 0.

Ce troisième type empêche d'obtenir la note maximale en supprimant la contrainte au lieu de résoudre le problème.

### Calcul de la note (`gradeCurrent`, 2499-2507)

```
raw  = somme des pts          max = somme des max
raw0 = min(state.ex.raw0 || 0, max − 0,25)
prog = max(0, raw − raw0) / (max − raw0)
pen  = min(1,5 ; 0,5 × nombre de nouveaux problèmes)
score = max(0, arrondi_au_quart(prog × max) − pen)
ok    = (raw === max) et aucun nouveau problème
```

- La note mesure la **progression entre l'état de départ et la solution**. Le commentaire du code le dit : « ne rien faire vaut 0 ». Un critère déjà satisfait au départ (par exemple « FOH reçoit toujours Mic 1 à 16 » dans `fs`) ne rapporte rien, mais le dégrader fait baisser `raw`, donc la note.
- `raw0` est plafonné à `max − 0,25` pour éviter une division par zéro.
- L'arrondi est au quart de point (`Math.round(x*4)/4`), appliqué deux fois : par critère, puis sur la note finale avant pénalité.
- La note ne descend jamais sous 0.
- La réussite (`ok`) exige le barème complet **et** zéro nouveau problème ; elle ne dépend pas de `score`.

Exemple pour `fs` : au départ `raw0 = 1` (FOH reçoit déjà). Avec `raw = 3`, `prog = (3−1)/(5−1) = 0,5`, note 2,5 / 5.

### Pénalités « nouveau problème créé » (2498 et 2502)

```js
coll = base && !ex.noColl
  ? sim.issues.filter(i => i.sev!=='info' && !base.has(i.key) && !inScope(i,ex))
  : [];
```

Un problème est un dégât collatéral s'il réunit trois conditions : gravité autre que `info`, clé absente de l'instantané de départ `state.ex.base`, hors du périmètre de l'exercice. Chacun coûte 0,5 point, plafond 1,5 point (trois problèmes).

`inScope` lit la liste `scope` de l'exercice. Une entrée simple comme `'clock'` couvre toute clé commençant par `clock:`. Une entrée terminée par `@` comme `'suberr@'` ne couvre les clés `suberr:` que si le problème porte sur un appareil référencé par l'exercice (`refs`). Les problèmes du périmètre ne sont pas pénalisés, car ils sont déjà sanctionnés par les critères ; un abonnement cassé sur un appareil étranger au sujet, lui, est pénalisé.

Le drapeau `noColl` désactive entièrement ce mécanisme. Il vaut `true` pour tous les exercices générés (hors plage, 2691) : les pénalités ne concernent donc que les 10 exercices guidés.

### Messages « ce qui reste faux et pourquoi »

Les messages sont recalculés à chaque vérification à partir de l'état réel, jamais écrits d'avance. Quatre sources :

1. **`subsDiag(R,r0,T,t0,n)`** (2378-2393) classe chaque canal attendu : non abonné, abonné à une mauvaise source, correct, ou correct mais en erreur côté simulation. Il produit :
   - « Non abonnés : Ch 1, Ch 2, Ch 3… (12 canaux). » (`listShort` abrège au-delà de 4 éléments) ;
   - « Mauvaise source : Ch 1 reçoit X@Y au lieu de Mic 1@STAGE-1 ; ... ; et N autre(s). » (2 exemples au-delà de 3) ;
   - une ligne par cause, les canaux étant regroupés par message d'erreur du simulateur (« Ch 1, Ch 2 : fréquences différentes. »).
   Si un appareil a disparu : « Un appareil de l'exercice a été supprimé du plan. »
2. **Les problèmes du simulateur** : `sim.issues` filtré par préfixe de clé, dont on reprend le champ `detail`.
3. **Des diagnostics ciblés** écrits dans chaque `grade()`, qui nomment l'appareil et la cause : « "Leader préféré" n'est pas coché sur FOH : l'élection retombe sur la plus petite adresse MAC. », « IGMP snooping désactivé sur SW-1. », « STAGE-1 : primaire et secondaire aboutissent toujours au même réseau. »
4. **Des remarques sur la méthode** quand le résultat est atteint par contournement : « cela fonctionne, mais tu as modifié tous les appareils au lieu de corriger celui qui était mal réglé (REC). », « Tu as réduit le débit des caméras : cela masque le problème au lieu de le traiter. »

Quand plusieurs appareils alimentent un même critère, les lignes sont préfixées par leur nom (« AMP-1 : ... », « FOH : ... »).

### Affichage du résultat (`gradeHTML` et `showCorrection`, 2508-2522)

Fenêtre modale « Correction : <titre> », avec dans l'en-tête le verdict (« Exercice réussi » ou « Pas encore tout à fait »), la note « 3,5 / 5 » et « Fermer ». Corps, dans l'ordre :
1. Une note d'explication : « Critères remplis : 3 / 5 (au départ, avec la panne : 1 / 5). La note mesure le chemin parcouru entre la panne et la solution, moins les pénalités. » (la fin n'apparaît que s'il y a une pénalité).
2. La liste des critères : icône d'état (vert si `pts >= max`, orange si `pts > 0`, rouge sinon), libellé en gras, « pts / max », puis une sous-liste des lignes d'explication.
3. Un encadré d'avertissement « Nouveaux problèmes créés ailleurs dans l'installation (-1 pt) » listant pour chaque problème son titre, l'appareil, le détail et la piste de correction.
4. Si réussi ou demandé : carte « Explication » (`why`) puis « Correction attendue » (`fix`).

Les nombres passent par `fr()` (`toLocaleString('fr-FR')`, 2 décimales au plus), donc avec une virgule. `gradeHTML` accepte aussi un objet sans `ex`, signe qu'il est réutilisé ailleurs (rapport d'examen, vraisemblablement).

## 4. Générateur (début, 2524-2564)

**Principe** annoncé en commentaire : « Un exercice est entièrement déterminé par son numéro : N<niveau>-<graine>. »

**Générateur pseudo-aléatoire** : `rngOf(seed)` est l'algorithme mulberry32 (constante `0x6D2B79F5`, décalages 15, 7, 14, division par 2^32). L'état initial est `(seed>>>0)||1`, donc une graine nulle devient 1. `Rg(seed)` l'enveloppe avec `f()` (réel dans [0,1[), `int(a,b)` (entier, bornes incluses), `pick(tableau)`, `chance(p)` et `shuffle(tableau)` (Fisher-Yates sur une copie).

**Graine effective** (hors plage, 2688) : `seed*31 + lvl*7 + (masque par défaut ? 0 : masque*1009)`. Le même nombre donne donc un exercice différent selon le niveau.

**Format du numéro** (hors plage, 2686) : `/^N([1-5])-(\d{1,7})(?:-L(\d{1,3}))?$/`, soit `N3-48213` ou `N3-48213-L21`, le suffixe `-L` étant un filtre de types de liaisons. Le bouton « Générer » tire `Math.floor(Math.random()*899999)+100000` (6 chiffres), avec jusqu'à 30 tentatives pour éviter de retomber sur le thème de l'exercice en cours. Un champ « Numéro d'exercice (pour en retrouver un) » recharge un exercice ; la saisie est mise en majuscules et validée.

**`hashStr`** : hachage FNV-1a 32 bits (base 2166136261, premier 16777619), utilisé ailleurs dans le fichier.

**Structure générale** : `THEMES` propose 5 contextes (Concert, Théâtre, Studio, Conférence, Festival), chacun avec une phrase de mise en situation et quatre listes de types d'appareils : `src` (sources), `mix` (consoles), `out` (diffusion), `rec` (enregistrement). `genScene(g,lvl)` tire le thème en premier, réduit les listes selon le niveau (niveau 1 : 1 à 2 sources, 1 console, 1 à 2 sorties, 0 à 1 enregistreur), puis place les appareils sur deux rangées (y=40 et y=660, pas de 236 px) avec des noms uniques. `SRCLABS` et `DRUMS` fournissent des étiquettes de canaux réalistes (« Voix Léa », « Kick », « Bass DI »). Les aides `routeTxt`, `rangeTxt` et `missTxt` rédigent les consignes et les messages. Un exercice généré est un objet `spec` avec `key`, `lvl`, `title` (« <niveau> · <thème> »), `ctx`, `tasks`, `reqs`, `hints`, `fixes`, `whys`, `faults`, `tasksS`, `goal`, `goalS` ; sa correction est `sp.reqs.map(evalReq)`, chaque exigence produisant un critère de même forme que ceux des exercices guidés.

## 5. Vue appareil et patch : motifs d'interface réutilisables

**Fenêtre d'appareil.** Une seule fenêtre modale pour tous les types d'appareils ; les onglets sont calculés selon les capacités (`if(d.patch)tabs.push(['patch','Patch'])`). L'en-tête contient un sélecteur d'appareil encadré de flèches, pour passer au suivant sans fermer. L'onglet actif et la position de défilement sont conservés entre deux rendus.

**Patch par blocs** (`mPatch`), directement transposable à une console numérique :
- Le patch est une liste de blocs `{s, s0, d, d0, n}` : groupe source, premier canal source, groupe destination, premier canal destination, nombre de canaux consécutifs. Ce n'est pas une grille.
- Règle affichée : « Une source peut alimenter plusieurs destinations ; une destination ne reçoit qu'une seule source. »
- Carte d'aide « Comment router dans <appareil> » : explication, listes des sources et destinations réelles avec leur taille, et un exemple concret calculé à partir de l'appareil.
- Formulaire « Ajouter un bloc » en trois étapes numérotées : « 1. D'où vient le signal ? (source) », « 2. Où doit-il aller ? (destination) », « 3. Combien de canaux ? ». Les groupes sont rangés par familles (`optgroup`) : « Dans l'appareil », « Liaisons point à point », « Réseau ». Le nombre maximal est recalculé selon la place restante.
- Ligne « Résultat : » qui décrit en clair le bloc avant validation, signale l'appareil d'arrivée et avertit par « destination déjà patchée ».
- Tableau « Patch actuel » (Source, Destination, Canaux, Supprimer), avec l'état vide « Aucun bloc : rien ne circule dans l'appareil. »
- « Signaux présents sur chaque destination » : un bloc repliable par groupe, avec le compteur « 12 / 16 canaux avec un signal » et, par canal, l'origine réelle du signal ou la raison de son absence.

Ce dernier tableau est le plus utile pour Labo Sono : l'élève y voit le résultat du routage de bout en bout avant de demander la correction.

**Autres motifs.** Pastilles d'état (`st ok`, `warn`, `err`, `off`, `lead`). Tableaux « Port / Connecteur / Relié à / État / Capacité ». Formulaires de création en ligne suivis d'une note pédagogique. États vides qui disent quoi faire. Grille de cases à cocher (`chgrid`) pour choisir des canaux. Jauges « utilisé / maximum ». Histogramme SVG de latence. Diagnostic réservé au « mode formateur » (`ui.hints`).

## 6. Libellés français notables

- Onglets : « Réception », « Émission », « Statut », « Latence », « Config. appareil », « Config. réseau », « Patch », « Liaisons et horloge », « Configuration ».
- États : « Maître d'horloge », « Roue libre », « Boucle de synchronisation », « non câblé », « liaison active », « fréquences différentes ».
- Patch : « Ajouter ce bloc », « Patch actuel », « Résultat : », « destination déjà patchée ».
- Exercice : « Vérifier et corriger », « Indice », « Masquer l'indice », « Consigne », « Quitter », « Charger (remplace le plan) », « Générer ».
- Correction : « Exercice réussi », « Pas encore tout à fait », « Critères remplis : », « Nouveaux problèmes créés ailleurs dans l'installation », « Explication », « Correction attendue », « Afficher l'explication et la correction ».
- Ton : tutoiement partout, phrases courtes, explication de la cause plutôt que simple constat (« cela fonctionne, mais... »).

## 7. Points d'attention et bizarreries

1. **`check()` est du code mort.** Les 10 exercices définissent `check()`, mais aucune ligne du fichier ne l'appelle : toute la correction passe par `grade()`. C'est un reste d'une version antérieure à verdict binaire. Labo Sono ne doit prévoir qu'un seul mécanisme.
2. **Exercice et barème sont séparés** (`EXS` puis `GR`, fusionnés par `id`). Un `id` mal orthographié donnerait un exercice sans `grade()` et une erreur à la vérification.
3. **Pas de pénalité collatérale pour les exercices générés** (`noColl:true`), alors que le mécanisme est le plus soigné du barème guidé.
4. **Dépendance à l'instantané de départ** : `base` et `raw0` sont stockés dans l'état sauvegardé. S'ils manquent, `raw0` vaut 0 et les pénalités sont désactivées, sans avertissement.
5. **Seuil codé en dur** dans `video` : 340 Mbit/s sur 360 attendus, lié au débit de 180 par caméra fixé dans `build()`.
6. **Noms d'appareils en dur dans les libellés** (« STAGE-1 », « FOH », « REC ») alors que l'élève peut renommer : l'intitulé du critère deviendrait trompeur.
7. **`buildConcert()`** construit une installation complète mais renvoie `{}` : ce n'est pas un exercice, sans doute une démonstration.
8. **Numéro d'exemple à 5 chiffres** (`N3-48213`) alors que « Générer » produit toujours 6 chiffres ; les deux sont acceptés (1 à 7 chiffres).
9. **Prédiction du thème** : « Générer » rejoue `Rg(seed*31+l*7).pick(THEMES)` sans le terme de masque, donc l'évitement du thème en cours n'est exact qu'avec le filtre par défaut.
10. **Couleur des niveaux** : 5 niveaux ramenés sur 3 classes de couleur (1 ; 2 et 3 ; 4 et 5).
11. **Lignes très longues et HTML par concaténation** : difficile à maintenir et à tester, à ne pas reprendre. En revanche tout nom saisi passe par `esc()`, à conserver.
