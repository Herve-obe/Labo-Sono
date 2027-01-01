# Contrat du lot L2 (Plateau)

**Statut** : ferme depuis le 17/12/2026. Hervé a validé les valeurs de `docs/lots/L2-hypotheses.md` (D-042) ; elles sont reprises, champ par champ, dans la partie 7.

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
  lengthsM: number[]; // longueurs proposées, croissantes (partie 7.2)
}

// Ajout à Catalog
interface Catalog {
  // ...
  plans: PlanDef[];
}

// Ajouts à EngineSettings
interface EngineSettings {
  // ...
  impedanceFaultRatio: number; // sous ce rapport charge/source, défaut « impedance » (1, validé ; 0 : jamais)
  maxAimDistanceM: number; // distance maximale entre une source et le micro qui la vise (10 m, validé)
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
| Défaut `impedance`                                                       | Rapport sous `minLoadToSourceRatio`                                | Rapport sous `impedanceFaultRatio` (1 ; à 0, le défaut n'est jamais levé). Quand il est levé, l'avertissement ne l'est pas.                                                                                            |
| Défaut `phantom-missing`                                                 | Sortie `phantom: 'required'` sans 48 V                             | La même condition, et le réseau de cette sortie contient au moins une entrée d'un autre appareil. Un appareil non relié ne signale rien ; il ne produit toujours aucun signal.                                         |

Rappel sur le défaut `unbalanced-long` : depuis le lot L1 (contrat L1, partie 7, point 7), il ne concerne que les réseaux de nature `mic`, `line` ou `instrument`. Une liaison d'enceinte, même longue, ne le lève donc pas. Rien ne change au lot L2.

Un port de nature `speaker` suit les règles d'état du lot L1 : jamais `low`, `clipping` quand la crête atteint son `maxLevel`, pas d'avertissement `reduced-headroom`.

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
2. **`data/plans.json`** : un plan au lot L2, `small-venue` (« Petite salle »), avec une scène, une salle et une régie. Dimensions : partie 7.3. Les plans des modules viennent au lot L6.
3. **`data/cables.json`** : `lengthsM` sur chaque câble ; câbles ajoutés pour le lot : enceinte speakON 2 points et 4 points, adaptateurs XLR vers jack (PRD, section 4), mini-jack vers RCA. Identifiants et longueurs : partie 7.2.
4. **`data/equipment.json`**, équipements ajoutés (D-041, réponse 2). Identifiants fixés ici ; ports, réglages et valeurs dans la partie 7.1 :

| Identifiant        | Équipement                                                                  | Famille       |
| ------------------ | --------------------------------------------------------------------------- | ------------- |
| `input-instrument` | Entrée instrument à haute impédance (provisoire, en attendant les consoles) | `console`     |
| `input-consumer`   | Entrée ligne grand public, RCA et mini-jack (provisoire)                    | `console`     |
| `computer`         | Ordinateur, sortie casque en mini-jack                                      | `source`      |
| `stagebox-analog`  | Boîtier de scène et multipaire analogiques, en deux parties                 | `transport`   |
| `splitter-active`  | Splitter actif                                                              | `transport`   |
| `amp-2ch`          | Amplificateur 2 canaux                                                      | `loudspeaker` |
| `speaker-passive`  | Enceinte passive                                                            | `loudspeaker` |
| `monitor-passive`  | Retour de scène passif                                                      | `loudspeaker` |
| `speaker-active`   | Enceinte active                                                             | `loudspeaker` |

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
| `toast-close`                                       | Bouton « Fermer » du message de refus (9.3, point 19)                                           |
| `save-failed-note`                                  | Rappel affiché tant que `data-save` vaut `failed` (9.4, point 31)                               |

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

---

## 7. Données validées (D-042)

Valeurs validées par Hervé le 17/12/2026. Origine et fiabilité de chacune : `docs/lots/L2-hypotheses.md`. Toute valeur chiffrée est couverte par `assumptions` ou par `references` (D-036).

### 7.1 Équipements ajoutés

Dans `equipment.json`, à la suite des équipements du lot L1, dans cet ordre. Sauf mention, un port XLR d'entrée est femelle et un port XLR de sortie est mâle.

**`input-instrument`**, « Entrée instrument générique », famille `console`.

| Port  | Connecteur   | Sens | Nature       | Symétrique | Impédance | Niveaux                         | Divers                           |
| ----- | ------------ | ---- | ------------ | ---------- | --------- | ------------------------------- | -------------------------------- |
| `in`  | `jack635-ts` | in   | `instrument` | non        | 1 MΩ      | maximal +17 dBu                 | `accepts` : `instrument`, `line` |
| `out` | `xlr3`       | out  | `line`       | oui        | 100 Ω     | nominal +4 dBu, maximal +22 dBu |                                  |

Réglage `gain` et chemin actif `in` vers `out` : comme `input-line` du lot L1.

**`input-consumer`**, « Entrée ligne grand public générique », famille `console`.

| Port          | Connecteur   | Sens | Nature | Symétrique | Impédance | Niveaux                            |
| ------------- | ------------ | ---- | ------ | ---------- | --------- | ---------------------------------- |
| `in-rca`      | `rca`        | in   | `line` | non        | 10 kΩ     | nominal -10 dBV, maximal +11,2 dBu |
| `in-minijack` | `minijack35` | in   | `line` | non        | 10 kΩ     | nominal -10 dBV, maximal +11,2 dBu |
| `out`         | `xlr3`       | out  | `line` | oui        | 100 Ω     | nominal +4 dBu, maximal +22 dBu    |

Réglage `gain` comme `input-line`. Deux chemins actifs, `in-rca` vers `out` et `in-minijack` vers `out`, avec le même étage de gain. Si les deux entrées reçoivent un signal, le plus fort est retenu (D-033).

**`computer`**, « Ordinateur (sortie casque) », famille `source`.

| Port  | Connecteur   | Sens | Nature | Symétrique | Impédance |
| ----- | ------------ | ---- | ------ | ---------- | --------- |
| `out` | `minijack35` | out  | `line` | non        | 10 Ω      |

Réglage `volume` comme le smartphone. Générateur électrique de profil `computer`, ajouté à `source-profiles.json` : unité dBu, niveau moyen à vide de -26 (faible), -16 (moyen) et -6 (fort), facteur de crête de 10 dB.

**`stagebox-analog`**, « Boîtier de scène et multipaire 8/4 », famille `transport`, `linkLengthM` : 30.

| Partie | Libellé              | Ports                                                                                                                                                                      |
| ------ | -------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `box`  | « Boîtier de scène » | `box-send-1` à `box-send-8` (XLR femelles, in, `mic`, « Départ 1 » à « Départ 8 ») ; `box-return-a` à `box-return-d` (XLR mâles, out, `line`, « Retour A » à « Retour D ») |
| `fan`  | « Éclaté régie »     | `fan-send-1` à `fan-send-8` (XLR mâles, out, `mic`) ; `fan-return-a` à `fan-return-d` (XLR femelles, in, `line`)                                                           |

Tous les ports sont symétriques, sans impédance ni niveau déclarés. Douze chemins passifs transparents, sans étage : `box-send-n` vers `fan-send-n`, et `fan-return-x` vers `box-return-x`. Ordre des ports dans la description : les départs du boîtier, ses retours, puis les départs de l'éclaté, ses retours.

**`splitter-active`**, « Splitter actif », famille `transport`.

| Port              | Connecteur | Sens | Nature | Symétrique | Impédance | Niveaux         |
| ----------------- | ---------- | ---- | ------ | ---------- | --------- | --------------- |
| `in`              | `xlr3`     | in   | `mic`  | oui        | 2 kΩ      | maximal +21 dBu |
| `out-1` à `out-3` | `xlr3`     | out  | `mic`  | oui        | 50 Ω      | maximal +21 dBu |

Réglage `phantom` (« 48 V », booléen, faux par défaut), qui alimente le port `in`. Trois chemins actifs `in` vers `out-n`, chacun avec un étage de gain de 0 dB.

**`amp-2ch`**, « Amplificateur 2 canaux », famille `loudspeaker`.

| Port             | Connecteur    | Sens | Nature    | Symétrique | Impédance | Niveaux et puissance               |
| ---------------- | ------------- | ---- | --------- | ---------- | --------- | ---------------------------------- |
| `in-1`, `in-2`   | `xlr3`        | in   | `line`    | oui        | 20 kΩ     | maximal +22 dBu                    |
| `out-1`, `out-2` | `speakon-nl4` | out  | `speaker` | sans objet | 0,04 Ω    | maximal +38,2 dBu ; `powerW` : 500 |

Réglages `attenuation-1` et `attenuation-2` (« Atténuateur 1 », « Atténuateur 2 ») : nombre, de -40 à 0 dB, pas de 1, 0 par défaut. Deux chemins actifs, `in-n` vers `out-n` : un étage de gain réglé par l'atténuateur, puis un étage de gain fixe de 32 dB.

**`speaker-passive`**, « Enceinte passive », et **`monitor-passive`**, « Retour de scène passif », famille `loudspeaker`.

| Port | Connecteur    | Sens | Nature    | Impédance | Sensibilité          | Puissance      |
| ---- | ------------- | ---- | --------- | --------- | -------------------- | -------------- |
| `in` | `speakon-nl4` | in   | `speaker` | 8 Ω       | 96 dB SPL (1 W, 1 m) | `powerW` : 250 |

Ni réglage, ni chemin.

**`speaker-active`**, « Enceinte active », famille `loudspeaker`.

| Port   | Connecteur | Sens | Nature | Symétrique | Impédance  | Niveaux         |
| ------ | ---------- | ---- | ------ | ---------- | ---------- | --------------- |
| `in`   | `xlr3`     | in   | `line` | oui        | 10 kΩ      | maximal +22 dBu |
| `thru` | `xlr3`     | out  | `line` | oui        | sans objet | sans objet      |

Un chemin passif transparent, sans étage : `in` vers `thru`.

### 7.2 Câbles

Dans `cables.json`, dans cet ordre. Les six premiers existent ; seul `lengthsM` leur est ajouté.

| Identifiant         | Libellé                                  | Extrémité 0     | Extrémité 1   | Symétrique | Longueurs (m)                   |
| ------------------- | ---------------------------------------- | --------------- | ------------- | ---------- | ------------------------------- |
| `xlr3-mf`           | (inchangé)                               |                 |               |            | 1 ; 2,5 ; 5 ; 10 ; 15 ; 20 ; 30 |
| `jack635-ts`        | (inchangé)                               |                 |               |            | 1,5 ; 3 ; 6 ; 9                 |
| `jack635-trs`       | (inchangé)                               |                 |               |            | 1,5 ; 3 ; 6 ; 9                 |
| `minijack35`        | (inchangé)                               |                 |               |            | 0,6 ; 1,5 ; 3                   |
| `rca`               | (inchangé)                               |                 |               |            | 0,6 ; 1,5 ; 3 ; 6               |
| `usb-a-b`           | (inchangé)                               |                 |               |            | 1 ; 2 ; 3                       |
| `speakon-nl2`       | « Câble d'enceinte speakON 2 points »    | `speakon-nl2`   | `speakon-nl2` | non        | 1,5 ; 3 ; 5 ; 10 ; 15 ; 20      |
| `speakon-nl4`       | « Câble d'enceinte speakON 4 points »    | `speakon-nl4`   | `speakon-nl4` | non        | 5 ; 10 ; 15 ; 20                |
| `xlr3f-jack635-trs` | « Adaptateur XLR femelle vers jack TRS » | `xlr3`, femelle | `jack635-trs` | oui        | 1,5 ; 3 ; 6                     |
| `jack635-trs-xlr3m` | « Adaptateur jack TRS vers XLR mâle »    | `jack635-trs`   | `xlr3`, mâle  | oui        | 1,5 ; 3 ; 6                     |
| `minijack35-rca`    | « Câble mini-jack vers RCA »             | `minijack35`    | `rca`         | non        | 0,9 ; 1,5 ; 3 ; 6               |

### 7.3 Plan `small-venue`, « Petite salle »

Largeur 16 m, profondeur 12 m.

| Zone       | Libellé | Genre      | xM  | yM  | Largeur | Profondeur |
| ---------- | ------- | ---------- | --- | --- | ------- | ---------- |
| `stage`    | Scène   | `stage`    | 3   | 0   | 10      | 4          |
| `audience` | Salle   | `audience` | 0   | 4   | 16      | 8          |
| `control`  | Régie   | `control`  | 6,5 | 10  | 3       | 2          |

### 7.4 Réglages du moteur

`impedanceFaultRatio` : 1. `maxAimDistanceM` : 10. `gridM` : 0,25. `minLoadToSourceRatio` reste à 5 ; sa note dit maintenant qu'il s'agit du seuil de l'avertissement « source chargée ».

### 7.5 Valeurs attendues de la chaîne du critère

À 0,001 dB près, avec les valeurs du lot L1 et de la partie 7.1. Installation : voix chantée au niveau fort, visée à 0,05 m par `mic-dynamic-vocal`, relié à une `input-mic` de gain 29,6 dB ; guitare électrique passive au niveau moyen, `di-passive`, seconde `input-mic` de gain 36,4 dB ; chaque `input-mic` vers une entrée de `amp-2ch`, atténuateurs à 0 dB ; chaque sortie vers une `speaker-passive`.

Le testeur calcule les niveaux attendus dans ses tests à partir des formules du lot L1 (pont diviseur, gain) ; repères : la crête aux bornes de chaque enceinte vaut la crête en sortie de l'entrée micro, moins 0,043 dB (charge de 20 kΩ sur 100 Ω), plus 32 dB, moins 0,043 dB (charge de 8 Ω sur 0,04 Ω). Aucun défaut, aucun avertissement ; état `ok` sur les deux enceintes. Avec le gain de la première entrée porté à 33 dB, la sortie `out-1` de l'ampli est à l'état `clipping`.

### 7.6 Valeur par défaut de l'interface

Quand l'utilisateur choisit la source visée par un micro, l'inspecteur propose une distance de 0,10 m, qu'il peut changer. HYPOTHÈSE DE L'INTERFACE, à signaler dans le Mémo.

---

## 8. Précisions du 17/12/2026 (après l'écriture des tests du moteur et du contenu)

Le testeur a relevé dix-huit points que le contrat laissait ouverts. Ils sont tranchés ici ; en cas d'écart avec une partie précédente, cette partie l'emporte.

### 8.1 Moteur

1. **Entrée d'un chemin passif avec sa propre impédance.** Modifie la dernière phrase du point 35 du contrat du lot L1. Le port d'entrée d'un chemin passif peut déclarer une impédance : elle se met en parallèle avec la charge ramenée par le chemin. Sans impédance déclarée, rien ne change. Cas visé : l'enceinte active (10 kΩ, avec un renvoi en parallèle), et au lot L5 l'embase de renvoi d'une enceinte passive. Le schéma du contenu ne refuse plus ce cas.
2. **Compteur `seq`.** Un document neuf a `seq` à 0. `seq` est le dernier numéro attribué : il est supérieur ou égal au numéro de tout identifiant du document. Un identifiant qui ne suit pas la forme `d<n>`, `c<n>`, `s<n>`, `p<n>` (lettre selon le genre d'objet, n entier d'au moins 1, sans zéro de tête) rend le document invalide.
3. **Motif `invalid-document`**, ajouté à la fin de `ACTION_REJECTIONS`. `validateDocument` le rend pour : format ou version inattendus, position manquante ou sans objet, identifiant en double ou mal formé, `seq` trop bas. Les autres invariants gardent leur motif propre : `unknown-reference` (plan, modèle, port, câble, source ou profil introuvable), `out-of-plan`, `invalid-value` (réglage hors bornes ou du mauvais genre, distance de visée hors bornes, longueur de câble hors liste, niveau de jeu inconnu), `connector-mismatch`, `gender-mismatch`, `port-occupied`, `cable-too-short`, `link-too-short`, `not-a-microphone`. Ordre des contrôles : forme du document, références, valeurs, positions, branchements, longueurs ; le premier invariant rompu donne le motif.
4. **`add-device`.** `params` vaut `{}` : les valeurs par défaut de la description s'appliquent, comme au lot L1. La partie de rang k (à partir de 0) est posée à `at` décalé de k mètres vers la droite, puis ramenée à la grille, puis ramenée dans le plan si elle en sort. `at` lui-même hors du plan : `out-of-plan`.
5. **Positions.** Une position est d'abord ramenée à la grille (arrondi au plus proche multiple de `gridM`, la moitié vers le haut), puis contrôlée. Le plan inclut ses bords : 0 ≤ xM ≤ largeur, 0 ≤ yM ≤ profondeur.
6. **Références inconnues.** Partie, réglage, sonde, câble, source, appareil, modèle, plan introuvables : `unknown-reference`. `add-source` avec un profil qui n'est pas acoustique : `unknown-reference`.
7. **Longueur d'un câble.** `lengthM` doit figurer dans la liste `lengthsM` de son modèle, à la pose, au changement de longueur et dans un document importé ; sinon `invalid-value`.
8. **Messages.** Un message qui « nomme le câble » donne le libellé du modèle et la longueur, par exemple « Câble XLR 3 points de 5 m ». Les longueurs s'écrivent avec une virgule décimale. Aucun identifiant interne dans un message.
9. **Historique.** `commit` d'un document égal au présent rend l'historique reçu, sans changement. `undo` et `redo` remettent `mergeKey` à `null`. `future[0]` est le prochain document rétabli. Deux documents sont égaux quand leur écriture JSON est la même.
10. **`reduceSession`.** Les requêtes du lot L1 (`ping`, `evaluate`, `check-connection`) sont traitées comme par `handleRequest` et laissent la session telle quelle. `open-session` avec un plan inconnu : réponse `error`, session inchangée.
11. **`phantom-missing`.** « Une entrée d'un autre appareil » : tout port de sens `in` ou `bidir` d'un autre appareil, relié par des câbles à la sortie. L'entrée d'un splitter passif compte.
12. **`loaded-source`.** Même portée que le défaut `impedance` du lot L1 : réseau à une seule source ; la charge est la charge totale vue par la sortie, entrées passives comprises. Les avertissements d'un port suivent l'ordre de `WARNING_CODES`. Au rapport 1 exactement : avertissement, pas défaut. Au rapport 5 exactement : rien.
13. **`unbalanced-long`.** Règle du lot L1 inchangée (contrat L1, partie 7, point 7) : le défaut ne concerne que les réseaux de nature `mic`, `line` ou `instrument`. Un câble dont un bout est de nature `speaker` n'est pas jugé. La première rédaction de ce point, qui jugeait un câble mixte, est retirée : elle contredisait le lot L1.
14. **Sondes.** `phantom` est vrai si le 48 V est présent sur l'un des deux ports. Sans signal, `unit` est celle du port de l'extrémité 0 (elle peut être `null`), `peak` et `mean` sont `null`. Si les deux extrémités portent un signal, la lecture est celle de l'extrémité 0.

### 8.2 Contenu

15. **Règle D-012, grandeur visée (O-18).** Un rattachement vers une valeur chiffrée porte `quantity`, la clé (`key`) d'une grandeur de la valeur de référence. Chaque grandeur de `reference-values.json` peut porter `fields`, la liste des fins de chemin qu'elle admet (`nominalLevel`, `mean.medium`). Le schéma vérifie que la grandeur existe, que la valeur et l'unité du champ lui sont égales, et que le chemin du rattachement finit par l'une de ses `fields` ; une grandeur sans `fields` n'admet aucun rattachement chiffré. Un rattachement vers un champ sans nombre (`phantomSupplies.<rang>`) ne porte pas `quantity`. Données : `line-levels.professional` admet `nominalLevel` ; `line-levels.consumer` admet `nominalLevel` et `mean.medium`. Les rattachements du lot L1 reçoivent leur `quantity`. Le point 33 du contrat du lot L1 est modifié d'autant : un niveau maximal de +4 dBu ne se rattache plus à `line-levels`.
16. **Parties.** `parts`, quand il existe, compte au moins deux parties d'identifiants distincts ; chaque port de l'équipement appartient à une partie et une seule ; `linkLengthM` est alors obligatoire et strictement positif. Sans `parts`, `linkLengthM` est refusé. `linkLengthM` est une valeur chiffrée : elle est couverte par une hypothèse de chemin `linkLengthM`. Les ports de l'éclaté portent les mêmes libellés que ceux du boîtier (« Départ 1 », « Retour A »).
17. **Réglages et ordre.** Les trois réglages ajoutés ont la provenance `hypothese`. L'ordre des équipements est celui de la partie 7.1 (le tableau de la partie 3 est corrigé). Les atténuateurs de l'ampli ont l'unité `dB`. Dans le schéma du document, `seq` est un entier positif ou nul.
18. **Tests du lot L1 sur le catalogue.** Le catalogue passe à 29 équipements, 21 profils, 10 réglages, et gagne `plans` : les tests du lot L1 qui comptent ces éléments sont mis à jour par le testeur.

### 8.3 Deux tests ajoutés au moteur (O-18)

Le testeur ajoute un test pour chacun des deux cas restés sans preuve au lot L1 : l'alignement dans la conversion d'un niveau maximal écrit dans l'unité de l'autre domaine, et la polarité d'un chemin passif parcouru à rebours.

### 8.4 Précisions du 18/12/2026 (après l'alignement des tests)

19. **Règle D-012, portée du point 15.** Seules les deux grandeurs de `line-levels` reçoivent des `fields` au lot L2. Tout autre rattachement chiffré est refusé tant que sa grandeur n'en porte pas ; on en ajoutera quand une donnée réelle en aura besoin. Un rattachement vers `phantomSupplies.<rang>` qui porte `quantity` est refusé.
20. **Position non finie** (ni nombre fini) : `invalid-value`.
21. **Ordre des contrôles de `validateDocument`**, plus précis que le point 3 : (a) forme : format, version, `seq` entier positif ou nul, forme et unicité des identifiants, position manquante ou sans objet (`invalid-document`) ; (b) références : plan, modèles, ports, réglages, parties, sources, profils (un profil non acoustique compte comme introuvable), câbles des sondes (`unknown-reference`), puis micro visé sans capsule (`not-a-microphone`) ; (c) valeurs (`invalid-value`) ; (d) positions (`out-of-plan`) ; (e) branchements, dans l'ordre de `checkConnection` du lot L1 ; (f) longueurs : `link-too-short`, puis `cable-too-short`. Les tests ne combinent pas deux ruptures de la même étape.
22. **`open-session`.** Le plan n'est lu que s'il faut créer un document neuf. Avec un document valide, un plan inconnu est sans effet. Avec un document absent ou invalide et un plan inconnu : réponse `error`, aucune session.
23. **`undo` et `redo` sans effet** (passé ou futur vide) : l'historique est rendu tel quel, `mergeKey` comprise.
24. **Pose des parties.** Le décalage entre deux parties est de 1 m, ou de `linkLengthM` s'il est plus petit. La liaison se mesure entre chaque partie et la première ; au lot L2, aucun appareil n'a plus de deux parties.
25. **Entrée passive qui déclare son impédance.** Elle porte les défauts et les avertissements de son réseau comme toute autre entrée. Une impédance déclarée sur la sortie d'un chemin passif garde le traitement du lot L1.
26. **Parties.** Une partie qui cite un port inconnu, ou un port cité deux fois, est refusée par le schéma.

### 8.5 Précisions du 18/12/2026 (après la première relecture, D-045)

27. **Marge des seuils d'impédance.** Les deux seuils du point 12 se comparent avec une marge relative de 1e-9 (`IMPEDANCE_RATIO_MARGIN`), comme les longueurs se comparent avec `LENGTH_MARGIN_M` : défaut `impedance` si charge < seuil de défaut × impédance de source × (1 - 1e-9) ; avertissement `loaded-source` si charge < 5 × impédance de source × (1 - 1e-9). Une charge ramenée par un transformateur au rapport 1 exactement (100 Ω vus à travers un rapport de 3, 4, 5, 7, 10 ou 20) donne donc l'avertissement, jamais le défaut. C'est une marge d'arrondi du calcul, pas une valeur technique.
28. **Hypothèses d'un câble.** `CableDef` reçoit `assumptions?: Assumption[]`, de même forme que pour un équipement. Chaque câble de `cables.json` porte une hypothèse de chemin `lengthsM` : ses longueurs sont des longueurs courantes du commerce, choisies par le simulateur (D-042). Les câbles des cas de référence n'en portent pas : le champ est facultatif dans le type et dans le schéma, et un test du contenu vérifie sa présence sur chaque câble du catalogue.
29. **Liaison stéréo.** Tout port mini-jack ou RCA d'un équipement du catalogue porte une hypothèse (`assumptions`) : une liaison stéréo est traitée comme un seul signal par connecteur. Sont concernés `input-consumer`, `computer`, `line-player` et `smartphone`. Le chemin de l'hypothèse est le connecteur du port (`ports.<port>.connector`) : un chemin qui couvrirait le port entier contredirait le rattachement de son niveau nominal à une valeur de référence.
30. **Deux visées pour un même micro.** `validateDocument` refuse un document qui porte deux visées du même micro : `invalid-document`, à l'étape (a) du point 21 (unicité).
31. **Point 21, lecture.** Une position donnée pour une partie que le modèle n'a pas est une « position sans objet » : `invalid-document`, à l'étape (a). Le mot « parties » de l'étape (b) ne vise que les actions (`move-device` vers une partie inconnue : `unknown-reference`, point 6).
32. **Champ en trop dans un fichier.** Le format du fichier est exact : `parseProjectDocument` refuse une clé inconnue, au premier niveau comme aux suivants. La sauvegarde locale et l'import passent par lui (partie 4.6) : un fichier qui porte un champ en trop est donc refusé avec son motif, et le plateau en place est gardé. La tolérance de `validateDocument` (D-044 : il ignore un champ en trop et rend le document sans lui) n'est qu'une seconde barrière, atteinte seulement par un appel direct au moteur.
33. **`impedanceFaultRatio` nul.** Confirmé : 0 est admis et signifie « jamais de défaut » (parties 2.2 et 2.7) ; seule une valeur négative est refusée par le schéma.

---

## 9. Précisions pour l'interface (18/12/2026, après l'écriture des parcours)

Lectures fixées par le testeur dans ses parcours, confirmées ici, et points tranchés.

### 9.1 Attributs et genres des champs

1. **Choix du câble.** L'option et la longueur choisies portent `data-selected="true"`. Une longueur trop courte est désactivée. L'identifiant d'une longueur s'écrit avec un point décimal : `cable-length-2.5`.
2. **Champs de l'inspecteur.** `inspector-effort`, `inspector-aim-source` et `inspector-cable-length` sont des listes (`select`) ; leurs valeurs sont le niveau de jeu, l'identifiant de la source (ou une valeur vide pour « aucune »), et la longueur écrite par `String(lengthM)`. `inspector-aim-distance` est un champ numérique, en mètres. Un réglage numérique est un champ `number` ou `range`, un booléen une case à cocher, une énumération une liste.
3. **`data-faults` et `data-warnings`** : les codes, séparés par une espace ; chaîne vide quand il n'y en a pas.
4. **`data-zoom`** : proportionnel au nombre de pixels par mètre. L'élément `plan` est le cadre de vue.
5. **Nouveau plateau.** Pas de boîte de dialogue du navigateur : un premier clic arme le bouton, dont le texte contient alors « Confirmer » ; un second clic vide le plateau ; Échap ou un clic ailleurs désarme.
6. **Noms accessibles.** Celui d'un port donne le libellé du catalogue, l'état en un mot, et « défaut » ou « avertissement » s'il en porte ; celui d'un câble donne son état.
7. **`view-plateau`** (lot L0) reste, à côté de `plateau`.

### 9.2 Points tranchés

8. **Aucune longueur ne convient.** Si des câbles conviennent aux deux embases mais qu'aucune longueur ne couvre la distance (toutes les options ont `suggestedLengthM` à `null`), le choix du câble ne s'ouvre pas : l'interface affiche le message de refus avec `data-code="cable-too-short"`.
9. **Sauvegarde locale.** Elle suit le document présent : elle est réécrite après chaque réponse de session, annuler et rétablir compris. Une sauvegarde vide (aucun texte) vaut absence de sauvegarde, sans message.
10. **Client du Worker.** Une réponse vide, illisible ou d'identifiant inconnu est ignorée : elle ne rejette aucune requête et ne met pas la barre d'état en erreur. Une requête sans réponse est rejetée au bout de 10 s ; la réponse qui arriverait ensuite est ignorée ; le client reste utilisable. Une panne du Worker (événement d'erreur) rejette toutes les requêtes en attente et passe la barre d'état en erreur : le client expose pour cela un écouteur de panne. Le client obtient son Worker par `spawnEngineWorker()` de `./spawnWorker`.
11. **Refus venus du moteur.** Distance de visée hors bornes, déplacement au clavier hors du plan : le message du moteur s'affiche, avec son code.
12. **Ordre de tabulation** : palette, barre d'outils, plan, inspecteur.

### 9.3 Précisions du 01/01/2027 (après la seconde relecture, D-047)

Ces points complètent les parties 4 et 9. En cas de désaccord avec un texte antérieur, c'est ce qui suit qui vaut.

13. **Sauvegarde locale dans IndexedDB** (PRD, section 10). Le document n'est plus écrit sous la clé `labo-sono:document` du stockage simple (partie 4.6), mais dans la base IndexedDB `labo-sono` (version 1), magasin d'objets `state`, clé `document`. La valeur est le texte `JSON.stringify(document)`. Le reste de 4.6 et de 9.2.9 tient : écriture après chaque réponse de session, relecture à l'ouverture par `parseProjectDocument` puis `open-session`, texte vide ou clé absente sans message, document illisible ou refusé écarté avec un message. La préférence de thème reste où le lot L0 l'a mise.
14. **État de la sauvegarde.** Le conteneur `plateau` porte `data-save` : `pending` tant que le document présent n'est pas écrit, `saved` quand il l'est, `failed` si la base ne s'ouvre pas ou si une écriture échoue. Un échec affiche une fois le message `toast` de code `storage-unavailable`, qui invite à exporter le plateau pour le garder. Le plateau reste utilisable.
15. **Bandeau de mise à jour.** Il n'écrit « Ton plateau est sauvegardé » que si `data-save` vaut `saved`. Sinon il invite à exporter le plateau avant de mettre à jour.
16. **Import borné.** Un fichier de plus de 1 000 000 octets (1 Mo) est refusé sans être lu, avec le code `invalid-document`. HYPOTHÈSE DE L'INTERFACE. `import-document` est inactif tant que la session n'est pas ouverte. Un refus de forme passe par la même file que les réponses du moteur : une réponse plus ancienne encore en attente ne l'efface pas.
17. **Délai de garde dépassé.** Le client ne change pas (9.2.10). La vue, elle, traite une requête rejetée par le délai de garde comme une panne du moteur : barre d'état en erreur jusqu'au rechargement de la page, Worker arrêté, requêtes en file rejetées sans attendre leur propre délai, plus aucune action envoyée, message qui invite à recharger la page. La sauvegarde garde le dernier document accepté.
18. **Réponse `error` du moteur.** Elle s'affiche comme un refus, avec le code `engine-error`. La barre d'état reste « prêt ».
19. **Message de refus.** Il occupe un bandeau sous le plan. Il reste jusqu'à la prochaine action acceptée, jusqu'à Échap, ou jusqu'au clic sur « Fermer » (`toast-close`).
20. **Champ numérique.** Une valeur tapée au clavier n'est envoyée qu'à la validation : Entrée ou sortie du champ. Les flèches haut et bas et les boutons du champ envoient à chaque pas. Un curseur envoie pendant le geste. La clé de fusion est renouvelée à chaque prise de focus et à chaque appui du pointeur sur un curseur : deux gestes distincts font deux entrées dans l'historique. Un refus du moteur à la validation s'affiche (9.2.11).
21. **Choix du câble.** C'est un dialogue modal : à l'ouverture le focus va sur `cable-confirm` ; Tab et Maj + Tab restent dans le dialogue ; à la fermeture le focus revient là où il était. Entrée agit sur le bouton qui a le focus (option, longueur, « Poser le câble », « Annuler »). Il n'y a pas d'écoute globale de la touche Entrée. Échap ferme.
22. **Inspecteur, ligne d'un port.** `inspector-port-<port>` porte `data-faults` et `data-warnings`, comme le port du plan. Quand le port porte un défaut ou un avertissement, la ligne montre la même marque que le plan et le mot « défaut » ou « avertissement », à côté de l'état du signal et du niveau. Dans `inspector-faults`, chaque phrase est précédée du libellé du port concerné.
23. **Noms accessibles** (complète 9.1.6). Celui d'un port donne, dans cet ordre : le libellé du port, le libellé de l'appareil, l'état en un mot, « occupé » ou « libre », puis « défaut » ou « avertissement » s'il en porte.
24. **Clavier dans le plan.** Ordre de tabulation : chaque appareil suivi de ses ports, puis les sources, puis les câbles. Entrée et Espace sélectionnent un appareil, une source ou un câble qui a le focus.
25. **Boutons.** L'action principale d'un dialogue (« Poser le câble », « Mettre à jour maintenant ») et l'état armé de « Nouveau plateau » se distinguent d'un bouton ordinaire par leur fond, en plus de leur texte.
26. **Contraste des câbles.** Le trait d'un câble a un contraste d'au moins 3 pour 1 avec le fond de chaque zone du plan, pour chaque état et dans les deux thèmes. On y arrive avec les jetons existants, sans changer la palette.
27. **Frontière avec le moteur** (remplace la dernière ligne de 4.1). Hors de `src/worker/`, l'interface n'importe du moteur que des types et des constantes (identifiants en majuscules). La règle ESLint refuse aussi l'import dynamique du moteur, un chemin relatif vers `packages/engine`, et l'import d'un module de `src/worker/` ailleurs que par le point d'entrée du Worker.
28. **Valeurs de l'interface.** Le seuil de glisser est une seule constante partagée ; elle et le délai de révocation de l'adresse d'export sont marqués HYPOTHÈSE DE L'INTERFACE.
29. **Choix de l'interface acceptés tels quels** : l'objet posé est sélectionné ; « Nouveau plateau » ne fait rien sur un plateau neuf et agit sans confirmation sur un plateau vide dont le compteur a avancé ; les déplacements aux flèches ne sont pas fusionnés dans l'historique ; les touches 1 à 5 de la rangée de chiffres changent de vue sans Maj, quelle que soit la disposition du clavier ; tant que le moteur n'a pas répondu sur deux ports désignés, un nouveau clic ou un nouveau glisser sur un port est ignoré ; les sondes se lisent dans un panneau sous l'inspecteur, avec un repère numéroté sur le câble.

### 9.4 Précisions après la relecture finale (D-048)

Ces points complètent la partie 9.3. En cas de désaccord avec un texte antérieur, c'est ce qui suit qui vaut.

30. **État `failed`** (retouche le point 14). Après un échec, `data-save` reste `failed` jusqu'à ce qu'une écriture aboutisse : il ne repasse pas par `pending` entre deux essais. Une écriture réussie le remet à `saved`. Après une lecture en échec à l'ouverture, rien n'est écrit avant la première action acceptée : le plateau neuf ne recouvre pas une sauvegarde que l'on n'a pas pu lire.
31. **Rappel de sauvegarde.** Tant que `data-save` vaut `failed`, le bandeau sous le plan affiche le rappel `save-failed-note`, qui invite à exporter le plateau. Il disparaît quand `data-save` revient à `saved`.
32. **Bandeau de mise à jour** (complète le point 15). Trois textes, selon `data-save` : « Ton plateau est sauvegardé » pour `saved` ; une invitation à exporter avant de mettre à jour pour `pending` et pour `failed`. Tant que la session n'est pas ouverte, le bandeau ne dit rien du plateau.
33. **Annuler pendant une saisie.** Dans un champ numérique dont la valeur tapée n'est pas validée, le raccourci d'annulation abandonne la saisie, comme Échap : le champ reprend la valeur du document, et aucune annulation n'est envoyée au moteur. Le raccourci de rétablissement ne fait alors rien. Sans saisie en cours, les deux raccourcis agissent comme ailleurs.
34. **Touche maintenue.** La répétition d'une touche Entrée ou Espace maintenue est ignorée dans le plan et dans le choix du câble : un appui fait une action.
35. **Frontière avec le moteur** (complète le point 27). La règle ESLint traite un gabarit de chaîne sans expression comme une chaîne, et refuse tout import dynamique dont l'argument n'est pas une chaîne littérale.
36. **Choix de l'interface acceptés tels quels** (complète le point 29) : un câble est dessiné par une bande à la couleur de son état et un trait d'axe par-dessus, avec les mêmes tirets ; les câbles sont dessinés après les sources, masqués sous les appareils, les ports et les sources ; un voile assombrit le reste de la page sous le choix du câble ; Échap retire le message de refus et fait, dans le même appui, son action de la partie 4.4 ; les raccourcis sont coupés tant que le choix du câble est ouvert ; toute requête rompue qui n'est pas une réponse `error` est traitée comme une panne du moteur (point 17) ; deux validations pendant une même prise de focus partagent la clé de fusion ; un changement du champ qui ne vient pas d'une frappe (flèches, boutons du champ) est envoyé aussitôt ; le seuil de glisser vaut 4 pixels dans le plan comme dans la palette.
