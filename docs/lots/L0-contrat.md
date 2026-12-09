# Contrat du lot L0 (socle)

Fixé par le chef de projet. Le testeur écrit ses tests contre ce contrat ; les agents moteur, contenu et interface l'implémentent. Si un point est irréalisable ou ambigu, on le signale au chef de projet au lieu de s'en écarter.

Dépôt : `/home/user/Labo-Sono`, branche `lot/L0-socle`. Lire `CLAUDE.md` d'abord. Les dépendances sont déjà installées (`pnpm install` fait) : **personne n'ajoute de dépendance**. Les `package.json`, `tsconfig*.json`, `eslint.config.js`, `vitest.config.ts` existent déjà à la racine et dans chaque paquet : ne pas les modifier sans le signaler.

Outils : TypeScript 6.0 strict (`noUncheckedIndexedAccess`, `verbatimModuleSyntax`), Vite 8, React 19, Zustand 5, Zod 4, Vitest 5, Playwright 1.63.0 (navigateur déjà installé : ne JAMAIS lancer `playwright install`), vite-plugin-pwa 2.

Critère d'acceptation du PRD pour L0 : « Un commit déploie le site ; l'application s'installe et s'ouvre hors ligne. » Contenu du lot : « Dépôt, intégration continue, PWA vide déployée, schémas de données ».

---

## 1. Paquet `@labo-sono/engine` (`packages/engine/src/index.ts`)

TypeScript pur : ni DOM, ni dépendance, ni `Math.random`, ni `Date.now`. `tsconfig` : `lib: ["ES2022"]`, `types: []`.

### Exports attendus

```ts
export const ENGINE_VERSION: string; // égal au champ "version" de packages/engine/package.json ("0.1.0")

// Listes de constantes (tableaux `as const`) et types dérivés
export const CONNECTORS = [
  'xlr3',
  'jack635-trs',
  'jack635-ts',
  'minijack35',
  'rca',
  'speakon-nl2',
  'speakon-nl4',
  'rj45',
  'ethercon',
  'bnc',
  'multipin',
] as const; // PRD section 4, câbles
export type Connector = (typeof CONNECTORS)[number];
export const CONNECTOR_GENDERS = ['male', 'female'] as const;
export const PORT_DIRECTIONS = ['in', 'out', 'bidir'] as const; // entrée, sortie, bidirectionnel
export const SIGNAL_KINDS = [
  'mic',
  'line',
  'instrument',
  'speaker',
  'digital',
  'network',
  'phantom',
  'clock',
] as const; // PRD section 4, nature du signal
export const LEVEL_UNITS = ['dBu', 'dBV', 'dBFS'] as const;
export const SENSITIVITY_UNITS = ['mV/Pa', 'dB SPL (1 W, 1 m)'] as const;
export const EQUIPMENT_FAMILIES = [
  'microphone',
  'wireless',
  'source',
  'transport',
  'console',
  'processing',
  'loudspeaker',
  'monitoring',
  'recording',
] as const; // les 9 familles du PRD section 4
export const PROVENANCES = ['norme', 'reglementation', 'definition', 'prd', 'hypothese'] as const;

export interface Level {
  value: number;
  unit: LevelUnit;
}
export interface Sensitivity {
  value: number;
  unit: SensitivityUnit;
}

// Description d'un port (PRD section 4)
export interface PortDef {
  id: string; // unique dans l'équipement
  label: string; // libellé français
  connector: Connector;
  gender?: ConnectorGender;
  direction: PortDirection;
  signal: SignalKind;
  balanced?: boolean; // symétrie
  nominalLevel?: Level;
  maxLevel?: Level;
  impedanceOhm?: number;
  sensitivity?: Sensitivity;
  powerW?: number;
}

export interface ParamDef {
  id: string;
  label: string;
  kind: 'boolean' | 'number' | 'enum';
  default: boolean | number | string;
  min?: number;
  max?: number;
  step?: number;
  unit?: string; // pour kind 'number'
  options?: { value: string; label: string }[]; // pour kind 'enum'
}

// Valeur sans source officielle : hypothèse du simulateur (PRD section 6)
export interface Assumption {
  path: string;
  note: string;
} // path : chemin du champ, ex. "ports.out.sensitivity"

export interface EquipmentDef {
  id: string; // kebab-case
  family: EquipmentFamily;
  label: string;
  description?: string;
  ports: PortDef[];
  params: ParamDef[];
  behavior: string; // clé du comportement implémenté par le moteur (lots suivants)
  assumptions: Assumption[];
}

export interface CableEnd {
  connector: Connector;
  gender?: ConnectorGender;
}
export interface CableDef {
  id: string;
  label: string;
  ends: [CableEnd, CableEnd];
  balanced: boolean;
}

// Protocole de messages entre l'interface et le moteur (sérialisable par postMessage)
export type EngineRequest = { id: number; type: 'ping' };
export type EngineResponse =
  | { id: number; type: 'pong'; engineVersion: string }
  | { id: number; type: 'error'; message: string }; // message en français

export function handleRequest(request: unknown): EngineResponse;
```

### Comportement de `handleRequest`

- `{ id: 7, type: 'ping' }` renvoie exactement `{ id: 7, type: 'pong', engineVersion: ENGINE_VERSION }`.
- Déterministe : deux appels identiques renvoient des résultats égaux (`toEqual`).
- Requête invalide (pas un objet, `type` inconnu, `id` absent ou non numérique) : ne lève jamais d'exception, renvoie `{ id, type: 'error', message }` avec `id` repris de la requête s'il est un nombre, sinon `-1`, et un `message` non vide en français.
- La réponse est sérialisable : `JSON.parse(JSON.stringify(r))` est égal à `r`.

---

## 2. Paquet `@labo-sono/content` (`packages/content/src/index.ts`)

Données JSON dans `packages/content/data/`, schémas Zod 4 dans `packages/content/src/`. Les listes de constantes et les types viennent de `@labo-sono/engine` (`z.enum(CONNECTORS)`, etc.) ; les schémas doivent être conformes aux types du moteur à la compilation (par exemple `satisfies z.ZodType<EquipmentDef>` ou un test de type équivalent). Schémas stricts (`z.strictObject`) : une clé inconnue est une erreur. Messages d'erreur Zod en français (`z.config(z.locales.fr())`).

### Exports attendus

```ts
export const CONTENT_VERSION: string; // égal au champ "version" de packages/content/package.json

// Schémas
export const referenceValueSchema,
  exerciseLevelSchema,
  moduleSchema,
  consoleRangeSchema,
  faultSchema,
  portSchema,
  equipmentSchema,
  cableSchema,
  stageTemplateSchema,
  guidedExerciseSchema;

// Données validées au chargement du module (tableaux en lecture seule)
export const referenceValues, exerciseLevels, modules, consoleRanges, faults, equipment, cables;
export const stageTemplates, guidedExercises; // tableaux vides au lot L0 (remplis au lot L6)

// Outils
export class ContentError extends Error {
  issues: string[];
} // une ligne par problème : "<source> : <chemin> : <message>"
export function parseContent<T>(schema: z.ZodType<T>, data: unknown, source: string): T; // lève ContentError
export function referenceQuantity(id: string, key: string): { value: number; unit: string }; // lève une Error si absent
```

### Données et formes

**`referenceValues`** (PRD section 6, tableau « Valeurs de référence », et conventions de l'en-tête du PRD). Forme :

```ts
{ id: string; label: string; text: string;                 // text : la valeur telle que l'écrit le PRD
  quantities: { key: string; value: number; unit: string }[];
  source: { name: string; url?: string };
  provenance: Provenance }                                   // jamais 'hypothese' ici
```

Entrées obligatoires (ids, clés et valeurs exactes) :

| id                     | quantities (key = value unit)                                                                                                            | source.name                                                                                                      | provenance     |
| ---------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------- | -------------- |
| `alignment-level`      | `digital` = -18 dBFS ; `analog` = 0 dBu ; `frequency` = 1000 Hz                                                                          | EBU R 68                                                                                                         | norme          |
| `programme-loudness`   | `target` = -23 LUFS ; `tolerance` = 0.5 LU                                                                                               | EBU R 128 (url `https://tech.ebu.ch/docs/r/r128v4_0.pdf`)                                                        | norme          |
| `max-true-peak`        | `max` = -1 dBTP                                                                                                                          | EBU R 128 (même url)                                                                                             | norme          |
| `loudness-measurement` | aucune (tableau vide)                                                                                                                    | ITU-R BS.1770                                                                                                    | norme          |
| `phantom-power`        | `nominal` = 48 V ; `tolerance` = 4 V                                                                                                     | IEC 61938                                                                                                        | norme          |
| `public-exposure`      | `laeq` = 102 dB(A) ; `lceq` = 118 dB(C) ; `duration` = 15 min ; `childLaeq` = 94 dB(A) ; `childLceq` = 104 dB(C) ; `childMaxAge` = 6 ans | Décret n° 2017-1244 du 7 août 2017 (url `https://www.legifrance.gouv.fr/eli/decret/2017/8/7/2017-1244/jo/texte`) | reglementation |
| `reference-pressure`   | `splAtOnePascal` = 94 dB SPL ; `zeroDbSpl` = 20 µPa                                                                                      | Définition                                                                                                       | definition     |
| `electrical-levels`    | `zeroDbu` = 0.775 V eff. ; `zeroDbv` = 1 V eff.                                                                                          | Définition                                                                                                       | definition     |
| `line-levels`          | `professional` = 4 dBu ; `consumer` = -10 dBV                                                                                            | PRD, conventions                                                                                                 | prd            |

La ligne « Attendus de l'épreuve » du PRD n'a pas de valeur (à relever par Hervé) : elle n'est PAS dans les données.

**`exerciseLevels`** (PRD section 7, tableau des 5 niveaux). Forme `{ level: 1|2|3|4|5; title: string; start: string; task: string }`, 5 entrées, textes du PRD mot pour mot (colonnes Intitulé, Point de départ, Travail demandé).

**`modules`** (PRD section 3). Forme `{ id: string; label: string; release: 'V1'|'V2'|'V3'; scenarios: string; skills: string }`, 7 entrées, dans l'ordre du PRD :
`conference` (V1), `concert-small` (V1), `radio` (V2), `concert-large` (V2), `tv` (V3), `theatre` (V3), `event` (V3). `label`, `scenarios`, `skills` : textes du PRD.

**`consoleRanges`** (PRD section 5). Forme `{ id: 'A1'|'A2'|'N1'|'N2'; label: string; kind: 'analog'|'digital'; release: 'V1'|'V2'; capabilities: string; ergonomics: string }`, 4 entrées. A1 et N1 en V1 ; A2 et N2 en V2. **La colonne « Inspirée de » du PRD contient des noms de marques : elle ne doit PAS être reprise** (aucun nom de marque dans l'application).

**`faults`** (PRD section 7, « Catalogue de pannes de la V1 »). Forme :

```ts
{ id: string;                                            // kebab-case, unique
  category: 'cabling-power-wireless' | 'console' | 'digital-pa-feedback';
  label: string;                                         // colonne « Panne », mot pour mot
  symptom: string;                                       // colonne « Symptôme signalé », mot pour mot (guillemets français compris)
  minLevel: 1|2|3|4|5;                                   // colonne « Niveau mini »
  consoleRange?: 'N1';                                   // pour les pannes marquées (N1)
  release: 'V1' | 'V2' }                                 // 'V2' pour la panne marquée (V2), sinon 'V1'
```

31 entrées : 11 dans `cabling-power-wireless`, 11 dans `console`, 9 dans `digital-pa-feedback`, dans l'ordre du PRD. Le suffixe « (N1) » ou « (V2) » reste dans `label` tel qu'écrit dans le PRD. Le comportement d'injection des pannes n'est pas dans ce lot.

**`equipment`** : un seul équipement d'exemple, pour éprouver le schéma :

- `id: 'mic-dynamic-vocal'`, `family: 'microphone'`, `label: 'Micro dynamique chant'`, un port `out` (XLR 3 points mâle, sortie, signal micro, symétrique), `sensitivity: { value: 2, unit: 'mV/Pa' }`, `params: []`, `behavior: 'microphone'`.
- La sensibilité de 2 mV/Pa est la valeur d'exemple du PRD (section 6) : c'est une **hypothèse du simulateur**, donc `assumptions` contient une entrée de `path` `ports.out.sensitivity`. Aucune autre valeur numérique (pas de SPL max, pas d'impédance : on n'invente rien).

**`cables`** : un seul câble d'exemple : `id: 'xlr3-mf'`, `label: 'Câble XLR 3 points'`, extrémités XLR 3 femelle et XLR 3 mâle, `balanced: true`.

**`stageTemplateSchema`** et **`guidedExerciseSchema`** : première version, à enrichir au lot L6. `stageTemplate` : `{ id, module, label }` ; `guidedExercise` : `{ id, module, level: 1..5, title, context, goal, hint, fix }`. `module` doit être l'id d'un module existant.

### Règles vérifiées par les tests

- Chaque schéma accepte ses données et refuse une clé inconnue, un type faux, une valeur hors liste.
- `parseContent(schema, mauvaisesDonnées, 'fichier.json')` lève `ContentError` dont chaque ligne de `issues` commence par `fichier.json : ` et contient le chemin du champ fautif.
- Unicité des `id` dans chaque collection.
- Dans un équipement : `id` de port uniques ; chaque `assumptions[].path` désigne un champ qui existe.
- Aucun fichier de `packages/content/data/` ne contient un nom de marque cité par le PRD (Mackie, Yamaha, Midas, Allen & Heath, DiGiCo, Rivage, SoundcheckPro).

---

## 3. Paquet `@labo-sono/app` (`packages/app`)

React 19, Vite 8, Zustand, CSS avec variables, PWA par `vite-plugin-pwa` (mode `generateSW`). Interface en français.

### Fichiers

- `index.html` : `lang="fr"`, `<title>Labo Sono</title>`, `<meta name="robots" content="noindex, nofollow">`, `<meta name="theme-color">`.
- `vite.config.ts` : `base` lue dans la variable d'environnement `LABO_BASE` (défaut `/`). Le site déployé vit sous `/Labo-Sono/` et les aperçus sous `/Labo-Sono/apercu/<branche>/` : **tous les chemins doivent fonctionner sous un sous-dossier** (manifeste, icônes, service worker, worker, polices). `navigateFallback: null` dans la configuration Workbox (application à page unique sans routeur ; le service worker de la racine ne doit pas répondre pour les adresses sous `apercu/`).
- `public/robots.txt` : `User-agent: *` puis `Disallow: /`.
- `public/icons/` : icône originale (aucun logo ni marque), source SVG et PNG générés par `scripts/generate-icons.mjs` (Playwright/Chromium déjà installé) : 192 × 192, 512 × 512, 512 × 512 « maskable », 180 × 180 (apple-touch-icon), et un favicon. Les PNG sont versés au dépôt.
- `src/worker/engine.worker.ts` : reçoit un message, appelle `handleRequest` du moteur, renvoie la réponse. Rien d'autre. Compilé avec `tsconfig.worker.json` (bibliothèque `WebWorker`).
- `src/engine/` : client du Worker côté interface (une promesse par requête, appariée par `id`).
- Polices embarquées via `@fontsource/barlow` (400, 500, 600), `@fontsource/barlow-condensed` (500, 600, 700), `@fontsource/jetbrains-mono` (400, 500). Aucune requête vers un autre domaine.

### Identité visuelle

Reprise du Labo Réseau Audio avec l'accord d'Hervé : variables CSS de `docs/reference/labo-reseau-audio.html`, lignes 15 à 38 (thème clair, thème sombre, `prefers-color-scheme`, `data-theme`), et styles de la barre haute (lignes 40 à 65 : `.top`, `.brand`, `.nav`, `.tbtn`, `.thsel` ligne 286). Sous-titre de la marque : « simulateur de sonorisation ».

### Écran et identifiants de test (`data-testid`)

| data-testid                                                                 | Élément                        | Comportement                                                                                                                                                                                                                                                                                                                                                                                |
| --------------------------------------------------------------------------- | ------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `app-title`                                                                 | Marque dans la barre haute     | Contient « Labo Sono ». Toujours visible.                                                                                                                                                                                                                                                                                                                                                   |
| `nav-plateau`, `nav-console`, `nav-racks`, `nav-exercices`, `nav-memo`      | Boutons de navigation          | Libellés exacts : « Plateau », « Console », « Racks », « Exercices et examen », « Mémo ». Le bouton de la vue active porte `aria-current="page"`. Navigables au clavier.                                                                                                                                                                                                                    |
| `view-plateau`, `view-console`, `view-racks`, `view-exercices`, `view-memo` | Conteneur de chaque vue        | Une seule vue dans le DOM à la fois. Vue par défaut : `view-plateau`. Chaque vue vide affiche son titre (`<h1>`) et une phrase qui dit dans quel lot elle arrive (Plateau : L2 ; Console : L3 et L4 ; Racks : L5 ; Exercices et examen : L6 et L7 ; Mémo : L8).                                                                                                                             |
| `theme-select`                                                              | `<select>` du thème            | Options de valeur `auto` (« Thème auto »), `light` (« Thème clair »), `dark` (« Thème sombre »). `light` et `dark` posent `data-theme` sur `<html>` ; `auto` retire l'attribut. Choix mémorisé dans `localStorage` sous la clé `labo-sono-theme` et restauré au rechargement, avant le premier affichage (pas de flash).                                                                    |
| `min-resolution`                                                            | Message de fenêtre trop petite | Affiché si `window.innerWidth < 1280` ou `window.innerHeight < 720` (PRD section 9). Le texte contient « 1280 × 720 », donne la taille actuelle de la fenêtre, et conseille le plein écran (touche F11). Quand il est affiché : aucun élément `view-*` ni `nav-*` dans le DOM. Réagit au redimensionnement, dans les deux sens. À 1280 × 720 exactement, l'application s'ouvre normalement. |
| `engine-status`                                                             | Barre d'état, en bas           | Attribut `data-state` : `starting`, puis `ready` quand le Worker a répondu au `ping`, ou `error`. À l'état `ready`, le texte contient la version du moteur (par exemple « Moteur 0.1.0 »).                                                                                                                                                                                                  |
| `offline-status`                                                            | Barre d'état, en bas           | Attribut `data-state` : `pending`, puis `ready` quand le service worker contrôle la page et que le cache est prêt (texte « Disponible hors ligne »), ou `unsupported` si le navigateur n'a pas de service worker.                                                                                                                                                                           |

Aucune erreur dans la console du navigateur. À 1280 × 720, aucune barre de défilement sur la page et aucun élément de la barre haute ne passe à la ligne.

### PWA

- `<link rel="manifest">` présent. Manifeste : `name: "Labo Sono"`, `short_name: "Labo Sono"`, `lang: "fr"`, `display: "standalone"`, `start_url` et `scope` relatifs au sous-dossier de déploiement, `description` en français, `theme_color`, `background_color`, icônes PNG 192 × 192 et 512 × 512 (`purpose: "any"`) et une icône 512 × 512 `purpose: "maskable"`.
- Service worker : met en cache toute l'application (HTML, JS, CSS, worker du moteur, polices woff2, icônes, manifeste). Mise à jour automatique (`registerType: 'autoUpdate'`).
- Hors ligne : après une première visite où `offline-status` est passé à `ready`, un rechargement sans réseau réaffiche l'application complète, et `engine-status` repasse à `ready`.

### Tests Playwright (`packages/app/e2e/`, configuration `packages/app/playwright.config.ts`)

- Serveur : construction puis `vite preview` avec `LABO_BASE=/Labo-Sono/` (même configuration que le site déployé). `baseURL` : `http://localhost:4173/Labo-Sono/`.
- Deux projets Chromium : `1280x720` et `1920x1080` (`deviceScaleFactor: 1`).
- Captures dans `docs/captures/L0/` à la racine du dépôt : `plateau-clair-<projet>.png`, `plateau-sombre-<projet>.png`, et `fenetre-trop-petite-1024x700.png`. Attendre `document.fonts.ready` avant chaque capture.
- Lancement : `pnpm e2e` à la racine (`playwright test --trace off`).
