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
- **À confirmer par Hervé** : ce choix est déduit de sa réponse « je viens de passer le dépôt en public ». Le passage à Cloudflare Pages reste possible en changeant un seul fichier (`.github/workflows/deploy.yml`).

### D-003 : aperçu de chaque branche de lot

- **Contexte** : Hervé valide un lot avant sa fusion dans `main` (règle 9). GitHub Pages ne publie qu'un seul site par dépôt.
- **Décision** : le site est stocké dans la branche `gh-pages`. `main` est publiée à la racine ; chaque branche `lot/...` est publiée dans `apercu/<nom-de-branche>/` (la barre oblique devient un tiret). Le service worker de la racine ne gère pas les adresses sous `apercu/`.

### D-004 : identité visuelle reprise du Labo Réseau Audio

- **Décision d'Hervé** : la palette de couleurs (thèmes clair et sombre) et les trois polices (Barlow Condensed, Barlow, JetBrains Mono) du Labo Réseau Audio sont reprises telles quelles.
- **Mise en oeuvre** : les polices sont embarquées dans l'application (paquets `@fontsource`, licence SIL OFL 1.1) pour le fonctionnement hors ligne. Aucune requête vers un serveur de polices.

### D-005 : site non indexé jusqu'à la V1 publique

- **Décision d'Hervé** : une adresse non référencée suffit avant le test avec les étudiants.
- **Mise en oeuvre** : balise `noindex` et fichier `robots.txt` qui interdit l'indexation. À retirer au lot L8, au moment de la publication.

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
- **Décision** : la mesure porte sur la zone d'affichage de la page (`innerWidth` × `innerHeight`). En dessous de 1280 de large ou de 720 de haut, l'application affiche un message et n'ouvre pas les vues de travail. Le message conseille le plein écran (touche F11).

### D-010 : schémas de données du lot L0

- Schémas complets au lot L0 : valeurs de référence (PRD, section 6), niveaux d'exercice, modules, gammes de console, catalogue de pannes (libellé, symptôme, niveau minimal, tels qu'écrits dans le PRD, section 7).
- Schémas en première version, à enrichir par les lots qui les utilisent : équipement et ports (L1), câble (L1), gabarit de scène et exercice guidé (L6). Le comportement d'injection des pannes arrive au lot L6.
- Les deux équipements d'exemple du lot L0 ne servent qu'à éprouver les schémas ; leurs valeurs sans source officielle sont marquées « hypothèse du simulateur ».

## Points ouverts pour les lots suivants

| #   | Point                                                                                                                                                                                                                                            | Lot concerné    |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | --------------- |
| O-1 | Pénalités : le PRD (section 7) applique une pénalité pour tout nouveau problème créé. La référence ne l'applique qu'aux 10 exercices guidés (0,5 point par problème, plafond 1,5) ; les exercices générés ont une exigence « propre » à 1 point. | L6              |
| O-2 | Le PRD exige que le générateur résolve chaque exercice avant de le proposer. La référence n'a pas de solveur : c'est un développement neuf.                                                                                                      | L6              |
| O-3 | Le numéro d'exercice de la référence ne contient pas de version du générateur : toute évolution du générateur change les exercices derrière un même numéro.                                                                                      | L6, L7          |
| O-4 | Le PRD cite une « interface USB » parmi les équipements, mais aucun câble USB dans la liste des câbles.                                                                                                                                          | L1              |
| O-5 | « Attendus de l'épreuve » du référentiel du BTS : valeurs à relever par Hervé (PRD, section 6).                                                                                                                                                  | L8 au plus tard |
