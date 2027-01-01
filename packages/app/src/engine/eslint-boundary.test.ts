// Frontière entre l'interface et le moteur, verrouillée par ESLint (contrat du lot L2, partie 9.3,
// point 27).
//
// « Hors de src/worker/, l'interface n'importe du moteur que des types et des constantes
// (identifiants en majuscules). La règle ESLint refuse aussi l'import dynamique du moteur, un
// chemin relatif vers packages/engine, et l'import d'un module de src/worker/ ailleurs que par le
// point d'entrée du Worker. »
//
// La configuration réelle du dépôt (eslint.config.js) est appliquée à des textes sondes, donnés
// pour un fichier de l'interface : on vérifie ce que la règle refuse et ce qu'elle laisse passer,
// pas la façon dont elle est écrite.
//
// Partie 9.4, point 35, qui complète le point 27 : « La règle ESLint traite un gabarit de chaîne
// sans expression comme une chaîne, et refuse tout import dynamique dont l'argument n'est pas une
// chaîne littérale. »
//
// Un texte est « refusé » quand ESLint y signale, sur la ligne de l'import fautif, une erreur de la
// règle de la frontière : une erreur d'une autre règle, de style par exemple, ne compte pas. Deux
// règles tiennent la frontière dans eslint.config.js, et chaque sonde nomme la sienne :
// - les imports restreints (@typescript-eslint/no-restricted-imports), pour le tri entre types,
//   constantes et fonctions du paquet du moteur ;
// - labo-sono/engine-boundary, pour ce que ce tri ne voit pas : import dynamique, chemin relatif
//   vers packages/engine, module de src/worker/.
// Chaque sonde exporte ce qu'elle importe : un texte admis ne lève ainsi aucune erreur, de quelque
// règle que ce soit.
import { ESLint } from 'eslint';
import { beforeAll, describe, expect, it } from 'vitest';

// Racine du dépôt : ce fichier est dans packages/app/src/engine.
const REPO_ROOT = decodeURIComponent(new URL('../../../../', import.meta.url).pathname);

// Fichiers fictifs de l'interface, hors du Worker.
const VIEW_FILE = 'packages/app/src/plateau/probe.ts';
const COMPONENT_FILE = 'packages/app/src/components/deep/probe.tsx';
const STORE_FILE = 'packages/app/src/store/probe.ts';
// Fichier fictif du Worker.
const WORKER_FILE = 'packages/app/src/worker/probe.ts';

let eslint: ESLint;

beforeAll(() => {
  eslint = new ESLint({ cwd: REPO_ROOT });
});

interface Finding {
  line: number;
  rule: string | null;
  message: string;
}

// Erreurs signalées par ESLint sur un texte, donné pour un fichier du dépôt.
async function errorsOf(text: string, filePath: string): Promise<Finding[]> {
  const results = await eslint.lintText(text, { filePath: `${REPO_ROOT}${filePath}` });
  expect(results, `ESLint doit prendre en compte ${filePath}`).toHaveLength(1);
  return (results[0]?.messages ?? [])
    .filter((message) => message.severity === 2)
    .map((message) => ({ line: message.line, rule: message.ruleId, message: message.message }));
}

const RESTRICTED_IMPORTS = '@typescript-eslint/no-restricted-imports';
const ENGINE_BOUNDARY = 'labo-sono/engine-boundary';

interface Probe {
  name: string;
  file: string;
  text: string;
  // Ligne de l'import fautif (la première est 1).
  line?: number;
}

interface RefusedProbe extends Probe {
  // Règle qui doit signaler l'import fautif.
  rule: typeof RESTRICTED_IMPORTS | typeof ENGINE_BOUNDARY;
}

const REFUSED: RefusedProbe[] = [
  {
    name: 'une fonction du moteur',
    rule: RESTRICTED_IMPORTS,
    file: VIEW_FILE,
    text: "import { evaluate } from '@labo-sono/engine';\nexport const run = evaluate;\n",
  },
  {
    name: 'une fonction du moteur, dans un composant',
    rule: RESTRICTED_IMPORTS,
    file: COMPONENT_FILE,
    text: "import { createSession } from '@labo-sono/engine';\nexport const open = createSession;\n",
  },
  {
    name: 'une fonction du moteur renommée en majuscules',
    rule: RESTRICTED_IMPORTS,
    file: VIEW_FILE,
    text: "import { evaluate as EVALUATE } from '@labo-sono/engine';\nexport const run = EVALUATE;\n",
  },
  {
    name: 'une fonction à côté d’une constante',
    rule: RESTRICTED_IMPORTS,
    file: VIEW_FILE,
    text: "import { CONNECTORS, evaluate } from '@labo-sono/engine';\nexport const both = [CONNECTORS, evaluate];\n",
  },
  {
    name: 'tout le moteur sous un nom',
    rule: RESTRICTED_IMPORTS,
    file: VIEW_FILE,
    text: "import * as engine from '@labo-sono/engine';\nexport const all = engine;\n",
  },
  {
    name: 'une fonction par un sous-chemin du paquet',
    rule: RESTRICTED_IMPORTS,
    file: VIEW_FILE,
    text: "import { evaluate } from '@labo-sono/engine/src/evaluate';\nexport const run = evaluate;\n",
  },
  {
    name: 'une fonction du moteur réexportée',
    rule: RESTRICTED_IMPORTS,
    file: VIEW_FILE,
    text: "export { evaluate } from '@labo-sono/engine';\n",
  },
  {
    name: 'l’import dynamique du moteur, attendu',
    rule: ENGINE_BOUNDARY,
    file: VIEW_FILE,
    text: "export async function load(): Promise<unknown> {\n  const engine = await import('@labo-sono/engine');\n  return engine;\n}\n",
    line: 2,
  },
  {
    name: 'l’import dynamique du moteur, rendu tel quel',
    rule: ENGINE_BOUNDARY,
    file: STORE_FILE,
    text: "export const load = (): Promise<unknown> => import('@labo-sono/engine');\n",
  },
  {
    name: 'l’import dynamique d’un sous-chemin du moteur',
    rule: ENGINE_BOUNDARY,
    file: VIEW_FILE,
    text: "export const load = (): Promise<unknown> => import('@labo-sono/engine/src/session');\n",
  },
  {
    // De packages/app/src/plateau à packages/engine/src : trois niveaux à remonter.
    name: 'un chemin relatif vers packages/engine/src',
    rule: ENGINE_BOUNDARY,
    file: VIEW_FILE,
    text: "import { evaluate } from '../../../engine/src/index';\nexport const run = evaluate;\n",
  },
  {
    name: 'un chemin relatif vers un module de packages/engine/src',
    rule: ENGINE_BOUNDARY,
    file: VIEW_FILE,
    text: "import { createSession } from '../../../engine/src/session';\nexport const open = createSession;\n",
  },
  {
    // De packages/app/src/components/deep : quatre niveaux à remonter.
    name: 'un chemin relatif plus profond vers packages/engine/src',
    rule: ENGINE_BOUNDARY,
    file: COMPONENT_FILE,
    text: "import { evaluate } from '../../../../engine/src/evaluate';\nexport const run = evaluate;\n",
  },
  {
    name: 'un chemin relatif vers packages/engine, en import dynamique',
    rule: ENGINE_BOUNDARY,
    file: VIEW_FILE,
    text: "export const load = (): Promise<unknown> => import('../../../engine/src/index');\n",
  },
  {
    name: 'un module de src/worker/ importé par une vue',
    rule: ENGINE_BOUNDARY,
    file: VIEW_FILE,
    text: "import { handleRequest } from '../worker/handleRequest';\nexport const handle = handleRequest;\n",
  },
  {
    name: 'un module de src/worker/ importé par le magasin d’état',
    rule: ENGINE_BOUNDARY,
    file: STORE_FILE,
    text: "import { handleRequest } from '../worker/handleRequest';\nexport const handle = handleRequest;\n",
  },
  {
    name: 'un module de src/worker/ importé par un composant, plus profond',
    rule: ENGINE_BOUNDARY,
    file: COMPONENT_FILE,
    text: "import { handleRequest } from '../../worker/handleRequest';\nexport const handle = handleRequest;\n",
  },
  {
    name: 'un module de src/worker/ en import dynamique',
    rule: ENGINE_BOUNDARY,
    file: VIEW_FILE,
    text: "export const load = (): Promise<unknown> => import('../worker/handleRequest');\n",
  },
  // --- Partie 9.4, point 35 : gabarit de chaîne sans expression, traité comme une chaîne --------
  {
    name: 'l’import dynamique du moteur, écrit en gabarit de chaîne',
    rule: ENGINE_BOUNDARY,
    file: VIEW_FILE,
    text: 'export const load = (): Promise<unknown> => import(`@labo-sono/engine`);\n',
  },
  {
    name: 'l’import dynamique du moteur en gabarit de chaîne, attendu',
    rule: ENGINE_BOUNDARY,
    file: STORE_FILE,
    text: 'export async function load(): Promise<unknown> {\n  const engine = await import(`@labo-sono/engine`);\n  return engine;\n}\n',
    line: 2,
  },
  {
    name: 'l’import dynamique d’un sous-chemin du moteur, en gabarit de chaîne',
    rule: ENGINE_BOUNDARY,
    file: VIEW_FILE,
    text: 'export const load = (): Promise<unknown> => import(`@labo-sono/engine/src/session`);\n',
  },
  {
    // De packages/app/src/plateau à packages/engine/src : trois niveaux à remonter.
    name: 'un chemin relatif vers packages/engine, en import dynamique et en gabarit de chaîne',
    rule: ENGINE_BOUNDARY,
    file: VIEW_FILE,
    text: 'export const load = (): Promise<unknown> => import(`../../../engine/src/index`);\n',
  },
  {
    // De packages/app/src/components/deep : quatre niveaux à remonter.
    name: 'un chemin relatif plus profond vers packages/engine, en gabarit de chaîne',
    rule: ENGINE_BOUNDARY,
    file: COMPONENT_FILE,
    text: 'export const load = (): Promise<unknown> => import(`../../../../engine/src/evaluate`);\n',
  },
  {
    name: 'un module de src/worker/ en import dynamique et en gabarit de chaîne',
    rule: ENGINE_BOUNDARY,
    file: VIEW_FILE,
    text: 'export const load = (): Promise<unknown> => import(`../worker/handleRequest`);\n',
  },
  // --- Partie 9.4, point 35 : argument qui n'est pas une chaîne littérale -----------------------
  {
    name: 'un import dynamique dont l’argument est une variable',
    rule: ENGINE_BOUNDARY,
    file: VIEW_FILE,
    text: "const target = '@labo-sono/engine';\nexport const load = (): Promise<unknown> => import(target);\n",
    line: 2,
  },
  {
    name: 'un import dynamique dont l’argument est un paramètre',
    rule: ENGINE_BOUNDARY,
    file: STORE_FILE,
    text: 'export const load = (target: string): Promise<unknown> => import(target);\n',
  },
  {
    name: 'un import dynamique dont l’argument est une concaténation',
    rule: ENGINE_BOUNDARY,
    file: VIEW_FILE,
    text: "export const load = (): Promise<unknown> => import('@labo-sono/' + 'engine');\n",
  },
  {
    name: 'un import dynamique dont l’argument est une concaténation avec une variable',
    rule: ENGINE_BOUNDARY,
    file: COMPONENT_FILE,
    text: "const scope = '@labo-sono/';\nexport const load = (): Promise<unknown> => import(scope + 'engine');\n",
    line: 2,
  },
  {
    name: 'un import dynamique dont l’argument est un gabarit de chaîne avec une expression',
    rule: ENGINE_BOUNDARY,
    file: VIEW_FILE,
    text: "const name = 'engine';\nexport const load = (): Promise<unknown> => import(`@labo-sono/${name}`);\n",
    line: 2,
  },
  {
    name: 'un import dynamique dont l’argument est un chemin relatif calculé',
    rule: ENGINE_BOUNDARY,
    file: VIEW_FILE,
    text: "const up = '../../../';\nexport const load = (): Promise<unknown> => import(`${up}engine/src/index`);\n",
    line: 2,
  },
  {
    name: 'un import dynamique dont l’argument est un appel de fonction',
    rule: ENGINE_BOUNDARY,
    file: VIEW_FILE,
    text: "const pick = (): string => '@labo-sono/engine';\nexport const load = (): Promise<unknown> => import(pick());\n",
    line: 2,
  },
];

const ALLOWED: Probe[] = [
  {
    name: 'un type du moteur',
    file: VIEW_FILE,
    text: "import type { ProjectDocument } from '@labo-sono/engine';\nexport type Saved = ProjectDocument;\n",
  },
  {
    name: 'un type du moteur, marqué dans la liste',
    file: VIEW_FILE,
    text: "import { type Action } from '@labo-sono/engine';\nexport type Sent = Action;\n",
  },
  {
    name: 'une constante en majuscules',
    file: VIEW_FILE,
    text: "import { CONNECTORS } from '@labo-sono/engine';\nexport const list = CONNECTORS;\n",
  },
  {
    name: 'une constante en majuscules, avec chiffres et tirets bas',
    file: COMPONENT_FILE,
    text: "import { SPL_AT_1_PA } from '@labo-sono/engine';\nexport const reference = SPL_AT_1_PA;\n",
  },
  {
    name: 'une constante et un type, ensemble',
    file: STORE_FILE,
    text: "import { SIGNAL_KINDS, type PortStatus } from '@labo-sono/engine';\nexport const kinds = SIGNAL_KINDS;\nexport type Status = PortStatus;\n",
  },
  {
    name: 'dans le Worker, une fonction du moteur',
    file: WORKER_FILE,
    text: "import { createSession, evaluate } from '@labo-sono/engine';\nexport const used = [createSession, evaluate];\n",
  },
  {
    name: 'dans le Worker, un autre module du Worker',
    file: WORKER_FILE,
    text: "import { handleRequest } from './handleRequest';\nexport const handle = handleRequest;\n",
  },
  // Un import dynamique n'est pas interdit en soi : une chaîne littérale qui ne mène ni au moteur
  // ni au Worker passe, écrite entre apostrophes ou en gabarit sans expression (point 35).
  {
    name: 'l’import dynamique d’un module de l’interface, en chaîne littérale',
    file: VIEW_FILE,
    text: "export const load = (): Promise<unknown> => import('./Inspector');\n",
  },
  {
    name: 'l’import dynamique d’un module de l’interface, en gabarit de chaîne sans expression',
    file: VIEW_FILE,
    text: 'export const load = (): Promise<unknown> => import(`./Inspector`);\n',
  },
  {
    // « ../engine/client » est le client du Worker, dans l'interface : ce n'est pas packages/engine.
    name: 'l’import dynamique du client du Worker, dans l’interface',
    file: VIEW_FILE,
    text: "export const load = (): Promise<unknown> => import('../engine/client');\n",
  },
];

describe('frontière avec le moteur : ce que la règle refuse', () => {
  for (const probe of REFUSED) {
    it(`refuse ${probe.name}`, async () => {
      const errors = await errorsOf(probe.text, probe.file);
      const line = probe.line ?? 1;
      const found = errors.filter((error) => error.line === line).map((error) => error.rule);
      expect(
        found,
        `la règle ${probe.rule} ne signale rien sur la ligne ${line} de :\n${probe.text}\nerreurs de cette ligne : ${found.join(', ') || 'aucune'}`,
      ).toContain(probe.rule);
    });
  }
});

describe('frontière avec le moteur : ce que la règle laisse passer', () => {
  for (const probe of ALLOWED) {
    it(`admet ${probe.name}`, async () => {
      expect(await errorsOf(probe.text, probe.file)).toEqual([]);
    });
  }

  // Témoin : le même texte, refusé dans une vue, passe dans le Worker. Le refus tient donc bien au
  // dossier du fichier, pas à la forme du texte.
  it('le même import d’une fonction est refusé dans une vue et admis dans le Worker', async () => {
    const text = "import { evaluate } from '@labo-sono/engine';\nexport const run = evaluate;\n";
    expect((await errorsOf(text, VIEW_FILE)).map((error) => error.rule)).toContain(
      RESTRICTED_IMPORTS,
    );
    expect(await errorsOf(text, WORKER_FILE)).toEqual([]);
  });
});
