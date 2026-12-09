# Labo Réseau Audio — analyse des lignes 1000 à 1900

Fichier : `/home/user/Labo-Sono/docs/reference/labo-reseau-audio.html`. Plage lue intégralement (1000 à 1900, quatre tranches consécutives, aucune ligne sautée). Ce qui est défini hors plage (avant 1000 ou après 1900) est signalé comme tel : je n'en connais que l'usage.

## 1. Plan de la plage

| Lignes | Section | Rôle |
|---|---|---|
| 1000-1020 | `simulate()` étape 6, « Flux et limites » | Regroupe les abonnements en flux (multicast existant ou unicast par paquets de 4 canaux), compte les flux émis/reçus par appareil, met en erreur ce qui dépasse la limite du module. |
| 1022-1057 | Étape 7, « Charge des liens » | Calcule le débit de chaque flux et l'ajoute à chaque tronçon du chemin (unicast : chemin point à point ; multicast : fonction `distribute` ; caméras vidéo). |
| 1059-1070 | Étape 7 bis, vidéo ST 2110-20 | Résolution des récepteurs vidéo par nom, registre NMOS, domaine PTP, débit. |
| 1072-1093 | Étape 8, « Saturation et congestion (QoS) » | Marque les liens saturés ou congestionnés ; `pathEval(p)` donne pour un chemin {cong, eee, over, latence requise, sauts, vitesse}. |
| 1095-1104 | Étape 9, « Latence et pertes par flux » | Compare la latence réglée du récepteur à la latence requise du meilleur chemin. |
| 1106-1131 | Étape 10, « Horloge PTP » | Élection du leader Dante par réseau et par réglage de pull-up, état de chaque suiveur, issues d'horloge. |
| 1133-1192 | Étape 10 bis | Grand maître PTPv2, **racines d'horloge** (`rootOf`, `leaderRoot`, `followIo`), contrôle des liaisons point à point (fréquence, horloge, capacité, coupure), alignement Dante/AES67. |
| 1193-1228 | Traçage des signaux | `srcSig`/`dstSig` : remonte récursivement de chaque destination à sa source d'origine à travers patchs, abonnements et liaisons. |
| 1230-1270 | Étape 11, « Contrôles de configuration » | Issues par appareil (redondance, latence, abonnements), par switch (EEE, IGMP, QoS), par lien (saturation, boucle, RSTP, câble défectueux). |
| 1271-1279 | Étape 12, ordinateur hôte | Détermine l'hôte du contrôleur et les appareils visibles ; distribue les issues dans `S.dev[id].issues` ; `return S`. |
| 1281-1298 | « ÉVÉNEMENTS, SAUVEGARDE » | `logEvent`, `run`, sauvegarde locale, `commit`, `toast`. |
| 1300-1308 | « GÉOMÉTRIE ET RENDU DU PLAN » | `geom(d)` (taille de la plaque), `portPos(d,p)`. |
| 1309-1391 | Routage des câbles | Grille de 12 px, A* avec pénalité de virage, cache, tracé arrondi, position de l'étiquette. |
| 1392-1479 | Rendu SVG | `ledCls`, `devSVG`, `cableCls`, `renderTopo`, `updateGeom` (mise à jour légère pendant un glisser). |
| 1481-1564 | « Interactions sur le plan » | Événements pointeur, zoom, cadrage, clic sur port, ajout et suppression d'appareils et de câbles. |
| 1566-1616 | « FORMULAIRES (liaison générique data-o / data-k) » | Générateurs de champs `F.sel/chk/txt`, `applyBind` (validation puis écriture), `applySubText`. |
| 1618-1748 | « INSPECTEUR » | `statusLine`, `diagList`, `renderInsp`, `inspHome`, `inspDevice`, `netForm`, `inspSwitch`, `inspCable`. |
| 1750-1880 | « CONTRÔLEUR » | Icônes d'état, barre du contrôleur, grille de routage, onglets Infos, Horloge, Réseau, Événements. |
| 1882-1900 | « VUE APPAREIL (fenêtre) » | Début de `openDev` et `renderModal` (la suite est hors plage). |

## 2. Structures de données

### `state` (document sauvegardé, sérialisé tel quel en JSON)

Forme déduite des accès dans la plage (la déclaration est hors plage) :

- `state.devs[]` : `{id, k, name, x, y, mac, cfg, tx[], rx[], patch[], sw, ip, dhcp, cam, …}`. `k` est la clé du catalogue `CATI` ; les champs présents dépendent du type.
  - `cfg` : `fs` (fréquence), `lat`, `pref` (leader préféré), `ext` (synchro externe), `red` (redondant ou commuté), `clk` (source d'horloge : `'net'`, `'internal'`, `'avb'` ou identifiant d'un port d'entrée), etc.
  - `tx[i] = {l}` ; `rx[i] = {l, s}` avec `s = {d: nomAppareil, c: étiquetteCanal}` ou `null`. **L'abonnement est mémorisé par nom**, pas par identifiant : renommer casse le routage, comme dans le vrai Dante.
  - `patch[] = {d, d0, s, s0, n}` : bloc de `n` canaux du groupe source `s` à partir de `s0` vers le groupe destination `d` à partir de `d0`. Groupes : `L` (entrées locales), `D`, `T`, `O`, `VR`, `VT`, `XR`, `i:<port>`, `o:<port>`.
  - `sw = {qos, igmp, q, stp, avb, gp1, ports[{sp, vlan, trunk, eee, on}]}`.
  - `ip = {mp, ms, p, s, pm, sm}` ; `dhcp = {on, net}` ; `cam = {rate, dest, mc}`.
- `state.cables[]` : `{id: 'c'+seq, a:{d,p}, b:{d,p}, fault}` avec `fault` parmi `'none'`, `'100'`, `'cut'`.
- `state.seq` (compteur d'identifiants), `state.view = {x,y,w,h}` (viewBox du plan, donc sauvegardé), `state.events[] = {t, sev, msg}` (journal, 250 entrées au plus, le plus récent en tête), `state.ctrl = {host, expTx:{}, expRx:{}}`.

### Variables globales hors `state` (non sauvegardées)

`sim` (résultat de la simulation), `prevIssues` (Map clé → issue), `sel` (`{t:'dev'|'cab', id}` ou `null`), `pending` (`{d, p}` : premier port cliqué), `drag`, `ui` (`flows`, `hints`, `modal`, `mtab`, `mfSel`, `filter`, `ctab`, `soft`), `exam`, `ctx` (préfixe d'identifiants de champs : `i` inspecteur, `c` contrôleur, `m` fenêtre), `routeCache`, `saveT`.

### `sim` (objet `S` renvoyé par `simulate()`, recalculé en entier à chaque modification)

- `S.dev[id]` : `comp{p,s}` (composante réseau), `ip`, `link{p,s}` (vitesse), `storm`, `rxF`, `txF`, `txBw`, `rxBw`, `clock{role, status, why, leader, src}`, `ptp2`, `sync` (`master|locked|free|loop`), `hostOk`, `issues[]`.
- `S.cab[id]` : `up`, `sp`, `load{ab,ba}`, `audio`, `video`, `over`, `cong`, `blocked`, `storm`, `eee`, `flood`, `role`, et pour les liaisons point à point `p2p`, `fam`, `bad`, `why`, `used{a,b}`, `cap`, `fsBad`, `clkBad`.
- `S.subs[id][i]` : `{code: 'ok'|'warn'|'err'|'unres'|'none', msg, late}`. Même convention de codes pour les autres récepteurs.
- `S.flows[]`, `S.leader`, `S.gm`, `S.root[id]`, `S.visible` (Set), `S.host`, `S.dstSig`, `S.srcSig`.

### Issues de diagnostic

Créées par `issue(sev, key, {dev, cab, title, detail, fix})` (fonction définie avant la ligne 1000) et rangées dans `S.issues`.

- `sev` : `'err'`, `'warn'` ou `'info'`.
- `key` : chaîne stable `type:identifiant` (`clock:d3`, `p2pfs:c12`, `over:c4`, `clkloop:d7`, `multipref:<domaine>`). Elle sert à comparer deux simulations successives.
- `dev` : appareil concerné (toujours présent) ; `cab` : câble concerné (facultatif). Les deux servent à l'action « focus » depuis la liste de diagnostic.
- `title` : court, nominal (« Horloge en roue libre ») ; `detail` : phrase qui nomme les appareils et donne des valeurs ; `fix` : conseil à l'impératif, tutoiement.

En fin de simulation, chaque issue est aussi recopiée dans `S.dev[issue.dev].issues` pour l'inspecteur et le voyant ERR.

## 3. Mécanismes réutilisables

### Boucle de mise à jour

`commit()` = `run()` + `save()` + `renderAll()`. Toute modification passe par là. `run(silent)` réindexe, relance la simulation complète (pas d'incrémental), puis compare les issues.

### Détection des nouveaux problèmes (`prevIssues`)

1. Construire `now`, une Map `key → issue` à partir de `sim.issues`.
2. Si la passe n'est pas silencieuse : pour chaque clé de `now` absente de `prevIssues` et de sévérité autre que `info`, journaliser `<nom appareil> : <titre>` avec la sévérité de l'issue ; pour chaque clé de `prevIssues` absente de `now` (hors `info`), journaliser `Rétabli : <titre> (<appareil>)` avec la sévérité `ok`.
3. `prevIssues = now`.

Le mode silencieux sert au chargement, pour ne pas inonder le journal. Tout repose sur la stabilité des clés : une issue dont la clé change à chaque passe serait signalée en boucle.

### Sauvegarde locale

- Clé `KEY` (constante définie hors plage ; valeur non vue) : `JSON.stringify(state)` complet. Clé `KEY+'-exam'` : état de l'examen, écrit seulement si `exam` existe.
- `save()` est différé de 300 ms (un seul minuteur, réarmé à chaque appel).
- Sur `pagehide`, écriture immédiate de l'état et de l'examen, pour ne pas perdre les 300 dernières millisecondes.
- Toutes les écritures sont dans un `try/catch` muet : stockage plein ou interdit = aucune alerte.

### Annuler/rétablir, export/import JSON

**Absents de cette plage.** Aucune pile d'historique n'est manipulée par `commit`, `applyBind`, `portClick`, `delDevice` ou `delCable` ; s'il existait un « annuler », il devrait y apparaître, donc il n'y en a très probablement pas. L'export/import est à chercher dans les autres parties.

### Horloge : un maître, chacun calé sur l'entrée qui vient du maître

Deux niveaux.

**a) Élection réseau (Dante).** Les appareils sont regroupés par domaine = composante réseau + réglage de pull-up. Tri : leader préféré d'abord, puis synchro externe, puis plus petite adresse MAC. Le premier est leader ; les autres sont suiveurs avec un état tiré du chemin vers le leader : `unlocked` (pas de chemin), `unstable` (EEE sur le chemin), `jitter` (congestion sans QoS), sinon `locked`. Même principe pour le grand maître PTPv2 (priorité 1 puis MAC).

**b) Racine d'horloge (word clock, AES3, MADI, AES50 et toute liaison point à point).** Chaque appareil audio a une source d'horloge `clk` : interne, réseau, ou un de ses ports d'entrée. `rootOf(d, seen)` renvoie une chaîne qui identifie l'origine réelle de son horloge :

- `INT:<id>` : l'appareil est son propre maître (horloge interne) ;
- `EXT:<id>` : leader réseau piloté par une référence externe ;
- `FREE:<id>` : roue libre, la source choisie ne fournit rien ;
- `LOOP` : boucle ; `NONE` : pas d'appareil.

Algorithme : si l'appareil est déjà dans l'ensemble `seen`, renvoyer `LOOP` ; sinon l'y ajouter. Source interne : `INT:id`. Source = un port : `followIo` regarde la liaison branchée sur ce port ; s'il n'y a pas de câble, si la liaison n'est pas active, ou si le port d'en face est lui-même une entrée (il ne peut pas émettre d'horloge), renvoyer `FREE:id` ; sinon renvoyer la racine de l'appareil d'en face (récursion). Source réseau : renvoyer la racine du leader ou du grand maître, à condition que l'appareil soit verrouillé (`locked` ou `jitter`), sinon `FREE`.

La racine est calculée une fois pour chaque appareil (`S.root[id]`), puis :

- état d'affichage `sync` : `loop`, `free`, `master` (racine = soi-même en interne) ou `locked` ;
- **deux appareils sont synchrones si et seulement si leurs racines sont la même chaîne**. Ce test unique (`aligned`) sert partout.

Messages produits :

- `clkloop` (erreur) « Boucle de synchronisation » : « X se synchronise sur un appareil qui se synchronise lui-même sur X : aucun maître d'horloge. » Correctif : « Un seul appareil doit être maître (horloge interne ou référence word clock), les autres se synchronisent sur lui. »
- `clkfree` (alerte) « Horloge en roue libre » : « X est réglé pour se synchroniser sur <entrée>, qui ne reçoit aucune horloge. » Correctif : « Câble cette entrée, ou choisis une autre source d'horloge. »
- `p2pfs` (erreur) « Fréquences différentes sur une liaison <famille> » : « A (48 kHz) ↔ B (96 kHz) : aucun signal ne passe. »
- `p2pclk` (alerte) « Horloges non synchronisées sur une liaison <famille> » : émise seulement si la liaison n'est pas un word clock, si les racines diffèrent et si au moins un sens transporte de l'audio. « […] d'où des clics et des glissements. » Correctif : « Synchronise un appareil sur l'autre (source d'horloge = l'entrée de cette liaison) ou les deux sur une même référence word clock. »
- `p2pcap` (alerte) « Patch au-delà de la capacité » : la capacité d'un port dépend de la fréquence (« Réduis le patch ou repasse à 48 kHz. »).
- `p2pbad` (erreur) « Liaison impossible » (« Relie ce port à un port du même type. ») et `p2pcut` (erreur) « Câble <famille> coupé ».

Les drapeaux `fsBad` et `clkBad` sont posés sur le câble et réutilisés par la couleur du câble, le point du port, l'étiquette et le traçage de signal.

### Traçage des signaux

Deux fonctions mutuellement récursives : `dstSig(appareil, groupe, canal)` cherche le bloc de patch qui alimente cette destination, puis appelle `srcSig` sur la source du bloc ; `srcSig` traite chaque type de source (entrée locale = origine trouvée ; canal réseau = suivre l'abonnement vers l'émetteur ; port d'entrée = suivre le câble vers la sortie d'en face). Résultat : `{o: 'idAppareil:canal'}` ou `{o: null, why: 'raison lisible'}`, avec éventuellement `warn`. Protection contre les boucles : profondeur limitée à 16 et mémoïsation dans une Map où l'on inscrit d'abord « Boucle dans le patch » avant de calculer. C'est le mécanisme idéal pour une correction par exigences du type « la source X doit arriver sur la sortie Y » : en cas d'échec, `why` fournit directement l'explication.

### Routage orthogonal des câbles

1. **Cache** : la clé est le JSON de (identifiant, position, type, mode de chaque appareil) et de (identifiant, extrémités de chaque câble). Clé inchangée = résultat réutilisé.
2. **Grille** : cellules de 12 px sur le rectangle englobant de tous les appareils, élargi de 240 px.
3. **Obstacles** : chaque appareil, avec une marge de 10 px, bloque ses cellules.
4. **Sorties de port** : chaque port a un point de sortie 16 ou 18 px sous lui. Sa cellule est débloquée mais reçoit un surcoût de 30, pour que les autres câbles n'y passent pas.
5. **Ordre** : câbles triés du plus court au plus long (distance de Manhattan).
6. **Recherche** : A* sur l'état (cellule, direction d'arrivée), tas binaire écrit à la main, heuristique de Manhattan. Coût d'un pas : 1 + surcoût de la cellule + 5 si virage + 8 si l'on entre dans la cellule d'arrivée autrement que par le bas. Demi-tour interdit. Plafond de 400 000 itérations. Les surcoûts des deux extrémités du câble en cours sont annulés le temps de la recherche.
7. **Écartement** : chaque cellule empruntée (hors sorties de port) prend +4, donc les câbles suivants s'écartent.
8. **Finition** : les premiers et derniers points sont alignés sur l'abscisse exacte du port, les points alignés sont supprimés, les angles sont arrondis (rayon 9 px, courbes quadratiques). L'étiquette est placée au milieu du plus long segment, avec un bonus de 40 pour les segments horizontaux.
9. **Repli** : sans chemin, ou pendant un glisser, tracé simple en trois segments passant 12 px sous le port le plus bas (`quickPath`).

### Zoom et déplacement

La vue est le `viewBox` du SVG, stocké dans `state.view`. Conversion écran → plan par l'inverse de `getScreenCTM()`. Molette : facteur 1,12 ou 0,89 centré sur le pointeur, largeur bornée entre 300 et 6000 unités. Déplacement : glisser sur le fond, le delta en pixels est divisé par l'échelle relevée au début du geste. `fitView()` cadre tous les appareils avec marge en respectant le rapport largeur/hauteur de la zone.

### Événements pointeur, sélection, câblage, suppression

- `pointerdown` (bouton principal) : ignoré sur un port ou un câble. Sur un appareil : début d'un glisser d'appareil. Ailleurs : début d'un déplacement du plan. Capture du pointeur dans les deux cas.
- `pointermove` : le geste ne devient un glisser qu'au-delà de 3 px. L'appareil est aimanté sur une grille de 6 px ; pendant le geste, seuls sa position et ses câbles (tracé simple) sont mis à jour, sans rerendu complet.
- `pointerup` : si glisser, sauvegarde et rerendu (les câbles sont alors reroutés proprement) ; **un déplacement ne relance pas la simulation**. Sinon c'est un clic : sur un appareil, il est sélectionné ; sur le fond, la sélection et le câblage en cours sont annulés.
- `click` : sur un port → `portClick` ; sur la zone de touche large d'un câble → sélection du câble.
- **Câblage clic-clic uniquement** : il n'y a pas de câblage par glisser. Premier clic sur un port libre : `pending` ; une courbe de Bézier provisoire suit le pointeur. Clic sur un port occupé sans câblage en cours : sélection de son câble. Second clic sur le même port : annulation. Second clic sur un port occupé : toast de refus. Sinon contrôle de compatibilité des connecteurs (`connOk`, message `connMsg`), création du câble, événement journalisé, câble sélectionné, `commit`.
- Ajout d'appareil : clic dans la palette (placement au centre de la vue avec décalage en cascade) ou glisser-déposer HTML5 (la clé du catalogue voyage en `text/plain`).
- Suppression : boutons de l'inspecteur. Supprimer un appareil supprime ses câbles et ferme sa fenêtre. Aucun raccourci clavier dans la plage.

## 4. Motifs d'interface

- **Rendu par chaînes** : chaque vue est une fonction qui renvoie du HTML ou du SVG, injecté par `innerHTML`. Le plan a quatre groupes SVG (`#gCab`, `#gFlow`, `#gLbl`, `#gDev`), plus `#tmp` pour le câble provisoire. Tout texte utilisateur passe par `esc()`.
- **Délégation d'événements** : aucun écouteur n'est posé sur les éléments générés. Les boutons portent `data-act` (`open`, `del-dev`, `del-cab`, `focus`, `host`, `profile`, `clear-all`, `ctab`, `soft`, `xt`, `xr`, `expall`, `colall`, `evclear`, `mclose-bg`) avec `data-id`, `data-v`, et `data-confirm="1"` pour les actions destructrices. Le gestionnaire central est hors plage.
- **Formulaires génériques** : `F.sel`, `F.chk`, `F.txt` produisent un champ avec `data-o` (objet : `d:<id>` ou `c:<id>`), `data-k` (chemin pointé, par exemple `sw.ports.3.vlan`) et `data-t` (type : `s` texte, `n` nombre, `b` booléen, `bs`). `applyBind(el)` retrouve l'objet, convertit la valeur (virgule décimale acceptée), valide selon la clé, borne les nombres, écrit par `setPath`, applique les effets de bord, journalise, puis `commit`. En cas de refus : toast et rerendu complet, ce qui restaure l'ancienne valeur. Les `id` sont préfixés par `ctx` pour que le même champ puisse exister dans l'inspecteur, le contrôleur et la fenêtre.
- **Inspecteur** : trois états selon `sel` (accueil, appareil, câble). Structure constante : `h2` titre, sous-titre grisé, sections `h3` (Identité, État, Réglages rapides, Diagnostic), listes `dl.kv`, grilles `div.frm` (label + champ), bouton de suppression en bas. L'accueil sert d'aide (mode d'emploi, légende des voyants, compteurs).
- **Diagnostic** : `diagList` trie par gravité et affiche titre en gras, détail, puis correctif ; un clic recentre sur l'appareil ou le câble. Il n'est affiché qu'en **mode formateur** (`ui.hints`) ; sinon l'élève n'a que les voyants.
- **Pastilles d'état** : `<span class="st ok|warn|err|lead|off"><i></i>texte</span>`, barres de charge `span.bar`.
- **Contrôleur** : barre, onglets (`aria-current`), corps défilant dont la position de défilement est relevée avant le `innerHTML` puis restaurée. Grille de routage : cellules `td` avec `data-r="récepteur:canal"` et `data-t="émetteur:canal"` (canal −1 = ligne ou colonne d'appareil). Clic canal × canal : bascule ; clic appareil × appareil : routage 1 pour 1 en bascule ; clic mixte : déplie. États vides rédigés (`div.empty` avec titre et phrase d'explication).
- **Toast** : un seul élément `#toast`, texte remplacé, masqué après 2,6 s.
- **Fenêtre modale** : état dans `ui.modal` et `ui.mtab`, rendue dans `#modal` par `innerHTML`, `role="dialog"`, `aria-modal`, fermeture par clic sur le fond.

## 5. Libellés français notables

Ton : tutoiement, impératif court, phrase de cause puis phrase de remède.

- Aide : « Câble : clique un port, puis le port de destination. » ; « Glisse le fond pour te déplacer, molette pour zoomer. » ; « Clique un appareil, un switch ou un câble pour le régler ici. »
- Boutons : « Vider le plan », « Supprimer l'appareil », « Débrancher », « Ouvrir la vue appareil », « Tout ouvrir », « Tout fermer », « Effacer le journal ».
- Toasts : « Ce port est déjà occupé. Sélectionne le câble pour le retirer. » ; « Valeur numérique attendue » ; « Ce nom est déjà utilisé sur le réseau. »
- Journal : « Câble branché : A (port 3) ↔ B (primaire) », « Appareil ajouté : », « Appareil retiré : », « Câble débranché : », « Rétabli : … ». Niveaux : « Erreur », « Alerte », « Rétabli », « Info ».
- États : « Synchronisé sur X », « Non verrouillé », « Horloge en roue libre », « pas de lien », « sans objet », « Liaison active ».
- Étiquettes de câble (majuscules) : « COUPÉ », « INCOMPATIBLE », « INACTIF », « TEMPÊTE », « FS ≠ ».
- Diagnostic : « Aucune anomalie détectée. » ; « Active le **mode formateur** pour afficher le diagnostic détaillé. »
- Défauts simulés : « Bon état », « Paire défectueuse (100 Mbit/s) », « Coupé ».
- États vides : « Rien à router pour l'instant », « Aucun événement. »

## 6. Points d'attention

- **Aucune dépendance externe dans la plage** : pas de requête réseau, pas de police ni de bibliothèque. Seules API du navigateur : `localStorage`, événements pointeur, glisser-déposer HTML5, SVG.
- **Pas d'annuler/rétablir**, et les suppressions sont définitives (confirmation seulement par `data-confirm`).
- **Câblage au clic uniquement** ; le glisser sert aux appareils et au fond. Pas de pincement tactile pour zoomer, pas de raccourcis clavier, ports non atteignables au clavier.
- **Tout est recalculé et rerendu à chaque modification** (simulation complète, `innerHTML` de toutes les vues). Conséquence : un champ refusé est restauré par rerendu, et le focus de saisie peut être perdu.
- **Le journal `state.events` est sauvegardé avec le document** (250 entrées), ainsi que la vue.
- **Défauts simulés stockés sur le câble** (`fault`) et visibles dans l'inspecteur : pour un exercice de dépannage, l'élève peut lire la panne s'il sélectionne le câble.
- Le plafond de 400 000 itérations de A* est par câble ; le cache limite les recalculs aux changements de position ou de câblage.
- Petites irrégularités : le sélecteur d'hôte n'a `data-act-change` que dans la vue Dante ; certains diagnostics d'alignement d'horloge sont retrouvés par expression régulière sur le mot « glissement » du message, donc couplés au libellé.
