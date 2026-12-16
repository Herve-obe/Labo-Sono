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
- Un micro capte une seule source acoustique : placé devant plusieurs sources, il capte la plus forte à sa capsule.
- Un câble entre un port analogique et un port numérique, ou vers un port sans niveau audio, ne transporte aucun signal.
- Une sortie sans impédance déclarée est une source de tension parfaite (0 Ω) ; une entrée sans impédance déclarée ne charge pas le réseau.
- Sur un chemin passif, un gain ou un atténuateur est un rapport de tension idéal : les impédances sont ramenées par le carré du rapport, comme pour un transformateur.
- Sur un chemin passif, une coupure (`mute`) active ouvre le chemin : rien ne passe, et les ports en aval sont à l'état `cut`.
- Un signal ne repasse pas deux fois par le même port de son trajet (point 10 de la partie 7).
- Une boucle de transformateurs dont les rapports ne se referment pas donne un résultat stable et fini, mais sans valeur physique : deux ports reliés par un fil peuvent y afficher des niveaux différents.
- Un chemin actif qui relie un port analogique à un port numérique sans étage `adc` ou `dac` convertit quand même par l'alignement ; le schéma du contenu refuse cette description (point 31 de la partie 8).
- Un générateur posé sur un port numérique est converti par l'alignement.
- Un étage `adc` sur un signal déjà numérique, ou `dac` sur un signal déjà analogique, est sans effet ; le schéma du contenu refuse cette description (point 35 de la partie 8).

La liste complète, avec les décisions, est dans `docs/DECISIONS.md` (D-033).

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
  accepts?: SignalKind[]; // sur une entrée : natures de signal admises sans défaut (par défaut, la seule nature du port)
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

| Code                  | Règle                                                                                                                                                                                                                                                                                                                                                   |
| --------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `level-mismatch`      | Sur une entrée active analogique : la nature du signal qui l'alimente (celle de la sortie non transparente la plus proche en amont) n'est pas admise par le port. Un port admet sa propre nature, ou celles de sa liste `accepts` quand il en a une (partie 8, point 28). Exemples : sortie ligne dans une entrée micro, guitare dans une entrée ligne. |
| `impedance`           | Réseau à une seule source : charge totale inférieure à `minLoadToSourceRatio` fois l'impédance de la source. Porté par la sortie et par les entrées du réseau.                                                                                                                                                                                          |
| `phantom-missing`     | Sortie `phantom: 'required'` qui ne reçoit pas le 48 V. Elle ne produit aucun signal.                                                                                                                                                                                                                                                                   |
| `phantom-danger`      | Sortie `phantom: 'danger'` qui reçoit le 48 V.                                                                                                                                                                                                                                                                                                          |
| `unbalanced-long`     | Câble d'un réseau analogique plus long que `unbalancedMaxLengthM`, quand le câble ou l'un des deux ports reliés est asymétrique. Porté par les deux ports.                                                                                                                                                                                              |
| `polarity-inverted`   | Port dont le signal le plus fort a `polarityInverted` vrai.                                                                                                                                                                                                                                                                                             |
| `outputs-in-parallel` | Réseau analogique qui contient au moins deux sorties actives ou générateurs. Porté par tous les ports du réseau.                                                                                                                                                                                                                                        |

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
| `engine-settings.json` | Les sept réglages, chacun avec sa provenance (`prd`, `norme` ou `hypothese`)                                  |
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

| Agent     | Fichiers                                                                           |
| --------- | ---------------------------------------------------------------------------------- |
| testeur   | `packages/<paquet>/tests/**`, `packages/*/src/**/*.test.ts`, `packages/app/e2e/**` |
| moteur    | `packages/engine/src/**` (hors tests)                                              |
| contenu   | `packages/content/src/**`, `packages/content/data/**` (hors tests)                 |
| interface | `packages/app/src/**` (hors tests)                                                 |
| relecteur | lecture seule                                                                      |

Ordre : testeur ; puis moteur et contenu en parallèle (le contenu a besoin des types du moteur : le moteur publie `domain.ts` en premier) ; puis interface ; puis relecteur.

---

## 7. Précisions du 14/12/2026, après l'écriture des tests

Réponses du chef de projet aux points relevés par le testeur. Elles font partie du contrat.

### Moteur

1. **Étage `pad`** : `db` est la valeur de l'atténuation, positive (`db: 20` retire 20 dB).
2. **Entrée sans chemin interne** : c'est une charge comme une autre.
3. **Port `cut`** : `signals: []`, `peak: null`, `mean: null`.
4. **`loadOhm`** : renseigné seulement sur une sortie active ou un générateur qui débite dans au moins une impédance ; c'est l'impédance totale vue par le port (charges et impédances des autres sorties du réseau, ramenées à travers les transformateurs). `null` partout ailleurs.
5. **Ordre de `faults`** : par code (ordre de `FAULT_CODES`), puis par rang du premier port concerné. Tout défaut porté par un port est cité par un rapport, et réciproquement.
6. **`path`** : inclusif, du port du générateur jusqu'au port décrit, port par port, y compris à travers les appareils passifs.
7. **`balanced` absent** : le port est tenu pour asymétrique. Le défaut `unbalanced-long` ne concerne que les réseaux de nature `mic`, `line` ou `instrument`.
8. **Branchement** : un genre absent d'un côté ne contraint rien ; les deux extrémités d'un câble dans le même port donnent `port-occupied`. L'unicité des identifiants de câble est garantie par l'interface.
9. **Écrêtage** : le `maxLevel` d'une sortie borne son niveau à vide ; celui d'une entrée borne le niveau présent sur le réseau. Crête et niveau moyen sont bornés à la même limite ; le signal garde `clipped: true` en aval.
10. **Boucles** : une boucle passive ou active ne doit jamais empêcher `evaluate` de finir. Un signal ne repasse pas deux fois par le même port ; le résultat reste déterministe.
11. **Transformateur n:1, sens des impédances** : le primaire est le côté du « n ». Vue du primaire, une impédance du secondaire est multipliée par n² ; vue du secondaire, une impédance du primaire est divisée par n². La règle vaut pour les charges comme pour l'impédance des sources, et le critère d'impédance compte les charges situées derrière un transformateur.
12. **`handleRequest`** : réponse `error` quand un champ de premier niveau manque ou n'a pas la bonne nature. Plus profond : jamais d'exception, réponse sérialisable, message en français, sans mot anglais.
13. **Installation vide** : `{ ports: [], faults: [] }`. Les entrées ne sont jamais modifiées ; l'état rendu ne partage aucun objet avec elles.

### Contenu

14. **Règle D-012, chemins.** Un chemin est une suite de clés séparées par des points. Les ports et les paramètres se désignent par leur identifiant (`ports.out.sensitivity`), les autres tableaux par leur rang (`paths.0.stages.1.ratio`, `generators.0.maxSplDb`). Dans un profil : `mean.low`, `mean.medium`, `mean.high`, `crestDb`. Un chemin couvre tout ce qui se trouve sous lui (`mean` couvre les trois plages).
15. **Règle D-012, valeurs soumises** : `nominalLevel`, `maxLevel`, `impedanceOhm`, `sensitivity`, `powerW` d'un port ; `db` et `ratio` d'un étage quand ce sont des nombres ; `maxSplDb` d'un générateur ; `mean` et `crestDb` d'un profil. Les bornes, le pas et la valeur par défaut d'un paramètre ne sont pas soumis.
16. **Règle D-012, valeur rattachée au PRD** : `EquipmentDef` et `SourceProfile` reçoivent un champ facultatif `references: { path: string; referenceValue: string }[]`, où `referenceValue` est l'identifiant d'une entrée de `reference-values.json`. Une valeur soumise doit être couverte par `assumptions` ou par `references`. Ce champ s'ajoute aux types de la partie 2.2.
17. **`engine-settings.json`** : un objet dont chaque clé est un réglage, de la forme `{ "value": ..., "provenance": "prd" | "norme" | "hypothese", "source": "...", "note": "..." }`. L'export `engineSettings` est l'objet `EngineSettings` à plat. Provenances : `alignmentDbuAt0Dbfs` norme (EBU R 68) ; `targetPeakDbfs` prd ; `targetPeakDbu` norme (ITU-R BS.645, décision D-028) ; les quatre autres hypothese (décision D-028).
18. **Exports** : `sourceProfileSchema`, `engineSettingsSchema`, `referenceCasesSchema`, `sourceProfiles`, `engineSettings`, `catalog`, `referenceCases` ; types `ReferenceCase` et `Probe`.
19. **Cas de référence** : les cas 24 et 25 sont des installations (les étapes de conversion ne savent pas les exprimer). Cas 28 et 33 : sondes `gain-to-target` de cible 0 dBu et +6 dBu, devant un étage de gain piloté par un paramètre. Cas 45 : la source et l'entrée du convertisseur sont choisies pour que la perte du pont diviseur soit négligeable (moins de 0,001 dB).
20. **Catalogue réel minimal** : un micro à capsule, une source électrique, une boîte de direct passive et une active, un splitter, une entrée à gain réglable, un câble USB, le câble `xlr3-mf`. Les valeurs sont celles de `L1-hypotheses.md` (version du 14/12/2026). Aucun nom de marque ni de modèle (D-030). Aucun texte « dBFS = » ni « = 0 dBu » (D-029).

### Interface

21. **Banc** : cellule du verdict `bench-case-<n>-verdict`, verdict écrit en toutes lettres ; bouton « Fermer le banc d'essai » (`bench-close`) qui revient à la vue Plateau ; le banc remplace le contenu de la vue, il n'est pas modal ; le bilan est visible dès l'ouverture ; la barre d'état reste visible.
22. **Nombres** : signe « + » devant un niveau positif en dBu, dBV ou dBFS ; pas de « + » devant un écart ou un gain en dB ; signe « - » simple devant tout négatif ; zéro écrit « 0,00 ».
23. **Version locale** : les adresses `data:` sont admises avec `file:` et `blob:`. Le lien `download-local` est visible dans les cinq vues de la PWA.
24. **Construction** : script `build:local` à la racine et dans le paquet `app` ; la commande du serveur des parcours construit la version locale, puis la PWA, puis copie le fichier dans `packages/app/dist/telecharger/labo-sono.html`, puis sert. La copie se fait après la construction de la PWA, pour que le fichier n'entre pas dans le cache du service worker.

### Lectures confirmées après les compléments de tests

25. **Écrêtage d'une entrée** : seul le port d'entrée est borné ; la sortie qui l'alimente et le reste du réseau gardent leur niveau. **Écrêtage d'une sortie** : le port reste en `clipping` même si la charge fait retomber sa crête sous son `maxLevel`.
26. **`references`** : un identifiant inconnu de `reference-values.json` est refusé par le schéma. Une valeur soumise est couverte par une hypothèse ou par une référence, pas par les deux.
27. **Ports d'enceinte** : niveau exprimé en dBu, comme les autres ports analogiques. **Signe moins** : tiret simple.

---

## 8. Précisions du 14/12/2026, après la première relecture

Elles répondent aux réserves du relecteur (première passe, moteur et contenu). Ordre de travail : contrat, puis tests, puis code.

### Moteur

28. **`accepts`** (D-035) : champ facultatif d'un port d'entrée. Sans lui, le port n'admet que sa propre nature. Avec lui, il admet les natures listées. Le défaut `level-mismatch` est levé quand la nature du signal reçu n'est pas admise ; son message cite les natures admises. La règle reste limitée aux entrées actives analogiques. Les règles des états ne changent pas : un port est jugé d'après sa propre nature.
29. **Bornes des paramètres** (D-037) : le moteur refuse, par une `EngineError` en français, un paramètre numérique hors de `min` ou de `max` quand le modèle les déclare, et une longueur de câble négative ou non finie. Le pas (`step`) n'est pas contrôlé : c'est une aide de l'interface.
30. **Transformateur sur un chemin actif** : `EngineError` en français. Le schéma du contenu le refusait déjà ; le moteur ne réinterprète plus cette donnée en silence.
31. **Changement de domaine** : le moteur garde son comportement (conversion par l'alignement) et le marque `HYPOTHÈSE DU SIMULATEUR`. Le schéma du contenu, lui, devient strict (point 35).
32. **Marques** : toute simplification de la partie 1.4 porte le commentaire `HYPOTHÈSE DU SIMULATEUR` à l'endroit du code qui l'applique.

### Contenu

33. **Règle D-012, rattachement à une valeur de référence** (D-036). Remplace la fin du point 16 et complète le point 26. Un rattachement (`references`) désigne une valeur feuille, jamais un groupe : `ports.<id>.nominalLevel`, `ports.<id>.maxLevel`, `mean.medium`, etc. Le schéma vérifie que la valeur et son unité égalent une grandeur de la valeur de référence citée. Un rattachement vers une valeur de référence sans grandeur chiffrée (`phantom-power`) reste admis pour un champ qui ne porte pas de nombre (`phantomSupplies.<rang>`).
34. **Règle D-012, portée d'une hypothèse** (D-036). Remplace la dernière phrase du point 14. Dans un équipement, un chemin d'hypothèse descend au moins jusqu'à un port (`ports.<id>`), un étage (`paths.<rang>.stages.<rang>`) ou un générateur (`generators.<rang>`). Les chemins `ports`, `paths`, `paths.<rang>`, `paths.<rang>.stages` et `generators` seuls sont refusés. Dans un profil, `mean` reste admis pour les trois plages.
35. **Chemins internes** : un chemin actif entre un port analogique et un port numérique porte exactement un étage `adc` ; l'inverse, exactement un étage `dac` ; un chemin entre deux ports du même domaine n'en porte aucun. Un chemin passif ne porte ni `adc` ni `dac`. Le port d'entrée d'un chemin passif ne déclare pas d'impédance (elle est celle de la charge, ramenée par le chemin).
36. **`accepts` dans le schéma** : réservé aux ports qui ne sont pas des sorties ; liste non vide, sans doublon, de natures analogiques (`mic`, `line`, `instrument`, `speaker`) ; elle contient la nature du port.
37. **Catalogue** : le clavier sort un signal de nature `line` (asymétrique) ; l'entrée de la boîte de direct active admet `instrument` et `line` (celle de la boîte passive n'est pas une entrée active : elle n'est pas jugée). Aucune valeur chiffrée ne change.
38. **Notes d'hypothèse** : elles sont destinées au Mémo. Elles ne citent ni Hervé, ni un numéro de décision, ni une confirmation attendue.

### Tests

39. **Tolérance** : 0,001 dB dans les tests unitaires du moteur ; 0,1 dB reste le critère des 50 cas de référence.
40. **Réglages** : chaque réglage de `EngineSettings` a au moins un test avec une valeur différente de celle du contenu, pour prouver que le moteur lit le réglage.
41. **Valeurs du catalogue** : un tableau de test fixe chaque valeur chiffrée de `equipment.json`, `source-profiles.json` et `engine-settings.json` d'après `docs/lots/L1-hypotheses.md`.
42. **Tests unitaires de `packages/engine/src`** : écrits par l'agent moteur avec son code (commit `ac8eca4`), ils sont relus et adoptés par le testeur, qui en devient responsable. La répartition de la partie 6 ne change pas.
43. **Régénération** : un test lance `packages/content/scripts/generate-reference-cases.mjs --check`.

### Interface (deuxième passe du relecteur)

44. **Preuve du calcul** : les parcours prouvent que la valeur « Calculé » vient du moteur. Ils comptent les messages échangés avec le Worker (34 requêtes `evaluate` et 16 `bench-conversion`, autant de réponses), faussent une réponse et attendent un cas « Non retrouvé », provoquent une réponse `error` et attendent le message sans valeur calculée. La preuve vaut pour la PWA et pour la version locale.
45. **Égalité à la tolérance** : un cas est retrouvé quand la valeur absolue de l'écart ne dépasse pas la tolérance ; à 0,1 dB exactement, il est retrouvé. La comparaison absorbe l'erreur d'arrondi des nombres flottants (marge de 1e-9 dB).
46. **Unité d'une conversion** : l'unité rendue par la dernière fonction d'une suite de conversions est comparée à l'unité attendue. Si elles diffèrent, le cas n'est pas calculé et un message le dit.
47. **Origine d'une erreur** : « Erreur du moteur : » est réservé aux réponses `error` du moteur. Une faute de lecture du banc (port introuvable, grandeur ou unité qui n'est pas celle du cahier) s'affiche sous « Lecture impossible : ». Élément du message : `bench-case-<n>-error`, attribut `data-origin` : `engine` ou `bench`.
48. **Bilan en cas d'échec** : dès le premier cas non retrouvé, sans attendre la fin des calculs, le bilan donne le nombre et les numéros des cas non retrouvés. Élément `bench-failed`, attribut `data-failed` (nombre), texte de la forme « 2 cas non retrouvés : 27, 41. » ; absent quand aucun cas n'a échoué.
49. **Captures** : une capture est reproductible à l'octet d'un passage à l'autre ; `pnpm e2e` ne laisse aucun fichier modifié dans un arbre propre.

### Lectures confirmées après les tests de la partie 8

50. **Point 30** : l'erreur est levée pour un appareil posé dans l'installation ; un modèle fautif présent au catalogue mais non posé ne gêne pas.
51. **Point 33** : la feuille d'un niveau est l'objet niveau entier (`ports.<id>.nominalLevel`, valeur et unité). Pour un champ sans unité écrite, l'unité est celle que porte son nom (`impedanceOhm` : Ω ; `db`, `crestDb` : dB ; `maxSplDb` : dB SPL) ; un `ratio` ne se rattache pas. `phantom-power` porte des grandeurs (48 V, tolérance de 4 V) : un champ sans nombre, comme `phantomSupplies.<rang>`, peut s'y rattacher ; un niveau de 48 dBu ne le peut pas.
52. **Point 34** : un chemin de groupe fait refuser la donnée, même si chaque valeur est déjà couverte par un chemin fin. Les chemins `params.<id>` et `ports.<id>.<champ>` restent admis.
53. **Point 38** : la règle vise les champs `note`. Le champ `source` d'un réglage, qui dit d'où vient la valeur, peut citer une décision.
54. **Réglages** : `targetPeakDbfs.min` et `targetPeakDbu.min` ne décident d'aucun état au lot L1 (le seuil « trop faible » est `lowPeakBelowDbfs`) ; ils bornent la fenêtre affichée par les vumètres des lots suivants.
55. **Entrées invalides** : le moteur lève une `EngineError` pour deux appareils de même identifiant, un niveau de jeu hors liste ou des réglages incomplets. Une source court-circuitée par une source parfaite n'a plus de signal propre (`loadOhm` : 0). `checkConnection` sur un câble sans extrémités rend `unknown-reference`. `dividerLossDb(0, 0)` vaut 0 et `parallelOhm()` sans argument vaut l'infini : ces deux fonctions ne protègent pas leurs entrées, le moteur les appelle avec des valeurs contrôlées.

### Lectures confirmées après les parcours de preuve du banc

56. **Point 46, forme** : module pur `packages/app/src/bench/conversionUnit.ts`, sans dépendance au Worker ni au DOM. Export : `checkConversionUnit(steps: readonly { fn: ConversionName }[], expectedUnit: string): string | null`. Il rend `null` quand l'unité rendue par la dernière fonction de la suite est l'unité attendue, sinon le message affiché sous « Lecture impossible : ». Le banc l'appelle avant d'afficher une conversion. Test unitaire : `packages/app/src/bench/conversionUnit.test.ts`.
57. **Point 48** : un cas en erreur compte parmi les cas non retrouvés. L'élément `bench-failed` reste visible dans la fenêtre, avec le bilan.
58. **Textes exacts** : « Retrouvé », « Non retrouvé », « Non calculé » ; « Erreur du moteur : » et « Lecture impossible : » suivis du message.
59. **Point 45, affichage** : l'écart est affiché avec deux décimales, le verdict est rendu sur la valeur complète. Un écart de 0,100001 dB s'affiche donc « 0,10 dB » avec le verdict « Non retrouvé » : conforme.
60. **Point 49** : pendant le remplissage du banc, la mise en page ne bouge pas (hauteur du bilan constante, largeurs de colonnes fixes).
61. **Choix de réalisation du banc** : une faute de transport (Worker arrêté, réponse illisible ou de type inattendu) s'affiche sous « Lecture impossible : », puisque « Erreur du moteur : » est réservé aux réponses `error`. La ligne d'avancement est toujours présente (« Calcul en cours : N cas en attente. », puis « Calcul terminé. »), ce qui garde le bilan à hauteur constante. Les lecteurs d'écran reçoivent au plus deux annonces : le premier cas non retrouvé, puis le bilan final. Une conversion dont l'unité ne convient pas n'est pas envoyée au moteur.
62. **Gain des entrées génériques** : le paramètre de gain de `input-mic` et de `input-line` vaut 0 dB au repos et n'a pas de bornes au lot L1. Les bornes viendront avec les consoles (lots L3 et L4), qui décrivent leurs propres préamplis.
