// Tests d'acceptation du lot L1 : les 50 cas de référence (contrat du lot L1, parties 3 et 5 ;
// PRD, section 11, lot L1 : « 50 cas calculés à la main, retrouvés à 0,1 dB près »).
//
// Trois preuves :
//   1. les résultats attendus du paquet de contenu sont ceux du cahier validé par Hervé
//      (docs/lots/L1-cas-de-reference.json), valeur par valeur ;
//   2. chaque cas, calculé par le moteur (fonctions de conversion ou evaluate), retrouve le
//      résultat du cahier à 0,1 dB près ;
//   3. relancer le script qui écrit le cahier ne change aucun octet des deux fichiers.
//
// Les valeurs attendues viennent du cahier, calculé à la main et validé (D-028), jamais du moteur.
// Ce fichier vit dans les tests du paquet de contenu : il lit l'export « referenceCases » et
// appelle le moteur, ce que le verrou ESLint n'interdit qu'aux sources du paquet (src/).
import { execFileSync } from 'node:child_process';
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import * as prettier from 'prettier';
import { describe, expect, it } from 'vitest';
import {
  dbfsToDbu,
  dbuToDbfs,
  dbuToDbv,
  dbuToVolts,
  dbvToDbu,
  dbvToVolts,
  dividerLossDb,
  evaluate,
  parallelOhm,
  pascalToSpl,
  splToPascal,
  voltsToDbu,
  voltsToDbv,
} from '@labo-sono/engine';
import type { Catalog, InstallationState, PortRef, PortState } from '@labo-sono/engine';
import { engineSettings, referenceCases, referenceCasesSchema } from '@labo-sono/content';
import type { Probe, ReferenceCase } from '@labo-sono/content';

const repoDir = fileURLToPath(new URL('../../..', import.meta.url));
const dataFile = join(repoDir, 'packages/content/data/reference-cases.json');
const notebookJson = join(repoDir, 'docs/lots/L1-cas-de-reference.json');
const notebookMd = join(repoDir, 'docs/lots/L1-cas-de-reference.md');
const generator = join(repoDir, 'scripts/generate-l1-reference-cases.mjs');

// Tolérance du lot L1 (PRD, section 11) : 0,1 dB. Écrite ici en dur : elle ne dépend pas du
// fichier contrôlé.
const TOLERANCE_DB = 0.1;
// Alignement (PRD, section 6) : -18 dBFS correspond à 0 dBu, donc 0 dBFS correspond à +18 dBu.
const ALIGNMENT_DBU_AT_0_DBFS = 18;

const CASE_IDS = Array.from({ length: 50 }, (_unused, index) => index + 1);

// ---------------------------------------------------------------------------------------------
// Cahier validé
// ---------------------------------------------------------------------------------------------

interface NotebookResult {
  label: string;
  value: number;
  unit: string;
}
interface NotebookCase {
  id: number;
  title: string;
  results: NotebookResult[];
}
interface Notebook {
  tolerance: { value: number; unit: string };
  cases: NotebookCase[];
}

const notebook = JSON.parse(readFileSync(notebookJson, 'utf8')) as Notebook;

function notebookCase(id: number): NotebookCase {
  const found = notebook.cases.find((candidate) => candidate.id === id);
  if (found === undefined) {
    throw new Error(`cas ${id} absent du cahier`);
  }
  return found;
}

// ---------------------------------------------------------------------------------------------
// Lecture des cas du paquet de contenu
// ---------------------------------------------------------------------------------------------

function contentCase(id: number): ReferenceCase {
  expect(referenceCases, 'export « referenceCases » du paquet de contenu').toBeDefined();
  const found = referenceCases.cases.find((candidate) => candidate.id === id);
  if (found === undefined) {
    throw new Error(`cas ${id} absent de reference-cases.json`);
  }
  return found;
}

// Fonctions de conversion du moteur, par leur nom (contrat, partie 3, type ConversionName).
const CONVERSIONS: Record<string, (...args: number[]) => number> = {
  voltsToDbu,
  dbuToVolts,
  voltsToDbv,
  dbvToVolts,
  dbvToDbu,
  dbuToDbv,
  dbuToDbfs,
  dbfsToDbu,
  splToPascal,
  pascalToSpl,
  dividerLossDb,
  parallelOhm,
};

// « Fonctions du moteur appelées à la suite : le résultat d'une étape devient le premier argument
// de la suivante. »
function runSteps(steps: readonly { fn: string; args: readonly number[] }[]): number {
  expect(steps.length, 'un cas de conversion a au moins une étape').toBeGreaterThan(0);
  let previous: number | undefined;
  for (const step of steps) {
    const fn = CONVERSIONS[step.fn];
    if (typeof fn !== 'function') {
      throw new Error(`fonction de conversion « ${step.fn} » absente du moteur`);
    }
    previous = previous === undefined ? fn(...step.args) : fn(previous, ...step.args);
  }
  if (previous === undefined) {
    throw new Error('aucune étape calculée');
  }
  return previous;
}

type InstallationCase = Extract<ReferenceCase, { kind: 'installation' }>;

// « Les réglages utilisés pour calculer un cas sont ceux de engine-settings.json. »
//
// Lot L2 (contrat du lot L2, partie 2.2) : le catalogue porte « plans », devenu obligatoire. Un cas
// de référence n'a pas de plan : la liste est vide.
function catalogOfCase(testCase: InstallationCase): Catalog {
  return {
    equipment: testCase.equipment,
    cables: testCase.cables,
    sourceProfiles: testCase.sourceProfiles,
    settings: engineSettings,
    plans: [],
  };
}

function portState(state: InstallationState, ref: PortRef): PortState {
  const found = state.ports.find(
    (candidate) => candidate.device === ref.device && candidate.port === ref.port,
  );
  if (found === undefined) {
    throw new Error(`port ${ref.device}.${ref.port} absent de l'état calculé`);
  }
  return found;
}

function levelOf(state: InstallationState, ref: PortRef, value: 'peak' | 'mean'): number {
  const level = portState(state, ref)[value];
  if (level === null) {
    throw new Error(`aucun signal sur ${ref.device}.${ref.port}`);
  }
  return level;
}

// Lecture d'une sonde (contrat, partie 3, type Probe). Rend la grandeur et son unité.
function readProbe(state: InstallationState, probe: Probe): { value: number; unit: string } {
  if (probe.kind === 'level') {
    const port = portState(state, probe.port);
    if (port.unit === null) {
      throw new Error(`le port ${probe.port.device}.${probe.port.port} n'a pas de niveau audio`);
    }
    if (probe.origin === undefined) {
      return { value: levelOf(state, probe.port, probe.value), unit: port.unit };
    }
    const signal = port.signals.find((candidate) => candidate.origin === probe.origin);
    if (signal === undefined) {
      throw new Error(`aucun signal d'origine « ${probe.origin} » sur ce port`);
    }
    return { value: signal[probe.value], unit: port.unit };
  }
  if (probe.kind === 'difference') {
    return {
      value: levelOf(state, probe.port, probe.value) - levelOf(state, probe.minus, probe.value),
      unit: 'dB',
    };
  }
  return { value: probe.target - levelOf(state, probe.port, probe.value), unit: 'dB' };
}

// L'unité de la grandeur lue convient-elle au résultat attendu ? Un niveau (dBu, dBFS) se lit dans
// la même unité. Un résultat en dB est un écart (sondes « difference » et « gain-to-target ») ou
// une perte : « une perte de pont diviseur se lit comme le niveau d'un port alimenté par une source
// de 0 dBu à vide » (contrat, partie 3), donc comme un niveau en dBu.
function unitFits(read: string, expected: string): boolean {
  return read === expected || (expected === 'dB' && read === 'dBu');
}

// Calcule un cas par le moteur : une valeur par résultat attendu.
function compute(testCase: ReferenceCase): { value: number; unit: string }[] {
  if (testCase.kind === 'conversion') {
    // L'unité d'une conversion est celle du résultat attendu : une fonction ne rend qu'un nombre.
    return [{ value: runSteps(testCase.steps), unit: testCase.expected[0].unit }];
  }
  const state = evaluate(catalogOfCase(testCase), testCase.installation);
  return testCase.probes.map((probe) => readProbe(state, probe));
}

// ---------------------------------------------------------------------------------------------
// 1. Le contenu reprend le cahier
// ---------------------------------------------------------------------------------------------

describe('cahier validé (docs/lots/L1-cas-de-reference.json)', () => {
  it('le cahier compte exactement 50 cas, numérotés de 1 à 50 dans l’ordre', () => {
    expect(notebook.cases.map((entry) => entry.id)).toEqual(CASE_IDS);
    expect(notebook.tolerance).toEqual({ value: 0.1, unit: 'dB' });
  });

  it('chaque cas du cahier a un intitulé et au moins un résultat chiffré', () => {
    for (const entry of notebook.cases) {
      expect(entry.title.trim().length, `cas ${entry.id}`).toBeGreaterThan(0);
      expect(entry.results.length, `cas ${entry.id}`).toBeGreaterThan(0);
      for (const result of entry.results) {
        expect(Number.isFinite(result.value), `cas ${entry.id}`).toBe(true);
        expect(['dBu', 'dBV', 'dBFS', 'dB'], `cas ${entry.id}`).toContain(result.unit);
      }
    }
  });
});

describe('reference-cases.json : forme', () => {
  it('le fichier de données est validé par referenceCasesSchema', () => {
    const raw = JSON.parse(readFileSync(dataFile, 'utf8')) as unknown;
    expect(referenceCasesSchema.safeParse(raw).success).toBe(true);
  });

  it('referenceCasesSchema refuse un fichier vide, une liste, un fichier sans tolérance', () => {
    const raw = JSON.parse(readFileSync(dataFile, 'utf8')) as Record<string, unknown>;
    expect(referenceCasesSchema.safeParse({}).success).toBe(false);
    expect(referenceCasesSchema.safeParse([]).success).toBe(false);
    expect(referenceCasesSchema.safeParse({ cases: raw.cases }).success).toBe(false);
    expect(referenceCasesSchema.safeParse({ tolerance: raw.tolerance }).success).toBe(false);
  });

  it('referenceCasesSchema refuse un cas de genre inconnu ou une fonction de conversion inconnue', () => {
    const tolerance = { value: 0.1, unit: 'dB' };
    const expected = [{ label: 'Niveau', value: 0, unit: 'dBu' }];
    const conversion = {
      id: 1,
      title: 'Cas de test',
      kind: 'conversion',
      steps: [{ fn: 'voltsToDbu', args: [0.775] }],
      expected,
    };
    expect(
      referenceCasesSchema.safeParse({ tolerance, cases: [{ ...conversion, kind: 'guess' }] })
        .success,
    ).toBe(false);
    expect(
      referenceCasesSchema.safeParse({
        tolerance,
        cases: [{ ...conversion, steps: [{ fn: 'voltsToWatts', args: [1] }] }],
      }).success,
    ).toBe(false);
    expect(
      referenceCasesSchema.safeParse({
        tolerance,
        cases: [{ ...conversion, expected: [{ label: 'Niveau', value: 0, unit: 'dBm' }] }],
      }).success,
    ).toBe(false);
  });

  it('exactement 50 cas, triés, numérotés de 1 à 50', () => {
    expect(referenceCases.cases.map((entry) => entry.id)).toEqual(CASE_IDS);
  });

  it('la tolérance est celle du PRD : 0,1 dB', () => {
    expect(referenceCases.tolerance).toEqual({ value: 0.1, unit: 'dB' });
  });

  it('les données exportées sont gelées', () => {
    expect(Object.isFrozen(referenceCases)).toBe(true);
    expect(Object.isFrozen(referenceCases.cases)).toBe(true);
  });

  it.each(CASE_IDS)('cas %i : forme calculable', (id) => {
    const testCase = contentCase(id);
    expect(['conversion', 'installation']).toContain(testCase.kind);
    if (testCase.kind === 'conversion') {
      expect(testCase.steps.length).toBeGreaterThan(0);
      for (const step of testCase.steps) {
        expect(Object.keys(CONVERSIONS)).toContain(step.fn);
        expect(step.args.every((arg) => Number.isFinite(arg))).toBe(true);
      }
      expect(testCase.expected).toHaveLength(1);
    } else {
      // « probes[i] donne expected[i] »
      expect(testCase.probes.length).toBeGreaterThan(0);
      expect(testCase.probes).toHaveLength(testCase.expected.length);
      expect(testCase.installation.devices.length).toBeGreaterThan(0);
    }
  });
});

// Partie 7, point 19 : « les cas 24 et 25 sont des installations (les étapes de conversion ne
// savent pas les exprimer) ». Les cas 28, 33 et 45 ont leurs propres tests plus bas.
describe('genre imposé de certains cas (partie 7, point 19)', () => {
  it.each([24, 25, 28, 33, 45])('cas %i : calculé par installation', (id) => {
    expect(contentCase(id).kind).toBe('installation');
  });
});

describe('les résultats attendus du contenu sont ceux du cahier, valeur par valeur', () => {
  it.each(CASE_IDS)('cas %i : intitulé et résultats attendus recopiés du cahier', (id) => {
    const testCase = contentCase(id);
    const reference = notebookCase(id);
    expect(testCase.title).toBe(reference.title);
    // Même ordre, mêmes libellés, mêmes valeurs à 4 décimales, mêmes unités.
    expect(JSON.parse(JSON.stringify(testCase.expected))).toStrictEqual(reference.results);
  });
});

// ---------------------------------------------------------------------------------------------
// 2. Le moteur retrouve le cahier
// ---------------------------------------------------------------------------------------------

describe('les 50 cas, calculés par le moteur, retrouvent le cahier à 0,1 dB près', () => {
  it.each(CASE_IDS)('cas %i', (id) => {
    const reference = notebookCase(id);
    const computed = compute(contentCase(id));
    expect(computed).toHaveLength(reference.results.length);
    reference.results.forEach((expected, index) => {
      const actual = computed[index];
      if (actual === undefined) {
        throw new Error(`résultat ${index + 1} non calculé`);
      }
      expect(Number.isFinite(actual.value), `${expected.label} : nombre fini`).toBe(true);
      expect(
        unitFits(actual.unit, expected.unit),
        `${expected.label} : grandeur lue en ${actual.unit}, résultat attendu en ${expected.unit}`,
      ).toBe(true);
      expect(
        Math.abs(actual.value - expected.value),
        `${expected.label} : ${actual.value} calculé, ${expected.value} ${expected.unit} attendu`,
      ).toBeLessThanOrEqual(TOLERANCE_DB);
    });
  });

  it('le calcul des 50 cas est déterministe : deux passes donnent le même JSON', () => {
    const pass = (): string => JSON.stringify(CASE_IDS.map((id) => compute(contentCase(id))));
    expect(pass()).toBe(pass());
  });

  it('un cas calculé par installation ne modifie pas ses données', () => {
    const before = JSON.stringify(referenceCases);
    for (const id of CASE_IDS) {
      compute(contentCase(id));
    }
    expect(JSON.stringify(referenceCases)).toBe(before);
  });
});

// Cahier, cas 45 : +20 dBu à l'entrée du convertisseur ; 0 dBFS correspond à +18 dBu.
//   20 - 18 = +2 dBFS, au-dessus de la pleine échelle : le niveau est borné à 0 dBFS et le port
//   est en saturation.
describe('cas 45 : écrêtage du convertisseur', () => {
  it('le cas est calculé par installation et sa sonde lit le niveau d’un port numérique', () => {
    const testCase = contentCase(45);
    expect(testCase.kind).toBe('installation');
    if (testCase.kind !== 'installation') {
      return;
    }
    expect(testCase.probes[0]?.kind).toBe('level');
  });

  it('le port lu est en saturation (« clipping »), à 0 dBFS, et son signal est marqué écrêté', () => {
    const testCase = contentCase(45);
    if (testCase.kind !== 'installation') {
      throw new Error('le cas 45 doit être calculé par installation');
    }
    const probe = testCase.probes[0];
    if (probe === undefined) {
      throw new Error('le cas 45 doit avoir une sonde');
    }
    const state = evaluate(catalogOfCase(testCase), testCase.installation);
    const port = portState(state, probe.port);
    expect(port.unit).toBe('dBFS');
    expect(port.status).toBe('clipping');
    expect(Math.abs((port.peak ?? Number.NaN) - 0)).toBeLessThanOrEqual(TOLERANCE_DB);
    expect(port.signals.length).toBeGreaterThan(0);
    expect(port.signals.every((signal) => signal.clipped)).toBe(true);
  });
});

// Contrat, partie 5 : « Les cas 28 et 33 du cahier ("gain nécessaire") se lisent par une sonde
// gain-to-target ; un test complémentaire règle le gain à la valeur attendue et contrôle que le
// niveau atteint la cible à 0,1 dB près. »
//
// Cas 28 : cible de 0 dBu après le gain ; gain attendu : 52,5933 dB.
//   niveau avant le gain : -51,7654 - 0,8279 = -52,5933 dBu ; -52,5933 + 52,5933 = 0 dBu
// Cas 33 : cible de crête à -12 dBFS, soit -12 + 18 = +6 dBu avant conversion ; gain attendu :
//   44,5933 dB.
//   crête avant le gain : -51,7654 + 14 - 0,8279 = -38,5933 dBu ; -38,5933 + 44,5933 = +6 dBu
describe('cas 28 et 33 : le gain attendu, une fois réglé, amène le niveau à la cible', () => {
  it.each([
    { id: 28, targetDbu: 0, gainDb: 52.5933 },
    { id: 33, targetDbu: 6, gainDb: 44.5933 },
  ])('cas $id : gain de $gainDb dB, cible de $targetDbu dBu', ({ id, targetDbu, gainDb }) => {
    const testCase = contentCase(id);
    if (testCase.kind !== 'installation') {
      throw new Error(`le cas ${id} doit être calculé par installation`);
    }
    const probe = testCase.probes[0];
    if (probe === undefined || probe.kind !== 'gain-to-target') {
      throw new Error(`le cas ${id} doit se lire par une sonde « gain-to-target »`);
    }
    // La cible de la sonde est exprimée dans l'unité du port lu, placé avant l'étage de gain.
    expect(probe.target).toBeCloseTo(targetDbu, 6);
    expect(notebookCase(id).results[0]?.value).toBe(gainDb);

    // Étage de gain réglable qui part du port lu.
    const instance = testCase.installation.devices.find(
      (candidate) => candidate.id === probe.port.device,
    );
    const def = testCase.equipment.find((candidate) => candidate.id === instance?.def);
    const path = def?.paths.find(
      (candidate) =>
        candidate.from === probe.port.port &&
        candidate.coupling === 'active' &&
        candidate.stages.some((stage) => stage.kind === 'gain' && typeof stage.db === 'object'),
    );
    if (instance === undefined || def === undefined || path === undefined) {
      throw new Error(
        `cas ${id} : la sonde doit être placée à l'entrée d'un étage de gain réglable`,
      );
    }
    const gainStage = path.stages.find((stage) => stage.kind === 'gain');
    if (gainStage === undefined || gainStage.kind !== 'gain' || typeof gainStage.db !== 'object') {
      throw new Error(`cas ${id} : étage de gain réglable introuvable`);
    }
    const gainParam = gainStage.db.param;

    // Copie modifiable de l'installation, gain réglé à la valeur attendue.
    const installation = JSON.parse(
      JSON.stringify(testCase.installation),
    ) as typeof testCase.installation;
    const tuned = installation.devices.find((candidate) => candidate.id === instance.id);
    if (tuned === undefined) {
      throw new Error('appareil introuvable dans la copie');
    }
    tuned.params[gainParam] = gainDb;

    const state = evaluate(catalogOfCase(testCase), installation);
    const output = portState(state, { device: instance.id, port: path.to });
    const reached = output[probe.value];
    if (reached === null) {
      throw new Error(`cas ${id} : aucun signal après l'étage de gain`);
    }
    // Niveau visé à la sortie de l'étage : la cible, exprimée dans l'unité du port de sortie.
    let wanted = output.unit === 'dBFS' ? targetDbu - ALIGNMENT_DBU_AT_0_DBFS : targetDbu;
    // Si la sortie analogique est chargée, la cible « après le gain » subit le pont diviseur.
    if (output.unit === 'dBu' && output.loadOhm !== null) {
      const outputOhm = def.ports.find((candidate) => candidate.id === path.to)?.impedanceOhm ?? 0;
      wanted += 20 * Math.log10(output.loadOhm / (outputOhm + output.loadOhm));
    }
    expect(
      Math.abs(reached - wanted),
      `cas ${id} : ${reached} ${String(output.unit)} atteint, ${wanted} visé`,
    ).toBeLessThanOrEqual(TOLERANCE_DB);

    // La sonde est placée avant l'étage de gain : sa lecture ne dépend pas du réglage.
    const stillNeeded = readProbe(state, probe).value;
    expect(Math.abs(stillNeeded - gainDb)).toBeLessThanOrEqual(TOLERANCE_DB);
  });
});

// ---------------------------------------------------------------------------------------------
// 3. Le cahier se régénère à l'identique
// ---------------------------------------------------------------------------------------------

// « pnpm cases:l1 » lance le script, puis Prettier sur les deux fichiers. Le test rejoue ces deux
// étapes dans un dossier temporaire et compare aux fichiers du dépôt : aucun fichier du dépôt
// n'est écrit.
describe('cahier : relancer le script ne change aucun fichier', () => {
  async function formatted(file: string, text: string): Promise<string> {
    const config = await prettier.resolveConfig(file);
    return prettier.format(text, { ...config, filepath: file });
  }

  it('le script et Prettier redonnent, octet pour octet, les deux fichiers du dépôt', async () => {
    const workDir = mkdtempSync(join(tmpdir(), 'labo-sono-cahier-'));
    try {
      mkdirSync(join(workDir, 'scripts'));
      mkdirSync(join(workDir, 'docs', 'lots'), { recursive: true });
      const script = join(workDir, 'scripts', 'generate-l1-reference-cases.mjs');
      copyFileSync(generator, script);
      execFileSync(process.execPath, [script], { cwd: workDir, stdio: 'pipe' });

      const outDir = join(workDir, 'docs', 'lots');
      expect(readdirSync(outDir).sort()).toEqual([
        'L1-cas-de-reference.json',
        'L1-cas-de-reference.md',
      ]);
      for (const committed of [notebookJson, notebookMd]) {
        const name = basename(committed);
        const regenerated = await formatted(committed, readFileSync(join(outDir, name), 'utf8'));
        expect(regenerated === readFileSync(committed, 'utf8'), name).toBe(true);
      }
    } finally {
      rmSync(workDir, { recursive: true, force: true });
    }
  });

  it('les deux fichiers du dépôt sont déjà à la mise en forme de Prettier', async () => {
    for (const committed of [notebookJson, notebookMd]) {
      const text = readFileSync(committed, 'utf8');
      expect((await formatted(committed, text)) === text, committed).toBe(true);
    }
  });
});
