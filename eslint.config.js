// Contrôle de style commun aux trois paquets.
// Deux règles d'architecture y sont verrouillées (PRD, section 10) :
//  - le moteur (engine) est du TypeScript pur : ni DOM, ni React, ni Zod, ni import des autres paquets ;
//  - le contenu (content) ne dépend pas de l'interface.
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
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: ['@labo-sono/app', '@labo-sono/app/*', 'react', 'react-dom', 'zustand'],
              message: "Le contenu ne dépend pas de l'interface.",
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
    // Scripts et configurations exécutés par Node.
    files: ['**/*.config.{js,ts}', '**/scripts/**/*.{js,mjs,ts}', 'packages/app/e2e/**/*.ts'],
    languageOptions: { globals: { ...globals.node } },
  },
);
