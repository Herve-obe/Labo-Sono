# Partie 4 : lignes 3505 à 3900 de `labo-reseau-audio.html`

Plage lue intégralement (3505 à 3900, quatre tranches de 100 lignes, aucune ligne sautée). Trois coups d'œil hors plage, signalés comme tels : lignes 1297-1298 (`commit`, `toast`) et 3451-3452 (`readHash`), pour comprendre ce que la plage appelle.

## 1. Plan de la plage

| Lignes | Section | Rôle |
|---|---|---|
| 3505-3509 | Fin de `renderEx()` (vue Exercices) | Deux cartes « bac à sable » : `sandbox` (« Charger (remplace le plan) »), `clear-all` (« Plan vide »), puis « Bacs à sable multi-protocoles » (un bouton `hybsand` par entrée de `HYB`). Injection dans `#exv`, puis `lmInd()`. |
| 3511-3621 | **MÉMO** : `renderMemo()` | La section de la ligne 3511 a bien un titre : c'est la vue Mémo. Un seul gabarit HTML : 15 fiches dans une grille `.memo`, puis un bloc Sources. |
| 3622-3632 | `calcMemo()` | L'unique calculateur (débit d'un flux), affichage des étapes. |
| 3634-3636 | Bandeau « RENDU GLOBAL ET ÉVÉNEMENTS » | Titre vide, immédiatement suivi d'un second bandeau. |
| 3637-3679 | **PANNEAU DE CONSIGNE PERMANENT** | `BP`, `bpPos`, `tasksCheckHTML`, `renderBrief`, `bpRelayout`, `bpHandle`. |
| 3680-3690 | **PALETTE : catégories repliables** | `PALOPEN`, `palSave`, `renderPalette`. |
| 3691-3697 | `renderTop()` | Navigation, bouton d'indices, badges d'état. |
| 3698 | `$$` | Utilitaire `querySelectorAll` en tableau. |
| 3699-3708 | `renderAll()` | Rendu global. |
| 3709-3715 | `confirmGate()` | Confirmation en deux clics. |
| 3716-3724 | `showIO()` | Fenêtre export / import / rapport. |
| 3725-3838 | Écouteur `click` global | Délégation par `data-act`, grand `switch`. |
| 3839-3861 | Écouteur `change` global | Cases, listes, formulaires. |
| 3862-3867 | Écouteur `input` global | Filtre, calculateur, champs d'examen. |
| 3868 | Écouteur `dragstart` | Glisser depuis la palette. |
| 3869-3874 | Écouteur `keydown` | Échap, Suppr. |
| 3875-3877 | Surcharge de `applyBind` | Type spécial `bs` (booléen issu d'un `select`). |
| 3879 | Commentaire « Démarrage » | **Orphelin** : aucun code de démarrage ne suit. |
| 3880-3900 | **RENDU DES EXAMENS PAR DOSSIER PARTAGÉ** (début) | `RD`, `hhmm`, `safeName`, `dl`, `resultName`, `lraMask`, `encPayload`, `decPayload`. La section continue après 3900. |

## 2. Vue Mémo

### Structure

Titre « Mémo réseau audio », une phrase d'introduction (`.lead`), une grille `.memo` de fiches `<section class="mc">` avec un `<h3>`, puis un bloc Sources hors grille (`mc src`). Les fiches sont du HTML statique : tableaux ou listes à puces, quelques mots en gras pour l'essentiel.

### Les 15 fiches, dans l'ordre

1. **Latence de réception** : tableau Réglage / Contexte (0,25 ms ; 0,5 à 1 ms ; plus élevé) et une règle générale.
2. **QoS : marquage DSCP** : tableau DSCP / File / Usage (56 CS7, 46 EF, 34 AF41, 8 CS1, autres).
3. **Switch : check-list** : 7 points (Gigabit, EEE désactivé, QoS, IGMP snooping et querier, Fast Leave, storm control, accord de l'administrateur).
4. **Unicast ou multicast ?**
5. **Redondance**
6. **Horloge**
7. **Calcul de débit d'un flux** : le calculateur.
8. **Adressage**
9. **Ce que le simulateur simplifie** : fiche dédiée aux hypothèses.
10. **Comparatif des liaisons audionumériques** : pleine largeur (`grid-column:1/-1`), tableau dans un conteneur `overflow-x:auto`. Colonnes : Liaison, Support et connecteur, Canaux, Topologie, Horloge. Lignes : AES3, AES10/MADI, AES50, AES67, Ravenna, Dante, AVB/Milan, ST 2110.
11. **Horloge d'une chaîne multi-protocole**
12. **AVB / Milan**
13. **SMPTE ST 2110**
14. **Pièges classiques** : 7 pièges formulés en une phrase chacun.
15. **Équipements multi-protocoles du simulateur** : appareils génériques, puis un paragraphe « Simplifications ».

### Le calculateur (un seul)

- **Entrées** dans `<div class="calc">`, chaque champ dans un `<label for>` :
  - `#mc-ch` Canaux, `number`, 1 à 64, défaut 32 ;
  - `#mc-fs` Fréquence, `select` construit depuis `FSL`, 48 kHz par défaut, libellé `khz(f)` ;
  - `#mc-enc` Format, `select` depuis `ENCL`, défaut 24, libellé « PCM 24 ».
- **Formule** (`calcMemo`) :
  - échantillons par paquet `spp` = 16 si ≤ 16 canaux, 8 si ≤ 32, sinon 4 ;
  - paquets par seconde `pps = fs / spp` ;
  - charge utile `pay = ch × (enc/8) × spp` octets ;
  - paquet complet `tot = pay + 86` ;
  - débit `mb = flowMbps(ch, fs, enc)` (fonction du moteur, définie ailleurs).
- **Affichage des étapes** dans `<div class="steps" id="mc-out">`, rempli par `textContent` avec un texte multiligne (les sauts de ligne supposent un `white-space: pre` en CSS). Six lignes, chacune montre l'opération avec les valeurs puis le résultat :
  `Paquets par seconde : 48000 / 8 = 6 000 paquets/s`, `Charge utile : 32 × 3 octets × 8 = 768 octets`, `Paquet complet : 768 + 86 = 854 octets`, `Débit : 854 × 8 bits × 6 000 = 40,99 Mbit/s (1 Mbit = 1 000 000 bits)`, puis l'occupation d'un lien 100 Mbit/s et 1 Gbit/s en pourcentage. Nombres formatés par `fr(x, décimales)`.
- **Bornage** : le nombre de canaux est arrondi et borné à [1, 64] dans le calcul, sans corriger le champ.
- **Déclenchement** : `input` sur `#mc-ch`, `change` sur les deux listes, et un appel à la fin de `renderMemo()`.
- **Persistance des saisies** : `renderAll()` ne rappelle `renderMemo()` que si `#mc-out` n'existe pas. Le Mémo est donc rendu une seule fois, ce qui garde les valeurs saisies quand on change de vue.

### Sources

- Annonce dès l'introduction : « Les sources sont en bas de page ; les valeurs propres au simulateur sont signalées comme telles. »
- Bloc « Sources » : 10 puces au format *éditeur, titre en lien, (ce qui en a été tiré)*. Exemples : « Yamaha, Dante Network Design Guide, réglages QoS (mappage DSCP 56/46/8) », « Arista, Audio Video Bridging (AVB) (bande passante réservable classe A : 75 %) ».
- Liens externes en `target="_blank" rel="noopener"`. Éditeurs : Wikipédia (version anglaise), Ravenna, The Broadcast Bridge, Arista, Sonifex, Yamaha, Shure, Audinate, Symetrix.
- Aucune note de bas de page ni renvoi numéroté : c'est la parenthèse qui relie la source à la valeur.

### Hypothèses du simulateur : quatre procédés

1. Préfixe en italique dans une puce : « *Simulateur :* 4 canaux par flux unicast. »
2. Note sous le calculateur (`<p class="note">`) : « Modèle du simulateur, ordre de grandeur. […] le surcoût de 86 octets par paquet est une hypothèse. »
3. Fiche dédiée « Ce que le simulateur simplifie » (latence « formule pédagogique […] pas une mesure », limites « valeurs indicatives, voir la fiche du fabricant », « Le niveau de signal audio n'est pas simulé »).
4. Paragraphe « *Simplifications :* » dans la fiche des équipements (débits estimés, éléments non modélisés, « ne décrivent aucun produit précis »).

## 3. Panneau de consigne permanent

### État et mémorisation

`const BP = {pos, col, mode}` restauré depuis `localStorage` au chargement du script, sous `try/catch` :

- `KEY+'-bpos'` : `'right'` ou `'bottom'` ;
- `KEY+'-bcol'` : `'1'` si replié ;
- `KEY+'-bmode'` : `'click'` (sur demande) ou permanent par défaut.

Ces préférences sont liées au poste, pas à l'exercice. Sans choix enregistré, `bpPos()` place le panneau à droite si `window.innerWidth >= 2200`, sinon en bas.

### Affichage (`renderBrief`)

- Visible seulement dans les vues Installation (`#v-install`) et Contrôleur (`#v-ctrl`), si un exercice est actif (`exOf()`) et si le mode n'est pas « sur demande ».
- Le nœud unique `#bpanel` est déplacé (`appendChild`) dans la vue hôte, qui reçoit les classes `withb`, `bright` ou `bbot`, et `bcol` si replié. La mise en page est donc pilotée par le CSS de l'hôte.
- **En-tête** : bouton `bp-col` « Consigne » avec chevron (infobulle « Réduire la consigne » / « Afficher la consigne ») ; sous-titre : titre de l'exercice et numéro de l'exercice généré en police mono ; outils : « Afficher sur demande » (`bp-mode`), « Mettre en bas » / « Mettre à droite » (`bp-pos`), « Agrandir » (`bp-big`, ouvre la consigne en fenêtre modale via `showBrief()`).
- **Corps** (absent si replié) : « **Cahier des charges.** » ou « **Consigne détaillée.** » suivi du contexte, la liste des tâches, et la note « Coche les lignes au fur et à mesure : c'est ton aide-mémoire, il n'a aucun effet sur la note. »
- Après tout changement de disposition, `bpRelayout()` refait le panneau et, en vue Installation, recadre le plan (`fitView`, `renderTopo`) à la frame suivante.

### Cases à cocher personnelles (`tasksCheckHTML`)

Tâches tirées de `spec.tasks` (version détaillée) ou `spec.tasksS` (version synthétique) pour un exercice généré, sinon de `[e.goal]`. Trois formes :

- une chaîne : une case, clé `"i"` ;
- un objet `{txt, items}` : intitulé puis sous-liste, clés `"i.j"` ;
- un objet `{txt, head, rows}` : intitulé puis tableau, une case par ligne (clé `"i.j"`, `aria-label="Ligne N faite"`).

Les coches vivent dans `state.ex.ticks`, donc enregistrées avec l'exercice par `save()`. L'écouteur `change` met à jour l'objet, sauvegarde et bascule la classe `done` sur la ligne, sans rendu global. Elles sont remises à zéro quand on change de niveau de détail (`brief-toggle`), car les clés ne correspondent plus.

### Mode « sur demande » et bouton du bandeau

`bp-mode` masque le panneau ; la consigne s'ouvre alors par le bouton « Consigne » du bandeau (action `brief`, qui appelle `bpHandle('bp-show')`). `bp-perm` (depuis la fenêtre modale) rétablit le panneau et le déplie. Avec le panneau permanent, `bp-show` le déplie s'il est replié, sinon ouvre la version agrandie. Un toast confirme chaque bascule.

### Pendant un examen

- Le numéro de l'exercice (`sp.key`) n'est pas affiché (`!examOn()`).
- `brief-toggle` est ignoré : le niveau de détail est celui fixé par l'examen.
- Le reste (contexte, tâches, coches, position, repli) fonctionne à l'identique.

## 4. Rendu global et événements

### Boucle de rendu

- `commit()` (ligne 1297, hors plage) = `run(); save(); renderAll();` : recalcul de la simulation, sauvegarde, rendu complet. C'est la fin normale de toute action qui modifie l'installation.
- `renderAll()` : affiche la vue active (`#v-install`, `#v-ctrl`, `#v-ex`, `#v-exam`, `#v-memo` via `hidden`), puis `renderTop()`, `renderBanner()`, `renderBrief()`, le rendu de la vue (`renderTopo` + `renderInsp`, `renderCtrl`, `renderEx`, `renderExam`, ou `renderMemo` une seule fois), enfin `renderModal()`.
- Les actions purement visuelles appellent un rendu partiel : `renderCtrl()` pour les onglets, `renderModal()`, `renderTopo()`, `renderExam()`.
- Après chargement d'un plan : `renderAll()` puis `requestAnimationFrame(() => { fitView(); renderTopo(); save(); })`.
- `renderTop()` : `aria-current` sur la navigation ; en examen, force `ui.hints=false`, désactive le bouton d'indices et le bouton d'import ; badges « N erreur(s) », « N alerte(s) », « Réseau sain », affichés seulement si les indices sont actifs.

### Délégation du clic

Un seul écouteur sur `document`, dans cet ordre :

1. `[data-add]` : ajout d'un appareil depuis la palette, avec retour à la vue Installation.
2. `td[data-r]` : clic dans la matrice (`gridClick`).
3. `[data-act]` : lecture de l'action ; `data-id`, `data-v`, `data-i`, `data-f`, `data-g`, `data-dir`, `data-cab`, `data-src`, `data-l` servent de paramètres.
4. Fond de fenêtre (`mclose-bg`, `io-bg`) : ignoré si le clic vient de l'intérieur.
5. Filtre d'examen (voir section 5).
6. `confirmGate(b)`.
7. Actions traitées avant le `switch` : `reset-all`, `pg-t`, `pg-all`, `bp-big`, préfixe `bp-` (`bpHandle`), préfixe `rd-` (`rdHandle`, rendus d'examen, défini ailleurs).
8. Le `switch`.

### Liste complète des actions

- **Navigation et affichage** : `view`, `hints`, `flows`, `zoom`, `fit`, `focus`, `soft`, `ctab`, `atab`, `ntab`, `rtab`, `mtab`.
- **Fenêtre d'appareil** : `open`, `openavb`, `openrav`, `mclose`, `mclose-bg`, `mdev` (appareil précédent / suivant).
- **Contrôleur** : `xt`, `xr`, `expall`, `colall`, `evclear`, `host`.
- **Appareils et câbles** : `del-dev`, `del-cab`, `profile`, `reboot`, `factory`, `factory2`.
- **Flux et patch** : `mfall`, `mfcreate`, `mfdel`, `aes67create`, `patchadd`, `patchdel`, `streamadd`, `streamdel`, `sinkadd`, `sinkdel`, `avbadd`, `avbdel`, `avbkadd`, `avbkdel`, `vsadd`, `vsdel`, `vkadd`, `vkdel`.
- **Exercices** : `exload`, `sandbox`, `hybsand`, `clear-all`, `excheck`, `corr-full`, `exhint`, `exquit`, `gen-ex`, `gen-load`, `brief`, `brief-toggle`.
- **Consigne** : `bp-col`, `bp-pos`, `bp-mode`, `bp-perm`, `bp-show`, `bp-big`.
- **Palette** : `pg-t`, `pg-all`.
- **Examen** : `exam-go`, `exam-reset`, `exam-submit`, `rep-copy`, `rep-close`, `xj-start`, `xg-gen`, `xg-copy`, `xg-test`, `xv-check`, famille `rd-…`.
- **Import / export** : `export`, `import`, `io-close`, `io-bg`, `io-copy`, `io-load`.
- **Global** : `reset-all`.

### Confirmations (`data-confirm`)

Pas de `confirm()` natif ni de fenêtre : le bouton s'arme lui-même. Premier clic : classe `arm`, libellé d'origine gardé dans `data-txt`, texte remplacé par « Confirmer ? ». Second clic : exécution. Sans second clic, retour à l'état initial après 3 secondes. Vu dans la plage sur `sandbox`, `clear-all` et `hybsand`. Cas particulier : au premier clic sur `reset-all` avec un examen terminé non enregistré, un toast d'avertissement s'ajoute.

### Autres écouteurs

- **`change`** : coches (`data-tick`), sélecteur d'appareil (`#m-devsel`), formulaires de la fenêtre (identifiants préfixés `pa-`, `st-`, `sk-`, `av-`, `ak-`, `vf-`, `vk-`), liaisons génériques `data-o` (`applyBind`) et `data-sub`, sélection `data-mfsel`, hôte `#c-host`, paramètres du générateur d'examen (`xg-…`), thème `#themeSel`, filtre de liaisons `data-lm` (masque de bits validé par `lmValid`), niveau de détail `#gx-det`, fichiers de rendus (`rd-…`), calculateur.
- **`input`** : filtre du contrôleur `#c-filter` (rendu puis restauration du focus et du curseur), `#mc-ch`, `#xj-name`, `#xj-code` (avec `xjGate()`).
- **`dragstart`** : la clé du modèle part en `text/plain`, `effectAllowed='copy'`.

### Raccourcis clavier

Deux seulement :

- **Échap** : annule le câble en cours de tracé, sinon ferme la fenêtre d'appareil, sinon vide `#modal`.
- **Suppr / Retour arrière** : en vue Installation, hors fenêtre et hors champ de saisie, supprime le **câble** sélectionné. Pas de suppression d'appareil au clavier.

### Toasts

`toast(m)` (ligne 1298, hors plage) : un seul élément `#toast`, texte remplacé, masqué après 2,6 s. Usages : refus motivé (« Coche au moins un canal. »), validation de saisie avec exemple, confirmation (« Copié. »), blocage d'examen. Les messages d'erreur indiquent la limite et la valeur réelle (« Bloc hors limites : « … » a 16 canaux… »).

## 5. Démarrage, hash d'URL, examen

**À signaler honnêtement : le code de démarrage n'est pas dans cette plage.** Le commentaire « Démarrage » de la ligne 3879 est orphelin, suivi de la section des rendus d'examen. Les éléments ci-dessous viennent soit de la plage, soit d'un repérage par recherche.

- **Hash d'URL** : `readHash()` est à la ligne 3451 (hors plage, lue par sondage) : `decodeURIComponent(location.hash.slice(1))` ; si le hash commence par `examen-` (insensible à la casse), il devient `ui.joinCode` et la vue passe à `exam` sauf si un examen est en cours. Un écouteur `hashchange` relance `readHash(); renderAll();`. Une autre occurrence de `location.hash` existe à la ligne 3934 (hors plage, non lue).
- **Restauration dans la plage** : préférences du panneau (`-bpos`, `-bcol`, `-bmode`) et catégories ouvertes de la palette (`-palopen`, tableau JSON, tout replié par défaut). Autres clés écrites ici : `-hints`, `-lm2`, `-detail`. Tous les accès `localStorage` sont sous `try/catch`.
- **Désactivé pendant un examen** (toast « Indisponible pendant l'examen. ») : `hints`, `import`, `io-load`, `exload`, `sandbox`, `hybsand`, `clear-all`, `exhint`, `excheck`, `gen-ex`, `gen-load`, `xj-start`, `xg-test`, et `reset-all`. S'y ajoutent : boutons d'indices et d'import grisés, indices forcés à faux, `brief-toggle` ignoré, numéro d'exercice masqué.
- **Fin d'examen** : `rep-close` refuse de fermer le rapport tant que le résultat n'est pas enregistré ; `xj-start` refuse un nouvel examen dans le même cas.
- **Rendu par dossier partagé (3880-3900)** : l'étudiant enregistre un fichier `Examen_<nom>_<AAAA-MM-JJ>_<HH>h<MM>.json` dans le dossier Rendus ; le formateur charge le dossier et obtient les notes recalculées. Contenu masqué par XOR (générateur xorshift amorcé par `hashStr('LRA-rendu|' + code)`) puis base64. Le commentaire précise : « illisible dans un éditeur de texte. Ce n'est pas un chiffrement fort. » `safeName` retire les accents ; `dl()` télécharge via un `Blob`.

## 6. Libellés français notables

- « Charger (remplace le plan) », « Plan vide », « Confirmer ? »
- « Tout déplier », « Tout replier », « Clic pour ajouter, ou glisser sur le plan »
- « Consigne », « Cahier des charges », « Consigne détaillée », « Afficher sur demande », « Mettre en bas », « Mettre à droite », « Agrandir »
- « Coche les lignes au fur et à mesure : c'est ton aide-mémoire, il n'a aucun effet sur la note. »
- « Réseau sain », « 2 erreur(s) », « 1 alerte(s) »
- « Indisponible pendant l'examen. »
- « Enregistre d'abord ton résultat dans le dossier Rendus. »
- « Ce que le simulateur simplifie », « Pièges classiques », « Simulateur : »
- « Modèle du simulateur, ordre de grandeur. »
- « Texte invalide : colle un export complet du simulateur. »
- « Sélectionné : copie avec Ctrl+C. »

Ton : tutoiement, phrases courtes, deux-points pour introduire l'explication, guillemets français, virgule décimale, aucun tiret long.

## 7. Points d'attention et bizarreries

- **Commentaire « Démarrage » trompeur** (3879) et bandeau « RENDU GLOBAL ET ÉVÉNEMENTS » vide (3634) : traces de réorganisations.
- **Branches identiques** : `${BP.col?'Consigne':'Consigne'}` (3664).
- **`showIO('report')` mal habillé** : l'`aria-label` vaut « Importer » et la note dit « Colle ici un texte exporté… » alors que la zone est en lecture seule.
- **`export` n'est pas bloqué en examen** : l'installation en cours reste exportable en JSON, alors que l'import l'est.
- **Seuil de 2200 px** pour le panneau à droite : sur un écran courant, il est en bas par défaut.
- **Étapes du calculateur recalculées à part** : le débit vient de `flowMbps()`, les étapes sont reconstruites dans `calcMemo()`. Deux implémentations du même modèle peuvent diverger.
- **Pluriels paresseux** : « canal(aux) », « erreur(s) », « alerte(s) ».
- **Surcharge de `applyBind` par réaffectation** (3876-3877), et `state.seq--` après `makeDevice` dans `factory` : rustines fragiles.
- **Import peu validé** : seule la présence des tableaux `devs` et `cables` est vérifiée avant `Object.assign(newState(), s)`.
- **Public mêlé** : la fenêtre d'export parle au formateur (« tes étudiants »), le reste à l'étudiant.
- **À retenir pour Labo Sono** : délégation unique par `data-act`, confirmation par armement du bouton, coches sans effet sur la note, hypothèses du simulateur signalées à quatre niveaux, étapes de calcul écrites avec les valeurs, liste d'actions interdites en examen centralisée en un seul endroit.
