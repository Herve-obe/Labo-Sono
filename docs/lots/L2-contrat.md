# Contrat du lot L2 (Plateau)

**Statut** : projet du 16/12/2026. Il devient ferme quand Hervé a validé les valeurs de `docs/lots/L2-hypotheses.md`. Les points qui en dépendent sont marqués « valeur à valider ».

Ce document fixe ce que chaque agent doit produire pour que les autres puissent travailler sans se lire. Il se lit avec le PRD (sections 4, 6 et 9), le contrat du lot L1 (`docs/lots/L1-contrat.md`, toujours en vigueur sauf mention contraire) et les décisions D-041 et suivantes.

**Critère d'acceptation du PRD** : une chaîne micro, DI, ampli, enceinte se câble à la souris en moins de 2 min. Chaîne retenue avec Hervé (D-041) : un micro chant devant une voix, une guitare avec sa boîte de direct, deux entrées micro génériques, un ampli 2 canaux, deux enceintes passives.

---

## 1. Principes

1. **Le document.** L'utilisateur construit un document : un plan, des appareils posés, des câbles, des sources acoustiques, des sondes. Le document est une donnée simple, sérialisable en JSON, sans aucune valeur calculée.
2. **Qui écrit quoi.** L'interface ne modifie jamais le document elle-même. Elle envoie une **action** au moteur, dans le Web Worker ; le moteur valide l'action, rend le nouveau document et l'état calculé. L'interface affiche ce qu'elle reçoit. L'état de pure présentation (zoom, sélection, câble en cours de pose, panneau ouvert) reste dans l'interface.
3. **Le moteur reste sans mémoire.** Toutes ses fonctions sont pures. La session (catalogue, document, historique) est une valeur ; c'est le Worker qui la garde d'un message à l'autre, en la passant à `reduceSession`.
4. **Refus et erreurs plausibles** (PRD, section 4). Une action mécaniquement impossible est refusée, avec un code et une phrase en français ; le document ne change pas. Une erreur électrique plausible est acceptée et se lit dans l'état calculé.
5. **Deux formes de diffusion.** Tout ce que décrit ce contrat fonctionne dans la PWA et dans la version locale ouverte en `file://`.

---

## 2. Paquet `@labo-sono/engine`

### 2.1 Constantes ajoutées ou étendues (`domain.ts`)

```ts
// Ajout à WARNING_CODES (à la fin)
'loaded-source'; // source chargée : charge inférieure à minLoadToSourceRatio fois son impédance (D-041)

// Zones d'un plan
const PLAN_ZONE_KINDS = ['stage', 'audience', 'control'] as const;

// Motifs de refus d'une action
const ACTION_REJECTIONS = [
  'unknown-reference', // appareil, port, câble, source, modèle ou plan introuvable
  'connector-mismatch', // repris de checkConnection
  'gender-mismatch', // repris de checkConnection
  'port-occupied', // repris de checkConnection
  'no-cable-fits', // aucun câble du catalogue ne relie ces deux embases
  'cable-too-short', // câble plus court que la distance à couvrir
  'link-too-short', // parties d'un même appareil plus éloignées que leur liaison
  'out-of-plan', // position hors du plan
  'invalid-value', // réglage hors bornes, distance ou longueur inutilisable
  'not-a-microphone', // viser une source avec un appareil sans capsule
] as const;
```

Les motifs de `CONNECTION_REFUSALS` du lot L1 gardent leurs noms ; si l'un d'eux n'est pas dans la liste ci-dessus, il y est ajouté tel quel.

### 2.2 Types ajoutés

```ts
// Position sur le plan, en mètres, origine en haut à gauche, x vers la droite, y vers le bas.
interface Point {
  xM: number;
  yM: number;
}

// Plan de scène et de salle (paquet de contenu).
interface PlanZone {
  id: string;
  label: string; // français
  kind: PlanZoneKind;
  xM: number;
  yM: number;
  widthM: number;
  depthM: number;
}
interface PlanDef {
  id: string;
  label: string; // français
  widthM: number;
  depthM: number;
  zones: PlanZone[];
}

// Ajouts à EquipmentDef (facultatifs)
interface EquipmentPart {
  id: string;
  label: string; // français : « Boîtier de scène », « Éclaté régie »
  ports: string[]; // identifiants des ports portés par cette partie
}
interface EquipmentDef {
  // ...
  parts?: EquipmentPart[]; // absent : une seule partie, d'identifiant « main », qui porte tous les ports
  linkLengthM?: number; // avec parts : longueur de la liaison entre les parties (multipaire)
}

// Ajout à CableDef
interface CableDef {
  // ...
  lengthsM: number[]; // longueurs proposées, croissantes (valeurs à valider)
}

// Ajout à Catalog
interface Catalog {
  // ...
  plans: PlanDef[];
}

// Ajouts à EngineSettings
interface EngineSettings {
  // ...
  impedanceFaultRatio: number; // sous ce rapport charge/source, défaut « impedance » (valeur proposée : 1, à valider ; 0 : jamais)
  maxAimDistanceM: number; // distance maximale entre une source et le micro qui la vise (valeur à valider)
  gridM: number; // pas de la grille du plan (0,25 m, hypothèse d'interface)
}

// Ajout à SignalAtPort
interface SignalAtPort {
  // ...
  amplified: boolean; // le signal a traversé au moins un chemin actif (D-041, réponse 4)
}

// Le document
const DOCUMENT_FORMAT = 'labo-sono-installation';
const DOCUMENT_VERSION = 1;

interface Probe {
  id: string;
  cable: string;
}
interface ProjectDocument {
  format: typeof DOCUMENT_FORMAT;
  version: typeof DOCUMENT_VERSION;
  plan: string; // identifiant d'un PlanDef
  seq: number; // compteur des identifiants créés
  installation: Installation; // types du lot L1, inchangés
  layout: {
    devices: Record<string, Record<string, Point>>; // appareil, puis partie
    sources: Record<string, Point>; // source acoustique
  };
  probes: Probe[];
}
```

Invariants d'un document valide : tout appareil, toute partie et toute source a une position, dans le plan ; aucune position sans objet ; tout câble respecte la règle de branchement et la règle de longueur (2.4) ; toute sonde désigne un câble présent ; les identifiants sont uniques ; `seq` est supérieur à tout numéro déjà utilisé.

### 2.3 Actions

```ts
type Action =
  | { type: 'new-document'; plan: string }
  | { type: 'replace-document'; document: ProjectDocument } // import, ouverture
  | { type: 'add-device'; def: string; at: Point } // les parties sont posées côte à côte à partir de « at »
  | { type: 'move-device'; device: string; part: string; to: Point }
  | { type: 'remove-device'; device: string } // retire aussi ses câbles, ses visées et leurs sondes
  | { type: 'set-param'; device: string; param: string; value: boolean | number | string }
  | { type: 'add-cable'; def: string; lengthM: number; ends: [PortRef, PortRef] }
  | { type: 'set-cable-length'; cable: string; lengthM: number }
  | { type: 'remove-cable'; cable: string } // retire aussi ses sondes
  | { type: 'add-source'; profile: string; effort: Effort; at: Point }
  | { type: 'move-source'; source: string; to: Point }
  | { type: 'set-source-effort'; source: string; effort: Effort }
  | { type: 'remove-source'; source: string } // retire aussi ses visées
  | { type: 'aim-microphone'; microphone: string; source: string; distanceM: number } // remplace la visée du micro
  | { type: 'unaim-microphone'; microphone: string }
  | { type: 'add-probe'; cable: string }
  | { type: 'remove-probe'; probe: string };

type ActionResult =
  { ok: true; document: ProjectDocument } | { ok: false; code: ActionRejection; message: string }; // message en français, sans nom de marque

function applyAction(catalog: Catalog, document: ProjectDocument, action: Action): ActionResult;
function createDocument(catalog: Catalog, plan: string): ProjectDocument; // lève EngineError si le plan est inconnu
function validateDocument(catalog: Catalog, document: ProjectDocument): ActionResult; // invariants de 2.2
```

Règles :

- **Identifiants** : le moteur les crée. Appareil `d<n>`, câble `c<n>`, source `s<n>`, sonde `p<n>`, où n est `seq + 1` ; `seq` avance de 1 par objet créé. Même document et même action : même résultat.
- **Pureté** : `applyAction` ne modifie ni le catalogue, ni le document reçu ; le document rendu ne partage aucun objet modifiable avec lui.
- **Positions** : ramenées à la grille (`gridM`) par le moteur ; hors du plan : `out-of-plan`.
- **`add-cable`** : contrôle par `checkConnection` (lot L1), puis par la règle de longueur. `ends[i]` reçoit l'extrémité i de la description du câble.
- **`set-param`** : bornes et genre contrôlés comme au lot L1 (D-037), mais par un refus `invalid-value` au lieu d'une exception.
- **`aim-microphone`** : `distanceM` entre `minDistanceM` et `maxAimDistanceM`, sinon `invalid-value`. La distance ne dépend pas des positions sur le plan : une prise de proximité de 5 cm ne se dessine pas à l'échelle d'une salle. HYPOTHÈSE DU SIMULATEUR, à signaler dans le Mémo.
- **`replace-document`** : le document est contrôlé par `validateDocument` ; un document invalide est refusé avec le motif du premier invariant rompu.
- Une action qui ne change rien (déplacer un appareil sur place) rend `ok: true` avec un document égal.

### 2.4 Règle de longueur

- La distance à couvrir par un câble est la distance en ligne droite entre les positions des deux parties qui portent ses ports. HYPOTHÈSE DU SIMULATEUR : le cheminement réel et le mou ne sont pas simulés.
- Un câble convient si `lengthM` est supérieur ou égal à cette distance (marge d'arrondi de 1e-9 m). Sinon : `cable-too-short`, à la pose comme au changement de longueur.
- Un déplacement qui rendrait un câble trop court est refusé (`cable-too-short`) ; le message nomme le câble et sa longueur.
- Les parties d'un appareil ne s'éloignent pas de plus de `linkLengthM` : sinon `link-too-short`.
- La longueur ne change aucun niveau (PRD, section 4). Elle reste lue par le défaut `unbalanced-long` du lot L1.

### 2.5 Choix d'un câble

```ts
interface CableOption {
  def: string; // identifiant du câble dans le catalogue
  ends: [PortRef, PortRef]; // dans l'ordre des extrémités de la description
  lengths: { lengthM: number; fits: boolean }[]; // toutes les longueurs du câble
  suggestedLengthM: number | null; // la plus courte qui convient ; null si aucune
}
type CableChoice =
  | { options: CableOption[]; refusal: null }
  | { options: []; refusal: { code: ActionRejection; message: string } };

function listCables(
  catalog: Catalog,
  document: ProjectDocument,
  a: PortRef,
  b: PortRef,
): CableChoice;
```

- Les options suivent l'ordre du catalogue. Un câble qui se branche dans les deux sens n'apparaît qu'une fois, dans le premier sens qui convient.
- Aucun câble du catalogue ne relie ces deux embases : `no-cable-fits`. Un port déjà pris : `port-occupied`. Les deux fois le même port : `port-occupied`.
- Le sens des ports ne compte pas (deux sorties se relient : erreur plausible).

### 2.6 Historique

```ts
const HISTORY_LIMIT = 100;
interface History {
  past: ProjectDocument[]; // du plus ancien au plus récent
  present: ProjectDocument;
  future: ProjectDocument[];
  mergeKey: string | null; // clé du dernier enregistrement
}
function createHistory(document: ProjectDocument): History;
function commit(history: History, document: ProjectDocument, mergeKey?: string): History;
function undo(history: History): History; // sans effet si past est vide
function redo(history: History): History; // sans effet si future est vide
```

- `commit` vide `future`. Un document égal au présent n'ajoute rien.
- **Fusion** : deux enregistrements de suite qui portent la même `mergeKey` n'en font qu'un (le présent est remplacé, `past` ne grandit pas). L'interface s'en sert pour un geste continu, par exemple un curseur de gain.
- `past` garde au plus `HISTORY_LIMIT` documents ; le plus ancien est oublié.
- `new-document` et `replace-document` s'annulent comme les autres actions.

### 2.7 Règles d'état modifiées (D-041)

Elles remplacent les lignes correspondantes des parties 2.5 et 2.6 du contrat du lot L1.

| Règle                                                                    | Lot L1                                                             | Lot L2                                                                                                                                                                                                                 |
| ------------------------------------------------------------------------ | ------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| État `low`                                                               | Port `line` ou `digital` dont la crête est sous `lowPeakBelowDbfs` | La même condition, et le signal le plus fort du port a `amplified` vrai. Un signal est amplifié dès qu'il a traversé un chemin actif. La sortie d'une source, et l'entrée qu'elle alimente, ne sont donc jamais `low`. |
| Charge inférieure à `minLoadToSourceRatio` fois l'impédance de la source | Défaut `impedance`                                                 | Avertissement `loaded-source`, porté par la sortie et par les entrées du réseau                                                                                                                                        |
| Défaut `impedance`                                                       | Rapport sous `minLoadToSourceRatio`                                | Rapport sous `impedanceFaultRatio` (valeur à valider ; à 0, le défaut n'est jamais levé). Quand il est levé, l'avertissement ne l'est pas.                                                                             |
| Défaut `phantom-missing`                                                 | Sortie `phantom: 'required'` sans 48 V                             | La même condition, et le réseau de cette sortie contient au moins une entrée d'un autre appareil. Un appareil non relié ne signale rien ; il ne produit toujours aucun signal.                                         |

Les 50 cas de référence gardent leurs valeurs attendues. Un cas dont l'état ou le défaut attendu change par ces règles est listé par le testeur avant toute modification.

### 2.8 Sondes

```ts
interface ProbeReading {
  probe: string;
  cable: string;
  unit: 'dBu' | 'dBFS' | null;
  peak: number | null;
  mean: number | null;
  status: PortStatus;
  signals: SignalAtPort[]; // origine et trajet, comme sur un port
  faults: FaultCode[];
  warnings: WarningCode[];
  phantom: boolean;
}
function readProbes(document: ProjectDocument, state: InstallationState): ProbeReading[]; // dans l'ordre des sondes
```

Un câble est sans perte : ses deux bouts sont sur le même réseau. La lecture est celle du port de l'extrémité 0. Si le câble relie deux domaines (aucun signal ne passe, lot L1), la lecture est celle de l'extrémité qui porte un signal, sinon `absent`. Défauts et avertissements : réunion de ceux des deux ports, dans l'ordre des listes.

### 2.9 Session et protocole du Web Worker

```ts
interface Session {
  catalog: Catalog;
  history: History;
}

type EngineRequest =
  // lot L1, inchangés : 'ping', 'evaluate', 'check-connection'
  | {
      id: number;
      type: 'open-session';
      catalog: Catalog;
      document: ProjectDocument | null;
      plan: string;
    }
  | { id: number; type: 'dispatch'; action: Action; mergeKey?: string }
  | { id: number; type: 'undo' }
  | { id: number; type: 'redo' }
  | { id: number; type: 'list-cables'; a: PortRef; b: PortRef };

type EngineResponse =
  // lot L1, inchangés : 'pong', 'state', 'connection', 'error'
  | {
      id: number;
      type: 'session';
      document: ProjectDocument;
      state: InstallationState;
      probes: ProbeReading[];
      canUndo: boolean;
      canRedo: boolean;
      rejection: null | { code: ActionRejection; message: string };
    }
  | { id: number; type: 'cables'; choice: CableChoice };

function reduceSession(
  session: Session | null,
  request: EngineRequest,
): { session: Session | null; response: EngineResponse };
```

- `open-session` : avec `document: null`, ou avec un document invalide, la session s'ouvre sur un document neuf du plan `plan` ; dans le second cas, `rejection` dit pourquoi le document reçu a été écarté. L'historique repart de zéro.
- `dispatch` : action acceptée, `rejection: null` ; action refusée, le document et l'historique ne changent pas et `rejection` porte le motif.
- `dispatch`, `undo`, `redo` ou `list-cables` sans session ouverte : réponse `error`.
- Le catalogue ne voyage plus à chaque requête : il est donné une fois, à l'ouverture (clôt la remarque de D-032).
- `handleRequest` du lot L1 reste exporté pour les requêtes sans session.

### 2.10 Appareil en plusieurs parties

Un boîtier de scène et son multipaire forment un seul appareil en deux parties : le boîtier, sur scène, et l'éclaté, en régie. Chaque partie a sa position ; les chemins internes relient les ports d'une partie à ceux de l'autre, comme pour tout appareil. Un appareil sans `parts` a une seule partie, `main`.

---

## 3. Paquet `@labo-sono/content`

1. **Schémas** : `planSchema`, `projectDocumentSchema` (forme seule ; les invariants sont contrôlés par `validateDocument`, dans le moteur), ajouts à `equipmentSchema` (`parts`, `linkLengthM`) et à `cableSchema` (`lengthsM` : liste non vide, croissante, sans doublon). Tous conformes aux types du moteur à la compilation.
2. **`data/plans.json`** : un plan au lot L2, `small-venue` (« Petite salle »), avec une scène, une salle et une régie. Dimensions : valeurs à valider. Les plans des modules viennent au lot L6.
3. **`data/cables.json`** : `lengthsM` sur chaque câble ; câbles ajoutés pour le lot : enceinte speakON 2 points et 4 points, adaptateurs XLR vers jack (PRD, section 4), mini-jack vers RCA. Longueurs : valeurs à valider.
4. **`data/equipment.json`**, équipements ajoutés (D-041, réponse 2). Identifiants fixés ici ; valeurs dans `docs/lots/L2-hypotheses.md`, à valider avant l'écriture des données :

| Identifiant        | Équipement                                                                  | Famille       |
| ------------------ | --------------------------------------------------------------------------- | ------------- |
| `input-instrument` | Entrée instrument à haute impédance (provisoire, en attendant les consoles) | `console`     |
| `input-consumer`   | Entrée ligne grand public, RCA et mini-jack (provisoire)                    | `console`     |
| `computer`         | Ordinateur, sortie casque en mini-jack                                      | `source`      |
| `stagebox-analog`  | Boîtier de scène et multipaire analogiques, en deux parties                 | `transport`   |
| `splitter-active`  | Splitter actif                                                              | `transport`   |
| `amp-2ch`          | Amplificateur 2 canaux                                                      | `loudspeaker` |
| `speaker-passive`  | Enceinte passive                                                            | `loudspeaker` |
| `speaker-active`   | Enceinte active                                                             | `loudspeaker` |
| `monitor-passive`  | Retour de scène passif                                                      | `loudspeaker` |

Les familles sont celles de la liste `EQUIPMENT_FAMILIES` du moteur. Au lot L2, l'ampli et les enceintes ont des ports, des niveaux et un écrêtage ; la charge minimale, le SPL au point d'écoute et le mode pont viennent au lot L5.

5. **`data/engine-settings.json`** : `impedanceFaultRatio`, `maxAimDistanceM`, `gridM`, avec leur provenance.
6. **Règle D-012 resserrée (O-18)** : un rattachement nomme la grandeur visée dans la valeur de référence (`quantity`), et le schéma vérifie que le champ convient à cette grandeur : un niveau maximal ne se rattache pas à un niveau nominal.
7. **Exports** : `plans`, `planSchema`, `projectDocumentSchema`, `parseProjectDocument(json: unknown)` (résultat Zod), et `catalog` complété de `plans`.
8. **Notes** : comme au lot L1, les notes d'hypothèse sont écrites pour le Mémo (contrat L1, point 38).

---

## 4. Paquet `@labo-sono/app`

### 4.1 Ce qui disparaît et ce qui change

- Le banc d'essai du moteur est retiré (D-025) : `src/bench/`, `src/engine/benchProtocol.ts`, `src/worker/benchConversion.ts`, leurs accroches, leurs parcours et leurs captures. Les 50 cas restent prouvés par `packages/content/tests/reference-cases.test.ts`.
- **Client du Worker durci (O-17)** : une réponse vide, illisible ou d'identifiant inconnu ne laisse aucune requête en attente sans fin ; délai de garde de 10 s par requête ; une panne du Worker passe la barre d'état en erreur (`engine-status`, `data-state="error"`). Le client a des tests unitaires.
- **Mise à jour proposée (O-6)** : la PWA ne se recharge plus seule. Quand une nouvelle version est prête, un bandeau `update-available` propose « Mettre à jour maintenant » (`update-apply`) ou « Plus tard » (`update-dismiss`). Rien n'est rechargé sans clic.
- **Frontière** : une règle ESLint interdit à l'interface d'importer autre chose que des types depuis le moteur, hors de `src/worker/`.

### 4.2 Vue Plateau

Trois zones : la palette à gauche, le plan au centre, l'inspecteur à droite ; une barre d'outils au-dessus du plan. Tout tient dans 1280 × 720 sans défilement de page.

| Identifiant de test (`data-testid`)                 | Élément                                                                                         |
| --------------------------------------------------- | ----------------------------------------------------------------------------------------------- |
| `plateau`                                           | Conteneur de la vue                                                                             |
| `plateau-toolbar`                                   | Barre d'outils                                                                                  |
| `undo`, `redo`                                      | Boutons, désactivés quand il n'y a rien à annuler ou à rétablir                                 |
| `export-document`, `import-document`, `import-file` | Export, import, champ de fichier                                                                |
| `new-document`                                      | Nouveau plateau (demande confirmation si le plateau n'est pas vide)                             |
| `zoom-in`, `zoom-out`, `zoom-fit`                   | Zoom et cadrage                                                                                 |
| `palette`                                           | Palette                                                                                         |
| `palette-item-<def>`                                | Équipement du catalogue                                                                         |
| `palette-source-<profile>`                          | Source acoustique                                                                               |
| `plan`                                              | Élément SVG du plan ; attributs `data-plan` et `data-zoom`                                      |
| `zone-<id>`                                         | Zone du plan                                                                                    |
| `device-<id>-<part>`                                | Partie d'un appareil posé ; attributs `data-def`, `data-selected`                               |
| `port-<device>-<port>`                              | Port ; attributs `data-status`, `data-occupied`, `data-faults`, `data-warnings`                 |
| `source-<id>`                                       | Source acoustique posée ; attributs `data-profile`, `data-effort`                               |
| `aim-<microphone>`                                  | Trait de visée d'un micro vers sa source                                                        |
| `cable-<id>`                                        | Câble ; attributs `data-def`, `data-length`, `data-status`, `data-selected`                     |
| `cable-pending`                                     | Câble en cours de pose, qui suit le pointeur                                                    |
| `cable-chooser`                                     | Choix du câble ; `cable-option-<def>`, `cable-length-<mètres>`, `cable-confirm`, `cable-cancel` |
| `probe-<id>`                                        | Sonde ; `probe-<id>-peak`, `probe-<id>-mean`, `probe-<id>-status`, `probe-<id>-origin`          |
| `inspector`                                         | Inspecteur ; attribut `data-kind` : `none`, `device`, `cable`, `source`                         |
| `inspector-title`                                   | Nom de l'objet sélectionné                                                                      |
| `inspector-param-<param>`                           | Réglage d'un appareil                                                                           |
| `inspector-port-<port>`                             | État d'un port, en toutes lettres, avec son niveau                                              |
| `inspector-faults`                                  | Défauts et avertissements de l'objet, en phrases                                                |
| `inspector-aim-source`, `inspector-aim-distance`    | Source visée par un micro et distance                                                           |
| `inspector-effort`                                  | Niveau de jeu d'une source                                                                      |
| `inspector-cable-length`                            | Longueur d'un câble                                                                             |
| `inspector-add-probe`, `inspector-remove-probe`     | Sonde du câble sélectionné                                                                      |
| `inspector-delete`                                  | Suppression de l'objet sélectionné                                                              |
| `toast`                                             | Message de refus ; attribut `data-code` ; `role="status"`                                       |

### 4.3 Gestes (PRD, section 9)

- **Poser** : un clic sur un élément de la palette le pose au centre de la vue, en cascade ; glisser-déposer le pose à l'endroit lâché.
- **Déplacer** : glisser un appareil ou une source. Pendant le geste, l'interface montre un aperçu ; l'action part au lâcher. Un refus ramène l'objet à sa place et affiche le motif.
- **Câbler** : cliquer un port, puis le port de destination ; ou glisser d'un port à l'autre. Échap ou un clic dans le vide annule. Le choix du câble s'ouvre alors, avec le premier câble qui convient et sa longueur suggérée déjà choisis : Entrée ou « Poser le câble » valide. Si aucun câble ne convient, pas de choix : le motif s'affiche.
- **Sélectionner** : un clic sur un appareil, un câble ou une source ; l'inspecteur le décrit. Suppr le retire.
- **Viser** : micro sélectionné, l'inspecteur propose la source et la distance.
- **Sonder** : câble sélectionné, « Poser une sonde ». La sonde affiche le niveau crête et moyen avec l'unité, l'état en toutes lettres et l'origine du signal.
- **Zoomer et se déplacer** : molette ou pincement du trackpad ; barre d'espace enfoncée et glisser, ou glisser le fond.
- **Régler** : un curseur de l'inspecteur envoie ses valeurs avec une même clé de fusion, pour ne faire qu'une entrée dans l'historique.
- Tous les gestes passent par les événements de pointeur (Pointer Events).

### 4.4 Clavier

| Touche                                | Effet                                                                                         |
| ------------------------------------- | --------------------------------------------------------------------------------------------- |
| Ctrl + Z (Cmd + Z)                    | Annuler                                                                                       |
| Ctrl + Maj + Z, Ctrl + Y              | Rétablir                                                                                      |
| 1 à 5, hors d'un champ de saisie      | Changer de vue (clôt O-8)                                                                     |
| Tab, Maj + Tab                        | Parcourir la palette, la barre d'outils, les appareils, leurs ports, les câbles, l'inspecteur |
| Entrée ou Espace sur un port          | Commencer ou terminer un câble                                                                |
| Flèches sur un appareil ou une source | Déplacer d'un pas de grille                                                                   |
| Suppr ou Retour arrière               | Retirer l'objet sélectionné                                                                   |
| Échap                                 | Annuler le câble en cours, fermer le choix du câble, puis désélectionner                      |

### 4.5 Lecture de l'état

- Un port montre son état par une forme et un libellé accessible, pas par la seule couleur. Un port en défaut ou en avertissement porte une marque ; l'inspecteur donne la phrase du moteur.
- Un câble montre l'état du signal qu'il transporte par son tracé (plein, tirets, pointillés) et, sélectionné, par son libellé.
- Aucun appareil ne porte de marque, de logo ni de forme propre à un fabricant : des symboles génériques par famille.

### 4.6 Sauvegarde, export, import

- **Sauvegarde locale** : le document reçu du moteur est écrit dans le stockage du navigateur (clé `labo-sono:document`) après chaque action acceptée. À l'ouverture, il est relu, contrôlé par `parseProjectDocument`, puis donné à `open-session`. Un document illisible ou refusé est écarté, un plateau neuf s'ouvre, et un message le dit.
- **Export** : fichier `labo-sono-plateau.json`, le document tel quel, indenté.
- **Import** : choix d'un fichier ; contrôle de forme par `parseProjectDocument`, puis action `replace-document`. Un refus laisse le plateau en place et affiche le motif. Un import s'annule par Ctrl + Z.
- L'état de présentation (zoom, sélection) n'est ni sauvegardé dans le document, ni exporté.

### 4.7 Captures

Dans `docs/captures/L2/`, à 1280 × 720 et à 1920 × 1080 : plateau vide ; chaîne du critère câblée, thème clair et thème sombre ; choix du câble ouvert ; inspecteur d'un appareil en défaut ; sonde posée ; version locale avec la chaîne câblée.

---

## 5. Tests d'acceptation (testeur, avant le code)

1. **Moteur** : `applyAction` action par action (acceptation, refus, pureté, identifiants) ; règle de longueur ; `listCables` ; historique et fusion ; `reduceSession` ; règles d'état de D-041 ; sondes ; appareil en plusieurs parties ; déterminisme (même suite d'actions, même document, à l'octet près en JSON).
2. **Contenu** : schémas, plan, câbles et leurs longueurs, équipements ajoutés et leurs valeurs (d'après `docs/lots/L2-hypotheses.md`), règle D-012 resserrée, document de la chaîne du critère accepté par `validateDocument`.
3. **Parcours du critère** : la chaîne de D-041 câblée à la souris seule, sur le plan `small-venue`, à 1280 × 720 et à 1920 × 1080. À la fin : signal présent aux bornes des deux enceintes, aucun défaut. Le parcours compte les gestes : au plus 60 clics ou glisser. La durée humaine est mesurée par Hervé à la livraison.
4. **Parcours** : pose, déplacement, refus mécanique, erreur plausible visible, choix du câble, câble trop court, sonde, inspecteur, annuler et rétablir (boutons et clavier), fusion d'un curseur, sauvegarde relue après rechargement, export puis import, import d'un fichier invalide, navigation au clavier de bout en bout, mise à jour proposée, panne du Worker.
5. **Version locale** : pose, câblage, sauvegarde, export et import en `file://`, sans requête réseau.
6. **Captures** de la partie 4.7, reproductibles à l'octet.

---

## 6. Répartition et ordre

| Agent     | Fichiers                                                                                          |
| --------- | ------------------------------------------------------------------------------------------------- |
| testeur   | `packages/<paquet>/tests/**`, `packages/*/src/**/*.test.ts`, `packages/app/e2e/**`                |
| moteur    | `packages/engine/src/**` (hors tests)                                                             |
| contenu   | `packages/content/src/**`, `packages/content/data/**`, `packages/content/scripts/**` (hors tests) |
| interface | `packages/app/src/**` (hors tests), configuration de construction du paquet                       |
| relecteur | lecture seule                                                                                     |

Ordre : valeurs validées par Hervé ; testeur ; moteur et contenu en parallèle (le moteur publie `domain.ts` en premier) ; interface ; relecteur.
