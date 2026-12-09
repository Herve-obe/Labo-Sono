# Partie 3 : lignes 2524 à 3280 de `labo-reseau-audio.html`

Plage lue intégralement (2524 à 3280, quatre tranches contiguës, aucune ligne sautée). Les fonctions appelées mais définies ailleurs (`crit`, `subsDiag`, `sim.*`, `run`, `add`, `link`, `route`, `mflow`, `audioProfile`, `uniqueName`, `famSegs`, `usedDev`, `blkDesc`, `CATI`, `IOT`…) ne sont connues ici que par leur usage : ce que j'en dis est une déduction, signalée comme telle.

## 1. Plan de la plage

| Lignes | Section | Rôle |
|---|---|---|
| 2524-2530 | En-tête « GÉNÉRATEUR D'EXERCICES » | Principe : « Un exercice est entièrement déterminé par son numéro : N<niveau>-<graine> ». |
| 2531-2534 | `rngOf`, `Rg`, `hashStr` | PRNG à graine, utilitaires de tirage, hachage FNV-1a (non utilisé dans la plage). |
| 2535-2540 | `LEVELS` | Titre et description des 5 niveaux. |
| 2541-2549 | `THEMES`, `SRCLABS`, `DRUMS` | 5 thèmes (Concert, Théâtre, Studio, Conférence, Festival) : listes d'appareils par rôle `src/mix/out/rec` ; étiquettes de voies réalistes. |
| 2550-2554 | `refOf`, `rref`, `rangeTxt`, `routeTxt`, `missTxt` | Références d'appareils (id + nom + type) et textes de liaison. |
| 2556-2567 | `genScene` | Choix et placement des appareils selon thème et niveau. |
| 2568-2586 | `genNet` | Switchs, liaison inter-switchs, câblage primaire et secondaire. |
| 2587-2603 | `genPlan` | Plan de routage « cohérent avec le thème ». |
| 2604-2614 | `applyPlan`, `mcFromPlan`, `createMc`, `planReq`, `patchT`, `routeReq`, `freeX` | Application du plan, multicast déduit, fabriques d'exigences et de tableaux. |
| 2616-2634 | `DEV_FAULTS` | 8 pannes de réglage d'appareil (niveau 2, parfois 3). |
| 2635-2671 | `NET_FAULTS` | 10 pannes réseau (niveau 3). |
| 2673-2686 | Filtre des liaisons | `LNK`, masque binaire, `lmPool`, `lmValid`, `lmKey`, `KEYRE`. |
| 2687-2762 | `genEx(lvl, seed, mask)` | Construction d'un exercice « Dante seul », ou délégation à `genHybrid`. |
| 2764-2896 | « EXERCICES HYBRIDES » | `sigTxt`, `linkTxt`, table `HYB` de 13 modèles d'installation. |
| 2897-2929 | `ravBuild` | Modèle AES67/Ravenna, avec ou sans console Dante. |
| 2930-2997 | « COMPOSITEUR » (début) | `wcOn`, `onNet`, `autoClock` (horloges déduites), `clkStep` et `netSteps` (« Consignes déduites de l'installation construite »). |
| 2998-3116 | `composeBuild(g, mask)` | Installation contenant chaque type de liaison coché, et aucun autre. |
| 3117-3179 | `cabBetween`, `HYB_FAULTS`, `swapCands` | 21 pannes pour les installations hybrides. |
| 3180-3237 | `genHybrid` | Application du niveau à une installation hybride. |
| 3238 | `loadHybSandbox` | Charge un modèle comme installation exemple (graine fixe 7). |
| 3240-3277 | « Évaluation des exigences » : `evalReq(q)` | Un `switch` sur 16 types d'exigence. |
| 3279-3280 | Début de la section suivante | « EXERCICE COURANT, CONSIGNE » (hors plage). |

## 2. Générateur

### PRNG
`rngOf(seed)` est **mulberry32** : état `a=(seed>>>0)||1` (une graine nulle devient 1) ; à chaque appel `a=a+0x6D2B79F5|0 ; t=Math.imul(a^a>>>15,1|a) ; t=t+Math.imul(t^t>>>7,61|t)^t ; retour ((t^t>>>14)>>>0)/4294967296`. `Rg(seed)` l'enveloppe : `f()`, `int(a,b)` bornes incluses, `pick(tableau)`, `chance(p)`, `shuffle` (Fisher-Yates sur une copie).

**Dérivation de la graine** (ligne 2688) : `Rg(seed*31 + lvl*7 + (mask===16 ? 0 : mask*1009))`. Le niveau et le masque entrent donc dans la graine : le même numéro à deux niveaux donne deux installations différentes. Tout l'exercice sort de ce flux unique, dans un ordre de tirages fixe.

### Numéro d'exercice
`KEYRE=/^N([1-5])-(\d{1,7})(?:-L(\d{1,3}))?$/`. Forme : `N<niveau 1 à 5>-<graine, 1 à 7 chiffres>[-L<masque décimal>]`. Le suffixe est produit par `lmKey` : vide si le masque vaut 16 (Dante seul, valeur par défaut `LDEF`), sinon `-L<masque>`. Exemple du commentaire : `N3-48213-L21`, 21 = 16+4+1 = Dante + AES50 + AES3. Il n'y a pas d'autre suffixe dans cette plage (pas de version de générateur, pas de marque du format de consigne).

### Étapes de `genEx` (cas Dante seul)
1. `state=newState()`, `IDX={}`. Si le masque n'est pas « Dante seul », délégation immédiate à `genHybrid`.
2. `genScene` : thème tiré au sort, appareils posés sur deux rangées (haut : sources et diffusion ; bas : consoles, enregistreurs, puis un PC de contrôle). Niveau 1 : 1 à 2 sources, 1 console, 1 à 2 sorties, 0 à 1 enregistreur. Niveau 2 : 2 sources, 1 à toutes les consoles, 2 sorties, 1 enregistreur. Niveaux 3 à 5 : thème complet.
3. Squelette `sp` : `key, lvl, title (titre du niveau · thème), ctx, tasks, tasksS, reqs, hints, fixes, whys, faults, goal, goalS, noColl`.
4. Tirages structurels : `two` (deux switchs SW-SCENE / SW-REGIE, 65 %) et `red` (réseau secondaire SW-SECOURS, 50 %), seulement si niveau ≥ 3.
5. `genNet` : niveaux 1 à 3 avec `{config:true, cable:1, cableSec:true}` (switchs au profil audio, tout câblé) et console principale mise « leader préféré » ; niveau 4 avec `{config:false, cable:0.4, cableSec:false}` ; niveau 5 : aucun réseau construit.
6. `genPlan` : chaque source vers la console principale (4, 8, 16 ou 32 voies, décalages possibles aux niveaux 1 et 2 : départ en voie 5 ou 9, arrivée en 9 ou 17), recopie vers la console retours, sorties de mixage vers amplis et enceintes, retours, enregistreurs. Chaque entrée : `{R, T, t0, r0, n}`. `mcFromPlan` en déduit les voies envoyées à 3 récepteurs ou plus (multicast attendu).
7. Application du niveau (ci-dessous), puis `sp.hint/fix/why` = concaténation des fragments, `sp.plan` = nombre de lignes du plan, hôte du contrôleur.

### Définition des cinq niveaux (Dante seul)
- **Niveau 1 « Routage et patch »** : installation câblée, configurée, horloge prête, **aucun abonnement**. Travail : 3 à 5 lignes du plan tirées au hasard ; 40 % de chances d'un renommage d'appareil préalable ; 50 % de chances d'un nommage de 4 canaux. Aucune panne.
- **Niveau 2 « Routage et réglages »** : le plan est appliqué **sauf 1 ou 2 lignes** laissées à faire ; les flux multicast sont créés ; **1 panne d'appareil (2 dans 30 % des cas)** tirée dans `DEV_FAULTS`.
- **Niveau 3 « Dépannage »** : plan complet appliqué, multicast créé, **2 pannes réseau** (`NET_FAULTS`) et, dans 30 % des cas, **1 panne d'appareil** en plus.
- **Niveau 4 « Installation à terminer »** : appareils et switchs présents, liaison inter-switchs posée, mais switchs « sortis d'usine », **chaque câble primaire présent avec une probabilité de 0,4** (environ 60 % manquent), aucun câble secondaire, pas de leader préféré, **aucun abonnement**, aucun multicast.
- **Niveau 5 « Conception complète »** : la scène est générée (appareils et plan) uniquement pour en tirer la liste d'équipements `sp.equip` et les exigences, puis `state.devs=[]; state.cables=[]` : **plateau vide**, hôte du contrôleur à `null`. La redondance est demandée dans 60 % des cas.

### Pannes : choix et injection
`runFaults(pool, n)` mélange le réservoir, puis pour chaque panne : arrêt si `n` atteint ; saut si la précondition `ok(c)` échoue ; `r=f.run(c)` **modifie directement l'état** et renvoie `{sym, hint, fix, why, reqs}` ou `null` (non applicable, on passe à la suivante). Chaque panne apporte donc son symptôme (texte montré à l'élève), son indice, sa correction, son explication et **ses propres exigences**.

- `DEV_FAULTS` : `fs` (récepteur à 96/44,1/88,2 kHz), `enc` (16 ou 32 bits), `pull` (pull-up), `rename` (émetteur renommé, abonnements orphelins), `relabel` (étiquette de canal changée), `ip` (IP statique hors sous-réseau), `dvslead` (aucun leader préféré, un ordinateur gagne l'élection par adresse MAC), `multipref` (deux leaders préférés).
- `NET_FAULTS` : `unmanaged` (switch non géré SW-RALLONGE intercalé), `eee`, `igmp` (snooping coupé et flux multicast ajoutés jusqu'à saturer les liens 100 Mbit/s), `loop` (second câble entre switchs, RSTP coupé), `slow` (câble de liaison dégradé à 100 Mbit/s et latence 0,25 ms), `portoff`, `vlan`, `redmix` (ports secondaires rebranchés sur le primaire), `switched` (appareil repassé en mode commuté), `video` (PC-VIDEO et deux caméras ajoutés, QoS coupée).

### Hybrides (`genHybrid`)
Un modèle `T` est tiré dans le réservoir filtré, `T.build(g, mask)` construit une **installation de référence qui fonctionne** et renvoie `{master, sw, patchDevs, slaves, links, sigs, steps, wc, rav, st, avbsw}`. Puis le niveau « retire, dérègle ou supprime » :
- N1 : patch interne des `patchDevs` vidé (câblage et horloges prêts).
- N2 : 1 panne parmi celles marquées `dev:true` (13 sur 21) ; N3 : 2 pannes parmi les 21.
- N4 : **60 % des liaisons point à point retirées** (`Math.max(1, Math.ceil(links.length*0.6))`), patchs vidés, horloges remises sur « interne », abonnements Dante, flux AES67/Ravenna et connexions AVB effacés, mode AES67 et leader décochés, switch IP déréglé (EEE actif, QoS, IGMP et querier coupés).
- N5 : même consigne, plus liste d'équipements, puis `state.devs=[]; state.cables=[]; IDX={}`.

### Garantie de résolubilité
Il n'y a **ni solveur, ni recherche de solution**. La garantie est **constructive** : on part d'une installation correcte et chaque altération est réversible, sa correction étant écrite dans `fix`.
- Côté Dante seul : **aucune vérification automatique** que la référence obtient tous les points, ni que la panne dégrade la note. Seuls garde-fous : préconditions `ok`, retours `null`, choix d'appareils réellement présents dans le plan.
- Côté hybride, la simulation est appelée pendant la génération : `t.sigOk()` lance `run(true)` et compte les canaux dont l'origine simulée est la bonne. Les pannes `patchoff`, `patchdel` et `portswap` **essaient un candidat, le gardent seulement si `sigOk()` baisse, sinon l'annulent**. La boucle de pannes contient `if(done.length>=nf && !full()) break` : tant que les exigences donnent encore la note maximale, on **continue d'ajouter des pannes** (réessai au-delà de `nf`). `full()` évalue les exigences avec `evalReq`. C'est une garantie « l'exercice n'est pas déjà réussi », pas une preuve de résolubilité. Une seule panne d'horloge (`clkint`, `clkloop`, `fs`) par exercice, jamais deux fois la même.
- `genHybrid(..., refOnly=true)` renvoie la référence intacte avec la seule exigence `sig` : point d'entrée évident pour tester que la référence est juste (usage hors de ma plage).

## 3. Les deux formats de consigne

Les deux sont remplis **dans la même passe**, à partir des mêmes objets (plan, pannes, liste d'équipements) : `sp.tasks` + `sp.goal` (consigne détaillée) et `sp.tasksS` + `sp.goalS` (cahier des charges). Les **exigences sont communes** : le format ne change pas la notation. Le choix d'affichage est fait hors de ma plage. Trois formes d'élément : une chaîne, `{txt, items:[…]}` (liste), `{txt, head:[…], rows:[[…]]}` (tableau, produit par `patchT` ou `sigTable`).

| Niveau | Détaillée (`tasks`) | Cahier des charges (`tasksS`) |
|---|---|---|
| 1 | Ordres pas à pas : « Renomme… », « Nomme les canaux… », liste « Réalise les abonnements suivants : ». | État attendu : « Nom attendu… », « Étiquettes attendues… », tableau Source / Destination « Plan de patch attendu : ». |
| 2 | Liste des symptômes, « Trouve et corrige la cause, sans modifier ce qui fonctionne déjà. », abonnements à ajouter. | « Le client signale que l'installation ne fonctionne pas comme prévu. » et le plan complet à obtenir « sans aucune alerte ». **Les symptômes ne sont pas donnés.** |
| 3 | Symptômes, « sans rien supprimer d'utile ». | « Plusieurs dysfonctionnements sont signalés », liste « Résultat attendu : », tableau du plan. |
| 4-5 | Une tâche par étape : câblage, redondance, switchs (EEE, QoS, IGMP, querier), leader, plan, multicast. | Une phrase d'objectif, tableau des équipements (N5), liste « Cahier des charges : » en termes de résultat (« Horloge fournie par… », « Bande passante optimisée pour les sources partagées… »), tableau du plan. |

Le cahier des charges ne nomme ni les réglages ni la méthode : le multicast devient une exigence de bande passante, la configuration des switchs devient « bonnes pratiques ». En hybride, la version détaillée des niveaux 4 et 5 contient pratiquement la solution (`t.steps` : horloge, patchs, flux), la version sobre seulement maître d'horloge, standard « 48 kHz, PCM 24 bits » et signaux attendus.

Côté Compositeur, les consignes ne sont pas écrites à la main : `clkStep` et `netSteps` **relisent l'installation construite** et en tirent les phrases. Idée à reprendre telle quelle pour Labo Sono.

## 4. Exigences

Une exigence est un objet `{t, pts, label, …}`. `evalReq(q)` renvoie `crit(libellé, pts, ratio 0 à 1, lignes d'explication)` : la note est donc **proportionnelle** pour la plupart des types. Les appareils sont désignés par `refOf` (`{id, name, k}`) et retrouvés par `rref` : **par id s'il existe encore, sinon par nom** (insensible à la casse). Un appareil supprimé puis recréé avec le bon nom compte, et c'est ce qui rend le niveau 5 notable.

| Type | Champs | Évaluation sur l'état simulé |
|---|---|---|
| `sig` | `items:[{src, k0, dst, g, c0, n, label}]` | Pour chaque canal, `sim.dstSig(dst, groupe, canal)` donne l'**origine réelle du signal** : correct si elle vaut `src.id:canal` sans avertissement. Ratio canaux bons / total. Peu importe le chemin. |
| `route` | `R, T, r0, t0, n` | `subsDiag` : abonnements fonctionnels sur `n` voies. Ratio. |
| `plan` | `items:[{R, T, r0, t0, n, label}]` | Somme des `subsDiag` ; libellé complété par « (ok/tot voies) ». |
| `name` | `D, to` | Nom actuel égal à `to` (sans casse). Binaire. |
| `labels` | `D, from, labels[]` | Étiquettes d'émission exactes. Ratio. |
| `uniform` | `key (fs, enc, pull), val` | Tous les appareils Dante ont `cfg[key]===val`. Binaire. |
| `clean` | `pfx[]` | Aucune alerte de `sim.issues` (hors gravité `info`) dont la clé commence par un des préfixes ; `pfx` vide = aucune alerte du tout. Binaire. |
| `leader` | `D` | `sim.dev[D.id].clock.role==='leader'` (résultat de l'élection simulée). Binaire. |
| `sees` | (aucun) | PC de contrôle présent et relié ; chaque appareil Dante dans `sim.visible` et dans le même sous-réseau. Ratio. |
| `red` | `devs[]` | Par appareil : mode redondant, port S câblé, lien actif, réseau secondaire distinct du primaire ; moins 0,5 si un pont relie les deux réseaux. |
| `switch` | (aucun) | Chaque switch utilisé : administrable, pas d'EEE sur port câblé, QoS, IGMP ; ratio × 0,75 si aucun querier. |
| `mcast` | `items:[{T, ch[], label}]` | Chaque voie listée appartient à un flux multicast. Ratio. |
| `keepmc` | `n` | Il reste au moins `n` flux multicast. |
| `lat` | `D, max` | Aucun canal en retard et latence ≤ `max`. Binaire. |
| `video` | `cams, pv, rate` | Débit vidéo reçu par PC-VIDEO ≥ 94 % de l'attendu. Binaire. |
| `exists` | `items:[{name, k}]` | Un appareil de ce nom, du bon type, relié à quelque chose. Ratio. |

Type inconnu : « Exigence inconnue. », 0 point.

**Pondération** (champ `pts`, pas de normalisation dans la plage) :
- Dante N1 : 1 point par abonnement, 1 pour le nom, 1 pour les étiquettes (3 à 7 points, **pas d'exigence « propre »**).
- N2 : routage existant 2, exigences de la panne 2 (ou 1+1), 1 par abonnement ajouté, propre 1.
- N3 : plan 2, 2 à 3 par panne, propre 1.
- N4 : visibilité 2, redondance 2, switchs 2, leader 1, plan 3, multicast 1, propre 1.
- N5 : idem plus `exists` 2.
- Hybride : `sig` 3, horloges 1, propre 1, switch 1, `exists` 2 selon le niveau. Les pannes hybrides n'apportent **aucune exigence propre** : tout repose sur `sig`, horloges et propre.

**Pas de comparaison avec une solution type.** Les exigences décrivent un résultat observable. Conséquence visible : pour `rename` et `relabel`, la correction propose deux voies (« Redonner son nom d'origine… ou refaire les abonnements vers… ») et les deux sont acceptées, l'exigence étant « Aucun abonnement non résolu ». Seuls `name`, `labels`, `uniform`, `exists` et `mcast` lisent une configuration plutôt qu'un résultat de simulation.

**Exigences anti-contournement** : `keepmc` (« la bonne correction est de filtrer le multicast, pas de s'en passer »), `video` (« Le débit des caméras a été réduit : cela masque le problème au lieu de le traiter. »), `lat` (latence maximale), exigence `plan` remise en tête aux niveaux 2 et 3 pour empêcher de « réparer » en supprimant.

**Libellés et explications** : le libellé est figé à la génération, à partir des noms et étiquettes de l'installation (`routeTxt`, `sigTxt`). Les explications sont calculées à l'évaluation, regroupées par cause et tronquées (2 causes par ligne de signal, 8 lignes pour `sig`, 5 pour `plan` et `clean`, puis « et N autre(s)… »). Pour `clean`, elles **réutilisent les textes des alertes du simulateur** (`titre (appareil) : fix || detail`). Pour `leader`, `red`, `switch`, elles nomment la cause précise (« « Leader préféré » n'est pas coché sur… », « primaire et secondaire aboutissent au même réseau »).

**`exists` au niveau 5** : la liste `{name, k}` est photographiée avant de vider le plateau ; la consigne dit « garde les noms indiqués ». Trois échecs distingués : nom absent (« Ajoute un « type » et vérifie son nom »), mauvais type, appareil « relié à rien ». Toutes les autres exigences retombent sur ces noms via `rref`.

**Exigence « propre »** : `{t:'clean', pfx:[], pts:1}`, « Aucune alerte restante sur le réseau », ajoutée en dernier aux niveaux 2 à 5. Les `clean` à préfixes servent d'exigences ciblées par panne (`['clock','eee']`, `['loop','stormdev']`, `['unres']`…), et de `clkReq` en hybride (« Horloges et fréquences cohérentes (un seul maître) »).

## 5. Filtre des liaisons travaillées

**Encodage** : `LNK` attribue un bit par type : AES3 = 1, MADI = 2, AES50 = 4, word clock = 8 (`opt:true`), Dante = 16, AES67/Ravenna = 32, AVB/Milan = 64, ST 2110 = 128. Deux familles d'affichage (`p2p` « Point à point », `net` « Réseau »). `LALL=255`, `LDEF=16`. Le masque est écrit en décimal dans le numéro (`-L21`), omis s'il vaut 16.

**Effet sur la génération** :
- masque 16 : générateur Dante classique à thèmes ;
- sinon `lmPool(m)` filtre `HYB` : un modèle est retenu si son ensemble `fam` est **exactement** l'ensemble coché (hors word clock), et s'il sait faire le word clock quand ce bit est coché ; ou si son prédicat `any(S, W)` accepte la combinaison (modèle `mix`, donc `composeBuild`, dès qu'une de AES50, MADI, Ravenna, AVB, ST 2110 est cochée). Règle affichée : « il contient au moins une liaison de CHAQUE type coché, et aucune autre » ;
- `lmValid(m)` : combinaison acceptable si Dante seul ou réservoir non vide (exemples invalides : word clock seul, Dante + word clock) ;
- le masque entre dans la graine (`mask*1009`) et est passé au constructeur (`wcOn(g, mask)` : le bit décide, sinon tirage à 50 %) ;
- `composeBuild` choisit la console principale par priorité AES50 > MADI > Ravenna > AVB > ST 2110, et raccorde les autres types par passerelles ; les horloges sont déduites par `autoClock`.

**Transposition** (modules autorisés, gammes de console autorisées) : un bit par module, valeur par défaut absente du numéro, bit « optionnel » qui ajoute sans définir, fonction de validité utilisable par l'interface, réservoir de modèles filtré par ensemble exact ou par prédicat, masque injecté dans la graine pour que deux masques ne produisent jamais la même installation.

## 6. Libellés français notables

- Niveaux : « Routage et patch », « Routage et réglages », « Dépannage », « Installation à terminer », « Conception complète ».
- « Symptômes signalés par l'équipe : » ; « Trouve et corrige la cause, sans modifier ce qui fonctionne déjà. »
- « Remets l'installation en service sans rien supprimer d'utile ».
- « Le client signale que l'installation ne fonctionne pas comme prévu. »
- « Termine l'installation pour qu'elle réponde au cahier des charges. » / « Conçois l'installation complète qui répond au cahier des charges. »
- « Ajoute les équipements suivants au plan (garde les noms indiqués) : »
- « Équipements présents, bien nommés et reliés » ; « Aucune alerte restante sur le réseau » ; « Routage existant de nouveau fonctionnel ».
- « Aucun appareil nommé X (type) dans l'installation. »
- Symptômes : « Clics et coupures sur les voies de… », « Plus rien ne fonctionne depuis qu'un second câble de liaison a été tiré entre la scène et la régie. », « Toute la chaîne crépite depuis une modification des réglages d'horloge. »
- Indice de méthode : « Avance dans l'ordre : câblage, switchs…, horloge, puis routage ». Pourquoi : « Une installation saine suit toujours le même ordre : couche physique, configuration réseau, horloge, puis routage audio. »
- Tutoiement dans les consignes, infinitif dans les corrections (« Remettre X à 48 kHz »).

## 7. Points d'attention et bizarreries

1. **Aucune version dans le numéro** : un tirage ajouté ou déplacé dans le code change tous les exercices existants. Plusieurs tirages sont court-circuités (`o.cable>=1 || g.chance(...)`) : la séquence consommée dépend du niveau.
2. **Référence non vérifiée côté Dante**, et au niveau 5 Dante la référence complète n'existe jamais (pas de réseau construit) : la faisabilité repose sur la seule cohérence du plan.
3. **Exigences en double** : `rename` + `relabel` ajoutent deux fois « Aucun abonnement non résolu » (2+2 points), `dvslead` + `multipref` deux fois le leader ; aucune déduplication. Une alerte coûte aussi deux fois (exigence ciblée et « propre »).
4. **Bug probable** dans `switch` (ligne 3265) : `crit(L, q.pts, q.pts, …)` passe les points à la place du ratio quand il n'y a que des switchs AVB.
5. **Mutation avant `null`** : `unmanaged` ajoute SW-RALLONGE et recâble avant un `return null` théorique ; `redmix` liste dans l'exigence des appareils qu'il n'a pas forcément recâblés.
6. Au niveau 2, tableaux et libellés sont calculés **après** la panne : le plan affiché porte le nom ou l'étiquette modifiés.
7. `genNet` : `if(!o.red) d.cfg.red=true` (mode redondant forcé quand il n'y a pas de réseau secondaire) ; la valeur par défaut est hors plage, à vérifier.
8. Hybride niveau 5 : `state.ctrl.host` n'est pas remis à `null` (identifiant orphelin), alors que le cas Dante le fait ; inversement le cas Dante ne remet pas `IDX` à zéro.
9. Hybride niveau 4 : pour les modèles sans liaison point à point (`ravp`, `ravd`), rien n'est décâblé ; le switch AVB, les priorités PTP et les domaines ne sont jamais déréglés.
10. Le nombre de pannes hybrides peut dépasser 1 ou 2 (boucle `full()`), et être inférieur à 2 au niveau 3 Dante si peu de pannes sont éligibles ; le but affiche le nombre réel.
11. `sees` et `uniform` ne regardent que les appareils Dante ; `sees` vaut 0 s'il n'y en a aucun.
12. Fragilités de texte : `sigTable` découpe sur « vers » ; `netSteps` corrige « abonnées à au flux » par un `replace`.
13. `loadHybSandbox` construit sans masque : `mix` prend alors toutes les liaisons, le word clock est tiré à 50 % avec la graine 7.
14. `hashStr` et `cabBetween` sont définis sans être utilisés dans la plage ; deux commentaires de section se suivent sans code (2673-2674).
15. Collisions de graine entre masques possibles en théorie (31 × Δgraine = 1009 × Δmasque), sans conséquence pratique puisque le réservoir diffère.
