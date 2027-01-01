// Contrôle de style commun aux trois paquets.
// Deux règles d'architecture y sont verrouillées (PRD, section 10) :
//  - le moteur (engine) est du TypeScript pur : ni DOM, ni React, ni Zod, ni import des autres paquets ;
//  - le contenu (content) ne dépend pas de l'interface et ne prend du moteur que des types
//    et des listes de constantes ;
//  - l'interface (app) n'appelle aucune fonction du moteur hors du Web Worker.
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import js from '@eslint/js';
import globals from 'globals';
import reactHooks from 'eslint-plugin-react-hooks';
import tseslint from 'typescript-eslint';

// Variables globales du navigateur interdites dans le moteur.
const DOM_GLOBALS = [
  'window',
  'document',
  'navigator',
  'localStorage',
  'sessionStorage',
  'indexedDB',
  'self',
  'postMessage',
  'fetch',
  'location',
  'alert',
  'requestAnimationFrame',
];

// Frontière entre l'interface et le moteur (contrat du lot L2, partie 9.3, point 27). La règle
// ci-dessous ferme trois contournements que la liste des imports interdits ne voit pas :
//  - l'import dynamique du moteur, import('@labo-sono/engine'), qui échappe au tri entre types,
//    constantes et fonctions ;
//  - un chemin relatif qui aboutit dans packages/engine ;
//  - l'import d'un module de src/worker/ ailleurs que par le point d'entrée du Worker ;
//  - tout import dynamique dont l'argument n'est pas une chaîne littérale (partie 9.4, point 35) :
//    un module calculé ne se contrôle pas. Un gabarit de chaîne sans expression vaut une chaîne.
// Un chemin relatif est résolu depuis le dossier du fichier : « ../engine/client » (le client du
// Worker, dans l'interface) n'est donc pas confondu avec « ../../../engine/src/index ».
const REPO_ROOT = path.dirname(fileURLToPath(import.meta.url));
const ENGINE_PACKAGE_DIR = path.join(REPO_ROOT, 'packages', 'engine');
const WORKER_DIR = path.join(REPO_ROOT, 'packages', 'app', 'src', 'worker');
// Point d'entrée du Worker : le seul module de src/worker/ que le reste de l'interface nomme,
// pour lancer le Worker (voir src/engine/spawnWorker.ts et spawnWorker.local.ts).
const WORKER_ENTRY = path.join(WORKER_DIR, 'engine.worker');

function isInside(dir, file) {
  const relative = path.relative(dir, file);
  return relative === '' || (!relative.startsWith('..') && !path.isAbsolute(relative));
}

const engineBoundaryRule = {
  meta: {
    type: 'problem',
    schema: [],
    messages: {
      dynamicEngine:
        'Hors du Web Worker, l’interface ne charge pas le moteur par un import dynamique.',
      relativeEngine:
        'Hors du Web Worker, l’interface n’atteint pas packages/engine par un chemin relatif.',
      workerModule:
        'Un module de src/worker/ ne s’importe pas hors du Worker : seul son point d’entrée est nommé, pour le lancer.',
      dynamicComputed:
        'Hors du Web Worker, un import dynamique nomme son module par une chaîne littérale : un chemin calculé échappe au contrôle de la frontière avec le moteur.',
    },
  },
  create(context) {
    const fileDir = path.dirname(context.filename);

    // Module demandé, quand il est écrit en toutes lettres : une chaîne entre apostrophes ou
    // guillemets, ou un gabarit de chaîne sans expression, qui vaut une chaîne (contrat du lot L2,
    // partie 9.4, point 35). Nul sinon.
    function requestOf(source) {
      if (source.type === 'Literal' && typeof source.value === 'string') {
        return source.value;
      }
      if (
        source.type === 'TemplateLiteral' &&
        source.expressions.length === 0 &&
        source.quasis.length === 1
      ) {
        return source.quasis[0].value.cooked ?? null;
      }
      return null;
    }

    function check(source, dynamic) {
      if (source === null || source === undefined) {
        return;
      }
      const request = requestOf(source);
      if (request === null) {
        // Variable, concaténation, appel, gabarit avec expression : le module ne se lit pas dans
        // le texte. Un import dynamique écrit ainsi est refusé.
        if (dynamic) {
          context.report({ node: source, messageId: 'dynamicComputed' });
        }
        return;
      }
      if (request === '@labo-sono/engine' || request.startsWith('@labo-sono/engine/')) {
        if (dynamic) {
          context.report({ node: source, messageId: 'dynamicEngine' });
        }
        return;
      }
      if (!request.startsWith('.')) {
        return;
      }
      // Suffixes de Vite (« ?worker&inline ») et extension écartés avant la comparaison.
      const target = path.resolve(fileDir, request.replace(/[?#].*$/, ''));
      if (isInside(ENGINE_PACKAGE_DIR, target)) {
        context.report({ node: source, messageId: 'relativeEngine' });
        return;
      }
      if (isInside(WORKER_DIR, target) && target.replace(/\.[cm]?[jt]sx?$/, '') !== WORKER_ENTRY) {
        context.report({ node: source, messageId: 'workerModule' });
      }
    }

    return {
      ImportDeclaration(node) {
        check(node.source, false);
      },
      ExportNamedDeclaration(node) {
        check(node.source, false);
      },
      ExportAllDeclaration(node) {
        check(node.source, false);
      },
      ImportExpression(node) {
        check(node.source, true);
      },
    };
  },
};

const laboSonoPlugin = { rules: { 'engine-boundary': engineBoundaryRule } };

export default tseslint.config(
  {
    ignores: [
      '**/node_modules/**',
      '**/dist/**',
      '**/dev-dist/**',
      '**/coverage/**',
      '**/test-results/**',
      '**/playwright-report/**',
      'docs/**',
    ],
  },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    rules: {
      '@typescript-eslint/consistent-type-imports': 'error',
      '@typescript-eslint/no-unused-vars': [
        'error',
        { argsIgnorePattern: '^_', varsIgnorePattern: '^_' },
      ],
      eqeqeq: ['error', 'always'],
    },
  },
  {
    // Moteur : déterministe, sans DOM, sans dépendance.
    files: ['packages/engine/src/**/*.ts'],
    ignores: ['packages/engine/src/**/*.test.ts'],
    rules: {
      'no-restricted-globals': [
        'error',
        ...DOM_GLOBALS.map((name) => ({
          name,
          message: 'Le moteur ne connaît pas le navigateur (PRD, section 10).',
        })),
        {
          name: 'Date',
          message: "Le moteur est déterministe : le temps est fourni par l'appelant.",
        },
      ],
      'no-restricted-syntax': [
        'error',
        {
          // const { random } = Math; contourne la règle sur Math.random.
          selector: "VariableDeclarator[init.name='Math'] > ObjectPattern",
          message: 'Le moteur est déterministe : pas de déstructuration de Math.',
        },
        {
          // Math['random'] contourne aussi la règle.
          selector: "MemberExpression[object.name='Math'][computed=true]",
          message: 'Le moteur est déterministe : pas d’accès calculé à Math.',
        },
      ],
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: [
                '@labo-sono/app',
                '@labo-sono/app/*',
                '@labo-sono/content',
                '@labo-sono/content/*',
              ],
              message: "Le moteur ne dépend ni de l'interface ni du paquet de contenu.",
            },
            {
              group: ['react', 'react-dom', 'zustand', 'zod'],
              message: 'Le moteur est du TypeScript pur, sans dépendance.',
            },
          ],
        },
      ],
      'no-restricted-properties': [
        'error',
        {
          object: 'Math',
          property: 'random',
          message: 'Le moteur est déterministe : utiliser un générateur à graine.',
        },
        {
          object: 'Date',
          property: 'now',
          message: "Le moteur est déterministe : le temps est fourni par l'appelant.",
        },
      ],
    },
  },
  {
    // Contenu : données et schémas, sans interface.
    files: ['packages/content/src/**/*.ts'],
    rules: {
      // Règle de typescript-eslint, qui sait distinguer les imports de types.
      'no-restricted-imports': 'off',
      '@typescript-eslint/no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: ['@labo-sono/app', '@labo-sono/app/*', 'react', 'react-dom', 'zustand'],
              message: "Le contenu ne dépend pas de l'interface.",
            },
            {
              // Du moteur, le contenu ne prend que des types et des listes de constantes
              // (noms en MAJUSCULES) : jamais de fonction ni de logique.
              group: ['@labo-sono/engine', '@labo-sono/engine/*'],
              allowImportNamePattern: '^[A-Z][A-Z0-9_]*$',
              allowTypeImports: true,
              message: 'Le contenu n’importe du moteur que des types et des listes de constantes.',
            },
          ],
        },
      ],
    },
  },
  {
    // Interface : navigateur et React.
    files: ['packages/app/src/**/*.{ts,tsx}'],
    languageOptions: { globals: { ...globals.browser, ...globals.worker } },
    plugins: { 'react-hooks': reactHooks },
    rules: {
      'react-hooks/rules-of-hooks': 'error',
      'react-hooks/exhaustive-deps': 'warn',
    },
  },
  {
    // Interface, hors du Web Worker : le moteur ne tourne que dans le Worker. Le reste de
    // l'interface lui envoie des actions et affiche l'état qu'il renvoie (PRD, section 10 ;
    // point O-17 du journal des décisions). Du moteur, elle ne prend donc que des types et des
    // listes de constantes (noms en MAJUSCULES) : jamais de fonction ni de logique.
    files: ['packages/app/src/**/*.{ts,tsx}'],
    ignores: ['packages/app/src/worker/**'],
    plugins: { 'labo-sono': laboSonoPlugin },
    rules: {
      // Import dynamique du moteur, chemin relatif vers packages/engine, module de src/worker/.
      'labo-sono/engine-boundary': 'error',
      // Règle de typescript-eslint, qui sait distinguer les imports de types.
      'no-restricted-imports': 'off',
      '@typescript-eslint/no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: ['@labo-sono/engine', '@labo-sono/engine/*'],
              allowImportNamePattern: '^[A-Z][A-Z0-9_]*$',
              allowTypeImports: true,
              message:
                'Hors du Web Worker, l’interface n’importe du moteur que des types et des listes de constantes.',
            },
          ],
        },
      ],
    },
  },
  {
    // Scripts et configurations exécutés par Node.
    files: ['**/*.config.{js,ts}', '**/scripts/**/*.{js,mjs,ts}', 'packages/app/e2e/**/*.ts'],
    languageOptions: { globals: { ...globals.node } },
  },
);
