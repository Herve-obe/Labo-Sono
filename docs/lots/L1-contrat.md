# Contrat du lot L1 (moteur de signal)

**Statut : ferme depuis le 14/12/2026.** Hervé a validé les 50 cas (`L1-cas-de-reference.md`) et répondu aux sept questions de `L1-hypotheses.md` (D-028). Les valeurs qui en viennent sont marquées « réponse A » à « réponse G ».

Fixé par le chef de projet. Le testeur écrit ses tests contre ce contrat ; les agents moteur, contenu et interface l'implémentent. Si un point est irréalisable ou ambigu, on le signale au chef de projet au lieu de s'en écarter.

Dépôt : `/home/user/Labo-Sono`, branche `lot/L1-moteur`. Lire `CLAUDE.md` d'abord. Personne n'ajoute de dépendance. Le contrat du lot L0 reste valable pour tout ce que ce document ne modifie pas.

Contenu du lot (PRD, section 11) : « Graphe, ports typés, câbles, propagation des niveaux, défauts électriques ». Critère d'acceptation : « 50 cas calculés à la main retrouvés à 0,1 dB près ».

Hors lot : moteur de mixage et sommation de signaux (L3), synchronisation numérique (L4), charge des amplis, SPL au point d'écoute, larsen (L5), exigences et correction (L6).

---

## 1. Modèle

### 1.1 Trois objets

| Objet        | Rôle                                                                                      | Qui l'écrit                      |
| ------------ | ----------------------------------------------------------------------------------------- | -------------------------------- |
| Catalogue    | Descriptions : équipements, câbles, profils de source, réglages du moteur                 | paquet `content` (fichiers JSON) |
| Installation | Ce que l'utilisateur a posé et réglé : appareils, câbles, sources acoustiques, placements | l'interface (état saisi)         |
| État calculé | Ce que le moteur en déduit, port par port                                                 | le moteur, lui seul              |

Le moteur est **sans mémoire** : chaque appel reçoit le catalogue et l'installation, et renvoie un résultat. Mêmes entrées, même sortie, au bit près. L'interface garde l'installation et n'écrit jamais l'état calculé.

### 1.2 Réseaux analogiques

- Un **réseau** est l'ensemble des ports reliés entre eux par des câbles et par des chemins internes passifs.
- Chaque **sortie active** (et chaque générateur) est une source de tension à vide en série avec l'impédance de son port (`impedanceOhm`).
- Chaque **entrée active** est une charge égale à l'impédance de son port.
- Un **transformateur idéal** de rapport n:1 divise la tension par n ; vue du primaire, une impédance du secondaire est multipliée par n².
- Avec une seule source : niveau sur le réseau = niveau à vide + 20 log(Zc / (Zs + Zc)), où Zc est la mise en parallèle de toutes les charges, ramenées du bon côté des transformateurs (D-023).
- Avec plusieurs sources : chaque source débite dans les charges et dans l'impédance des autres sources (théorème de Millman). Le moteur calcule le niveau de chaque signal et signale le défaut `outputs-in-parallel`.
- Un port sans rien de branché porte son niveau à vide.
- Câbles et multipaires : sans perte (PRD, section 4).
- Un réseau passif en boucle ne doit ni bloquer ni faire planter le moteur ; son résultat doit rester déterministe.

### 1.3 Numérique

- Conversion : le niveau numérique (dBFS) qui correspond à un niveau analogique (dBu) s'obtient en lui retranchant `alignmentDbuAt0Dbfs` (18 dB : -18 dBFS correspond à 0 dBu, EBU R 68, PRD). Au-delà de 0 dBFS, le niveau est borné à 0 dBFS et le port est en saturation.
- **Rédaction (D-029)** : un niveau analogique et un niveau numérique ne sont pas égaux. Dans l'interface, les messages du moteur, les données et la documentation, on écrit « correspond à », jamais « = », entre dBu et dBFS.
- Une liaison numérique transporte le niveau en dBFS sans le modifier. Pas de calcul d'impédance en numérique ni en réseau. La synchronisation est au lot L4.

### 1.4 Simplifications assumées (marquées « HYPOTHÈSE DU SIMULATEUR » dans le code)

- Une liaison entre un port symétrique et un port asymétrique ne change pas le niveau.
- Avant le lot L3, les signaux ne sont pas additionnés : le niveau d'un port qui reçoit plusieurs signaux est celui du plus fort.
- Un micro capte une seule source acoustique.

---

## 2. Paquet `@labo-sono/engine`

TypeScript pur : ni DOM, ni dépendance, ni `Math.random`, ni `Date`. Tout passe par `packages/engine/src/index.ts`.

### 2.1 Listes de constantes ajoutées ou étendues (`domain.ts`)

```ts
// CONNECTORS : trois valeurs ajoutées À LA FIN (D-024), l'ordre existant ne change pas.
// ..., 'multipin', 'usb-a', 'usb-b', 'usb-c'

export const PORT_STATUSES = ['absent', 'ok', 'low', 'clipping', 'cut'] as const; // PRD, section 6
export const FAULT_CODES = [
  'level-mismatch', // niveau inadapté
  'impedance', // impédance
  'phantom-missing', // 48 V absent
  'phantom-danger', // 48 V dangereux
  'unbalanced-long', // asymétrie sur une grande longueur
  'polarity-inverted', // polarité inversée
  'outputs-in-parallel', // deux sorties en parallèle (PRD, section 4)
] as const;
export const WARNING_CODES = ['reduced-headroom'] as const; // réponse B
export const EFFORTS = ['low', 'medium', 'high'] as const; // faible, moyen, fort (D-021)
export const PHANTOM_NEEDS = ['required', 'tolerated', 'danger'] as const;
export const SOURCE_KINDS = ['acoustic', 'electric'] as const;
export const COUPLINGS = ['passive', 'active'] as const;
```

Chaque liste a son type dérivé (`PortStatus`, `FaultCode`, `WarningCode`, `Effort`, `PhantomNeed`, `SourceKind`, `Coupling`).

Constantes de définition (PRD, section 6) : `V_REF_DBU = 0.775`, `V_REF_DBV = 1`, `SPL_AT_1_PA = 94`.

### 2.2 Descriptions (catalogue)

```ts
// Ajouts à PortDef (tous facultatifs)
interface PortDef {
  // ... champs du lot L0 ...
  phantom?: PhantomNeed; // sur une sortie : besoin de 48 V ('tolerated' par défaut)
}

// Référence à un paramètre de l'équipement.
type ParamRef = { param: string };

// Étage d'un chemin interne, dans l'ordre du signal.
type Stage =
  | { kind: 'gain'; db: number | ParamRef } // gain fixe, ou lu dans un paramètre numérique
  | { kind: 'pad'; db: number; when: ParamRef } // atténuation quand le paramètre booléen est vrai
  | { kind: 'polarity'; when?: ParamRef } // inversion, toujours ou quand le paramètre est vrai
  | { kind: 'mute'; when: ParamRef } // coupure quand le paramètre est vrai
  | { kind: 'transformer'; ratio: number } // n:1, chemin passif seulement
  | { kind: 'adc' } // analogique vers numérique
  | { kind: 'dac' }; // numérique vers analogique

// Chemin interne d'un équipement, d'un port d'entrée à un port de sortie.
interface InternalPath {
  from: string; // id du port d'entrée
  to: string; // id du port de sortie
  coupling: Coupling; // 'passive' : fil ou transformateur ; 'active' : étage électronique
  transparent?: boolean; // passif seulement : le chemin ne change pas la nature du signal (fil, multipaire, splitter)
  stages: Stage[];
}

// Générateur : port qui produit un signal.
type GeneratorDef =
  | { kind: 'capsule'; port: string; maxSplDb?: number } // micro : niveau acoustique × sensibilité du port
  | { kind: 'electric'; port: string; profile: string; effortParam: string }; // source électrique

// Alimentation fantôme fournie par un équipement sur certains de ses ports d'entrée.
interface PhantomSupply {
  ports: string[];
  when: ParamRef; // paramètre booléen (48 V global ou par voie)
}

// EquipmentDef : trois champs ajoutés, tous obligatoires (tableaux vides admis).
interface EquipmentDef {
  // ... champs du lot L0, dont `behavior` (gardé comme clé descriptive, non lu par le moteur au lot L1) ...
  paths: InternalPath[];
  generators: GeneratorDef[];
  phantomSupplies: PhantomSupply[];
}

// CableDef : un champ ajouté.
interface CableDef {
  // ... champs du lot L0 ...
  invertsPolarity?: boolean; // câble croisé (points 2 et 3 inversés)
}

// Profil de niveau d'une source (D-021) : trois plages de niveau moyen et un facteur de crête.
interface SourceProfile {
  id: string;
  label: string; // français
  kind: SourceKind;
  unit: 'dB SPL' | 'dBu' | 'dBV'; // 'dB SPL' à 1 m pour une source acoustique ; niveau à vide sinon
  mean: Record<Effort, number>;
  crestDb: number;
  assumptions: Assumption[];
}

// Réglages du moteur. Valeurs dans le paquet de contenu, avec leur provenance.
interface EngineSettings {
  alignmentDbuAt0Dbfs: number; // 18 (PRD, EBU R 68)
  targetPeakDbfs: { min: number; max: number }; // -18 et -6 (PRD)
  targetPeakDbu: { min: number; max: number }; // 0 et +9 (réponse A : niveau maximal permis de l'ITU-R BS.645)
  lowPeakBelowDbfs: number; // -18, soit 0 dBu par l'alignement (réponse C)
  unbalancedMaxLengthM: number; // 6 (réponse E)
  minLoadToSourceRatio: number; // 5 (réponse F)
  minDistanceM: number; // 0,05 (réponse G)
}

interface Catalog {
  equipment: EquipmentDef[];
  cables: CableDef[];
  sourceProfiles: SourceProfile[];
  settings: EngineSettings;
}
```

Sémantique d'un chemin **actif** : le port d'entrée charge le réseau amont de son impédance ; le signal traverse les étages ; le port de sortie est une source dont le niveau à vide est le résultat, en série avec son impédance. Un port de sortie `phantom: 'required'` ne produit rien tant qu'il ne reçoit pas le 48 V (micro statique, DI active).

Écrêtage analogique : quand la crête dépasse le `maxLevel` d'un port, elle y est bornée et le port est en saturation (entrées et sorties ligne des appareils professionnels génériques : +22 dBu, réponse D, marqué comme hypothèse). Un port sans `maxLevel` n'écrête pas.

### 2.3 Installation

```ts
interface PortRef {
  device: string; // id de l'appareil dans l'installation
  port: string; // id du port dans sa description
}
interface DeviceInstance {
  id: string;
  def: string; // id de l'équipement dans le catalogue
  params: Record<string, boolean | number | string>; // un paramètre absent prend sa valeur par défaut
}
interface CableInstance {
  id: string;
  def: string; // id du câble dans le catalogue
  lengthM: number;
  ends: [PortRef, PortRef]; // ends[i] reçoit l'extrémité i de la description du câble
}
interface AcousticSource {
  id: string;
  profile: string; // id d'un profil acoustique
  effort: Effort;
}
interface Placement {
  source: string; // id d'une source acoustique
  microphone: string; // id d'un appareil qui a un générateur 'capsule'
  distanceM: number; // bornée par le bas à settings.minDistanceM
}
interface Installation {
  devices: DeviceInstance[];
  cables: CableInstance[];
  acousticSources: AcousticSource[];
  placements: Placement[];
}
```

### 2.4 État calculé

```ts
interface SignalAtPort {
  origin: string; // id de la source acoustique, ou de l'appareil qui porte le générateur électrique
  path: PortRef[]; // ports traversés, de la source jusqu'à ce port
  peak: number; // dans l'unité du port
  mean: number;
  polarityInverted: boolean; // nombre impair d'inversions depuis la source
  clipped: boolean; // le signal a été écrêté en amont ou ici
}
interface PortState {
  device: string;
  port: string;
  unit: 'dBu' | 'dBFS' | null; // null : port sans niveau audio (réseau, horloge, alimentation)
  signals: SignalAtPort[]; // triés par origine
  peak: number | null; // signal le plus fort ; null si aucun
  mean: number | null;
  status: PortStatus;
  faults: FaultCode[]; // dans l'ordre de FAULT_CODES
  warnings: WarningCode[];
  phantom: boolean; // le 48 V est présent sur ce port
  loadOhm: number | null; // sortie analogique : charge totale vue par le port ; null si rien n'est branché
}
interface FaultReport {
  code: FaultCode;
  ports: PortRef[];
  message: string; // français, une phrase, sans nom de marque
}
interface InstallationState {
  ports: PortState[]; // tous les ports, dans l'ordre des appareils de l'installation puis des ports de la description
  faults: FaultReport[]; // dans l'ordre de FAULT_CODES, puis des ports
}
```

Le moteur n'arrondit pas : l'arrondi est une affaire d'affichage.

### 2.5 Règles des états (PRD, section 6)

| État       | Règle                                                                                                                                                                                                                                           |
| ---------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `absent`   | Aucun signal n'arrive au port.                                                                                                                                                                                                                  |
| `cut`      | Un signal existe en amont, mais un étage `mute` actif le coupe avant ce port.                                                                                                                                                                   |
| `clipping` | La crête atteint la limite du port : 0 dBFS en numérique, `maxLevel` en analogique, `maxSplDb` pour une capsule.                                                                                                                                |
| `low`      | Port de nature `line` ou `digital` dont la crête, exprimée en dBFS par l'alignement, est sous `lowPeakBelowDbfs`. Les ports `mic` et `instrument` ne sont jamais `low` (réponse C).                                                             |
| `ok`       | Tous les autres cas. Avertissement `reduced-headroom` si la crête dépasse le haut de la fenêtre cible sans écrêter : `targetPeakDbfs.max` sur un port numérique, `targetPeakDbu.max` sur un port analogique de nature `line` (réponses A et B). |

Priorité quand plusieurs règles s'appliquent : `cut`, puis `clipping`, puis `low`.

### 2.6 Règles des défauts

| Code                  | Règle                                                                                                                                                                                                                                              |
| --------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `level-mismatch`      | Sur une entrée active analogique : la nature du signal qui l'alimente (celle de la sortie non transparente la plus proche en amont) diffère de la nature du port. Exemples : sortie ligne dans une entrée micro, instrument dans une entrée ligne. |
| `impedance`           | Réseau à une seule source : charge totale inférieure à `minLoadToSourceRatio` fois l'impédance de la source. Porté par la sortie et par les entrées du réseau.                                                                                     |
| `phantom-missing`     | Sortie `phantom: 'required'` qui ne reçoit pas le 48 V. Elle ne produit aucun signal.                                                                                                                                                              |
| `phantom-danger`      | Sortie `phantom: 'danger'` qui reçoit le 48 V.                                                                                                                                                                                                     |
| `unbalanced-long`     | Câble d'un réseau analogique plus long que `unbalancedMaxLengthM`, quand le câble ou l'un des deux ports reliés est asymétrique. Porté par les deux ports.                                                                                         |
| `polarity-inverted`   | Port dont le signal le plus fort a `polarityInverted` vrai.                                                                                                                                                                                        |
| `outputs-in-parallel` | Réseau analogique qui contient au moins deux sorties actives ou générateurs. Porté par tous les ports du réseau.                                                                                                                                   |

Alimentation fantôme : elle part des ports listés par un `PhantomSupply` actif, suit les câbles symétriques dont les deux extrémités sont des XLR 3 points et les chemins passifs transparents, et s'arrête aux transformateurs et aux chemins actifs.

### 2.7 Règle de branchement (PRD, section 4)

Le moteur refuse ce qui est mécaniquement impossible et accepte tout le reste, quel que soit le sens des ports.

Une extrémité de câble entre dans un port si le port est libre, si les genres sont opposés (ou absents) et si les connecteurs sont compatibles : identiques, ou l'une des paires suivantes (fiche du câble, embase du port).

| Fiche du câble | Embase du port | Admis | Motif                                                   |
| -------------- | -------------- | ----- | ------------------------------------------------------- |
| `jack635-ts`   | `jack635-trs`  | oui   | même diamètre ; la liaison devient asymétrique          |
| `jack635-trs`  | `jack635-ts`   | oui   | même diamètre ; la liaison devient asymétrique          |
| `speakon-nl2`  | `speakon-nl4`  | oui   | la fiche 2 points entre dans l'embase 4 points          |
| `speakon-nl4`  | `speakon-nl2`  | non   | la fiche 4 points n'entre pas dans l'embase 2 points    |
| `rj45`         | `ethercon`     | oui   | la fiche nue entre dans l'embase renforcée              |
| `ethercon`     | `rj45`         | non   | la coque de la fiche n'entre pas dans une embase simple |

Cette matrice a été présentée à Hervé le 10/12/2026 (simplifications de `L1-hypotheses.md`) et n'a pas reçu d'objection.

### 2.8 Fonctions exportées

```ts
// Conversions (définitions du PRD)
function voltsToDbu(volts: number): number;
function dbuToVolts(dbu: number): number;
function voltsToDbv(volts: number): number;
function dbvToVolts(dbv: number): number;
function dbvToDbu(dbv: number): number;
function dbuToDbv(dbu: number): number;
function dbuToDbfs(dbu: number, alignmentDbuAt0Dbfs: number): number; // sans bornage
function dbfsToDbu(dbfs: number, alignmentDbuAt0Dbfs: number): number;
function splToPascal(splDb: number): number;
function pascalToSpl(pascal: number): number;
function dividerLossDb(sourceOhm: number, loadOhm: number): number; // 20 log(Zc / (Zs + Zc))
function parallelOhm(...impedances: number[]): number;
function distanceGainDb(distanceM: number, minDistanceM: number): number; // -20 log(max(d, min) / 1 m)

// Branchement
type ConnectionCheck = { ok: true } | { ok: false; reason: ConnectionRefusal; message: string };
const CONNECTION_REFUSALS = [
  'unknown-reference',
  'port-occupied',
  'connector-mismatch',
  'gender-mismatch',
] as const;
function checkConnection(
  catalog: Catalog,
  installation: Installation,
  cable: CableInstance,
): ConnectionCheck;

// Calcul
function evaluate(catalog: Catalog, installation: Installation): InstallationState;
```

`evaluate` lève une erreur au message français si l'installation cite un appareil, un port, un câble, un profil ou un paramètre inconnu. Il ne refait pas le contrôle mécanique : une installation chargée telle quelle est calculée.

### 2.9 Protocole du Web Worker

Deux requêtes s'ajoutent à `ping`. Les règles du lot L0 restent : `handleRequest` ne lève jamais d'exception, toute requête invalide donne une réponse `error`.

```ts
type EngineRequest =
  | { id: number; type: 'ping' }
  | { id: number; type: 'evaluate'; catalog: Catalog; installation: Installation }
  | {
      id: number;
      type: 'check-connection';
      catalog: Catalog;
      installation: Installation;
      cable: CableInstance;
    };

type EngineResponse =
  | { id: number; type: 'pong'; engineVersion: string }
  | { id: number; type: 'state'; state: InstallationState }
  | { id: number; type: 'connection'; result: ConnectionCheck }
  | { id: number; type: 'error'; message: string };
```

Le catalogue voyage à chaque requête : c'est simple et sans mémoire. À revoir au lot L2 si la mesure montre un coût.

---

## 3. Paquet `@labo-sono/content`

- Schémas Zod étendus pour tout ce que la partie 2.2 ajoute, conformes aux types du moteur à la compilation.
- **Règle D-012, à écrire dans les schémas** : dans un équipement ou un profil, toute valeur chiffrée technique (niveau, impédance, sensibilité, rapport, gain, SPL maximal) est soit couverte par une entrée de `assumptions` dont le `path` la désigne, soit rattachée à une valeur de référence du PRD. Un fichier qui contient une valeur sans l'un ni l'autre est refusé.
- Nouveaux fichiers de données :

| Fichier                | Contenu                                                                                                       |
| ---------------------- | ------------------------------------------------------------------------------------------------------------- |
| `source-profiles.json` | Profils des parties 1 et 2 de `L1-hypotheses.md`, une fois validés                                            |
| `engine-settings.json` | Les six réglages, chacun avec sa provenance (`prd`, `norme` ou `hypothese`)                                   |
| `reference-cases.json` | Les 50 cas sous forme calculable : catalogue de test, installation, grandeur lue, résultat attendu, tolérance |

- `equipment.json` et `cables.json` : le catalogue du lot se limite à ce que les 50 cas et le banc d'essai utilisent (micros, DI passive et active, sources électriques, entrées et sorties génériques, splitter, câbles dont l'USB). Le catalogue complet de la V1 arrive avec les lots qui s'en servent.
- `reference-cases.json` : les appareils d'un cas portent les valeurs **du cahier** (données de test), pas celles du catalogue. Le résultat attendu de chaque cas est recopié de `docs/lots/L1-cas-de-reference.json` ; un test vérifie l'égalité, cas par cas.
- Forme de `reference-cases.json` (types exportés par le paquet de contenu, schéma Zod `referenceCasesSchema`) :

```ts
type ConversionName =
  | 'voltsToDbu'
  | 'dbuToVolts'
  | 'voltsToDbv'
  | 'dbvToVolts'
  | 'dbvToDbu'
  | 'dbuToDbv'
  | 'dbuToDbfs'
  | 'dbfsToDbu'
  | 'splToPascal'
  | 'pascalToSpl'
  | 'dividerLossDb'
  | 'parallelOhm';

// Résultat attendu, recopié du cahier (même ordre, mêmes valeurs à 4 décimales).
interface ExpectedResult {
  label: string;
  value: number;
  unit: 'dBu' | 'dBV' | 'dBFS' | 'dB';
}

// Lecture d'une grandeur dans l'état calculé.
type Probe =
  | { kind: 'level'; port: PortRef; value: 'peak' | 'mean'; origin?: string } // niveau du port (ou d'un de ses signaux), dans l'unité du port
  | { kind: 'difference'; port: PortRef; minus: PortRef; value: 'peak' | 'mean' } // écart entre deux ports, en dB
  | { kind: 'gain-to-target'; port: PortRef; value: 'peak' | 'mean'; target: number }; // target - niveau du port, en dB

type ReferenceCase =
  | {
      id: number; // 1 à 50
      title: string; // intitulé du cahier
      kind: 'conversion';
      // Fonctions du moteur appelées à la suite : le résultat d'une étape devient le premier argument de la suivante.
      steps: { fn: ConversionName; args: number[] }[];
      expected: [ExpectedResult];
    }
  | {
      id: number;
      title: string;
      kind: 'installation';
      equipment: EquipmentDef[]; // données de test du cahier, dispensées de la règle D-012
      cables: CableDef[];
      sourceProfiles: SourceProfile[];
      installation: Installation;
      probes: Probe[]; // probes[i] donne expected[i]
      expected: ExpectedResult[];
    };

interface ReferenceCases {
  tolerance: { value: number; unit: 'dB' }; // 0,1 dB
  cases: ReferenceCase[]; // 50 cas, triés par id
}
```

- Les réglages utilisés pour calculer un cas sont ceux de `engine-settings.json`. Une perte de pont diviseur se lit comme le niveau d'un port alimenté par une source de 0 dBu à vide. Un « gain nécessaire » se lit par une sonde `gain-to-target` placée avant l'étage de gain.
- Exports : `sourceProfiles`, `engineSettings`, `referenceCases`, `catalog` (assemblage prêt à passer au moteur), et leurs schémas.

---

## 4. Paquet `@labo-sono/app`

- Le client du Worker gagne deux appels : `evaluate(catalog, installation)` et `checkConnection(catalog, installation, cable)`.
- **Banc d'essai provisoire** (D-025), retiré au lot L2. Il s'ouvre depuis la vue Plateau, vide à ce stade, par un bouton « Banc d'essai du moteur (provisoire) ». Il envoie les 50 cas au moteur, dans le Worker, et affiche pour chacun : numéro, intitulé, valeur attendue, valeur calculée, écart, verdict. Le verdict n'est jamais porté par la seule couleur.

| Identifiant de test (`data-testid`) | Élément                                                                                       |
| ----------------------------------- | --------------------------------------------------------------------------------------------- |
| `bench-open`                        | Bouton d'ouverture, dans la vue Plateau                                                       |
| `bench`                             | Conteneur du banc                                                                             |
| `bench-summary`                     | Bilan : « 50 cas sur 50 retrouvés à 0,1 dB près » ; attribut `data-passed` (nombre de succès) |
| `bench-case-<n>`                    | Ligne du cas n (1 à 50) ; attribut `data-status` : `pass`, `fail` ou `pending`                |
| `bench-case-<n>-expected`           | Valeur attendue, avec son unité                                                               |
| `bench-case-<n>-computed`           | Valeur calculée, avec son unité                                                               |
| `bench-case-<n>-delta`              | Écart en dB                                                                                   |

- Affichage : nombres à la française (virgule décimale, deux décimales), signe explicite pour les niveaux.
- Captures Playwright du banc à 1280 × 720 et à 1920 × 1080, dans `docs/captures/L1/`.

### Version locale (D-020, D-026 ; essai d'Hervé concluant le 14/12/2026)

Point de départ : `docs/lots/essais/version-locale.patch`. La PWA ne change pas.

- `pnpm build:local` (racine et paquet `app`) produit **un seul fichier** `packages/app/local/dist/labo-sono.html`, sans aucun autre fichier à côté : scripts, styles, polices et Worker y sont intégrés. Il s'ouvre en `file://`, ne fait aucune requête réseau et n'enregistre pas de service worker.
- Dans ce fichier, `offline-status` porte `data-state="local"` et le texte « Version locale : fonctionne sans Internet ». Cet état complète la liste du contrat L0 (`pending`, `ready`, `unsupported`, `error`).
- Dans la PWA, la barre d'état propose un lien « Télécharger la version locale » (`data-testid="download-local"`, attribut `download`, adresse relative `telecharger/labo-sono.html`). Le lien n'existe pas dans la version locale.
- L'intégration continue construit le fichier et le copie dans le site publié, sous `telecharger/labo-sono.html`, pour `main` comme pour les aperçus de branche. Il n'entre pas dans le cache du service worker.
- `pnpm e2e` construit la version locale avant les parcours qui l'ouvrent.

| Parcours (`packages/app/e2e/version-locale.spec.ts`) | Ce qu'il prouve                                                                                                                 |
| ---------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| Ouverture en `file://`                               | Le moteur répond (`engine-status` à `ready`), les cinq vues s'ouvrent, `offline-status` est à `local`                           |
| Réseau                                               | Aucune requête hors `file:` et `blob:` ; aucun service worker enregistré                                                        |
| Fichier unique                                       | Le dossier de sortie ne contient que `labo-sono.html`                                                                           |
| Banc d'essai                                         | Les 50 cas passent aussi dans la version locale                                                                                 |
| Lien de téléchargement                               | Présent dans la PWA, absent de la version locale ; le fichier servi à `telecharger/labo-sono.html` est celui de la construction |

---

## 5. Tests d'acceptation (testeur, avant le code)

| Domaine      | Ce que les tests prouvent                                                                                                                                        |
| ------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 50 cas       | Chaque cas de `reference-cases.json` donne, par `evaluate` ou par les fonctions de conversion, le résultat du cahier à 0,1 dB près                               |
| Cahier       | Les résultats attendus du contenu sont ceux de `docs/lots/L1-cas-de-reference.json` ; relancer `scripts/generate-l1-reference-cases.mjs` ne change aucun fichier |
| Branchement  | Chaque ligne de la matrice de la partie 2.7 ; port occupé ; genres ; sortie sur sortie acceptée                                                                  |
| États        | Un cas par état, et la priorité entre états                                                                                                                      |
| Défauts      | Un cas positif et un cas négatif par code de défaut ; 48 V : requis absent, requis présent, danger, arrêt au transformateur                                      |
| Déterminisme | Deux appels identiques donnent des résultats identiques (égalité profonde et JSON identique) ; l'ordre des ports et des défauts est celui du contrat             |
| Robustesse   | Références inconnues : erreur en français ; boucle passive : pas de blocage ; requêtes invalides du Worker : réponse `error`                                     |
| Schémas      | Tout fichier de données est validé ; un équipement avec une valeur chiffrée sans source ni hypothèse est refusé (D-012)                                          |
| Banc d'essai | Les 50 lignes passent à `pass` dans l'application servie ; le bilan annonce 50 sur 50 ; captures aux deux tailles                                                |

Les cas 28 et 33 du cahier (« gain nécessaire ») se lisent par une sonde `gain-to-target` ; un test complémentaire règle le gain à la valeur attendue et contrôle que le niveau atteint la cible à 0,1 dB près.

---

## 6. Répartition

| Agent     | Fichiers                                                           |
| --------- | ------------------------------------------------------------------ |
| testeur   | `packages/*/src/**/*.test.ts`, `packages/app/e2e/*.spec.ts`        |
| moteur    | `packages/engine/src/**` (hors tests)                              |
| contenu   | `packages/content/src/**`, `packages/content/data/**` (hors tests) |
| interface | `packages/app/src/**` (hors tests)                                 |
| relecteur | lecture seule                                                      |

Ordre : testeur ; puis moteur et contenu en parallèle (le contenu a besoin des types du moteur : le moteur publie `domain.ts` en premier) ; puis interface ; puis relecteur.
