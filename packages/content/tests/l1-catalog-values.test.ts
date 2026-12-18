// Tests d'acceptation du lot L1 : valeurs chiffrées du catalogue réel (contrat du lot L1,
// partie 8, point 41 ; D-036).
//
// « Un tableau de test fixe chaque valeur chiffrée de equipment.json, source-profiles.json et
// engine-settings.json d'après docs/lots/L1-hypotheses.md. »
//
// Les tableaux ci-dessous sont recopiés à la main du document (version du 14/12/2026, parties 1
// à 4) et de la décision D-028 pour les réglages du moteur. Ils ne sont jamais lus dans les
// fichiers contrôlés. Un écart entre un fichier et ces tableaux est à signaler au chef de projet :
// on ne corrige ni le tableau ni la donnée sans revenir au document.
//
// Correspondance des mots du document avec les valeurs du contrat (partie 2.2) pour le 48 V :
// « sans effet » : tolerated ; « nécessaire » : required ; « danger » : danger.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { engineSettings } from '@labo-sono/content';

const dataDir = fileURLToPath(new URL('../data', import.meta.url));

// ---------------------------------------------------------------------------------------------
// Outils
// ---------------------------------------------------------------------------------------------

type JsonObject = Record<string, unknown>;

function isRecord(value: unknown): value is JsonObject {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function listOf(value: unknown): JsonObject[] {
  return Array.isArray(value) ? (value as unknown[]).filter(isRecord) : [];
}

function readJson(file: string): unknown {
  return JSON.parse(readFileSync(join(dataDir, file), 'utf8')) as unknown;
}

const equipmentFile = listOf(readJson('equipment.json'));
const profilesFile = listOf(readJson('source-profiles.json'));
const settingsFile = readJson('engine-settings.json');

function equipmentOf(id: string): JsonObject {
  const found = equipmentFile.find((item) => item.id === id);
  if (found === undefined) {
    throw new Error(`équipement absent de equipment.json : ${id}`);
  }
  return found;
}

// Valeurs soumises à la règle D-012 (contrat, partie 7, point 15), relevées dans la donnée :
//   ports.<id>.nominalLevel, maxLevel, impedanceOhm, sensitivity, powerW ;
//   generators.<rang>.maxSplDb.
// Les valeurs des étages (gain fixe, atténuateur, transformateur) sont relevées à part, par
// chemin interne, sans dépendre du rang de l'étage dans le chemin.
const PORT_VALUE_FIELDS = ['nominalLevel', 'maxLevel', 'impedanceOhm', 'sensitivity', 'powerW'];

function portAndGeneratorValues(item: JsonObject): Record<string, unknown> {
  const found: Record<string, unknown> = {};
  for (const port of listOf(item.ports)) {
    for (const field of PORT_VALUE_FIELDS) {
      if (port[field] !== undefined) {
        found[`ports.${String(port.id)}.${field}`] = port[field];
      }
    }
  }
  listOf(item.generators).forEach((generator, index) => {
    if (generator.maxSplDb !== undefined) {
      found[`generators.${index}.maxSplDb`] = generator.maxSplDb;
    }
  });
  return found;
}

// Étages chiffrés d'un équipement : « <entrée> > <sortie> : <genre> <valeur> », triés.
function stageValues(item: JsonObject): string[] {
  const found: string[] = [];
  for (const path of listOf(item.paths)) {
    for (const stage of listOf(path.stages)) {
      for (const field of ['db', 'ratio']) {
        if (typeof stage[field] === 'number') {
          found.push(
            `${String(path.from)} > ${String(path.to)} : ${String(stage.kind)} ${String(stage[field])}`,
          );
        }
      }
    }
  }
  return found.sort();
}

// Besoin de 48 V déclaré par les ports : « <port> : <besoin> ».
function phantomNeeds(item: JsonObject): string[] {
  return listOf(item.ports)
    .filter((port) => port.phantom !== undefined)
    .map((port) => `${String(port.id)} : ${String(port.phantom)}`);
}

// ---------------------------------------------------------------------------------------------
// Tableaux recopiés du document
// ---------------------------------------------------------------------------------------------

interface ExpectedEquipment {
  // Valeurs des ports et des générateurs, désignées par leur chemin.
  values: Record<string, unknown>;
  // Étages chiffrés, écrits comme stageValues().
  stages: string[];
  // Besoin de 48 V des ports. Un besoin « tolerated » peut aussi être laissé absent : c'est la
  // valeur par défaut (contrat, partie 2.2).
  phantom: string[];
}

const mvPa = (value: number): JsonObject => ({ value, unit: 'mV/Pa' });
const dbu = (value: number): JsonObject => ({ value, unit: 'dBu' });

// L1-hypotheses.md, partie 3, « Microphones génériques » : sensibilité, impédance, 48 V, SPL
// maximal (« non limité » : aucune valeur dans la donnée).
function microphone(
  sensitivityMvPa: number,
  impedanceOhm: number,
  phantom: 'tolerated' | 'required' | 'danger',
  maxSplDb?: number,
): ExpectedEquipment {
  return {
    values: {
      'ports.out.sensitivity': mvPa(sensitivityMvPa),
      'ports.out.impedanceOhm': impedanceOhm,
      ...(maxSplDb === undefined ? {} : { 'generators.0.maxSplDb': maxSplDb }),
    },
    stages: [],
    phantom: [`out : ${phantom}`],
  };
}

// L1-hypotheses.md, partie 2, « Sources électriques » : impédance de sortie. Les niveaux sont dans
// les profils de source.
function electricSource(impedanceOhm: number): ExpectedEquipment {
  return { values: { 'ports.out.impedanceOhm': impedanceOhm }, stages: [], phantom: [] };
}

const EXPECTED_EQUIPMENT: Record<string, ExpectedEquipment> = {
  // Partie 3 du document, ligne par ligne.
  'mic-dynamic-vocal': microphone(1.85, 300, 'tolerated'),
  'mic-dynamic-instrument': microphone(1.5, 150, 'tolerated', 160),
  'mic-condenser-small': microphone(10, 150, 'required', 130),
  'mic-condenser-large': microphone(25, 150, 'required', 130),
  'mic-ribbon': microphone(0.5, 300, 'danger'),
  'mic-lavalier': microphone(19, 140, 'required', 126),
  'mic-headset': microphone(6, 100, 'required', 134),
  'mic-boundary': microphone(3.8, 150, 'required', 155),
  'mic-gooseneck': microphone(18, 180, 'required', 124),

  // Partie 4 : « DI passive : transformateur 10:1 ». Son impédance d'entrée est calculée, elle
  // n'est pas une donnée (contrat, partie 8, point 35).
  'di-passive': { values: {}, stages: ['in > out : transformer 10'], phantom: [] },
  // Partie 4 : « DI active : entrée 1 MΩ ; gain unité (0 dB) ; atténuateur 0, -20 ou -40 dB ;
  // niveau maximal +9 dBu ; sortie 150 Ω » ; « 48 V nécessaire ». Le niveau maximal est porté par
  // la sortie : avec l'atténuateur, l'entrée admet +29 puis +49 dBu, comme l'écrit le document.
  // L'atténuateur est un paramètre : ses bornes sont fixées plus bas.
  'di-active': {
    values: {
      'ports.in.impedanceOhm': 1000000,
      'ports.out.maxLevel': dbu(9),
      'ports.out.impedanceOhm': 150,
    },
    stages: ['in > out : gain 0'],
    phantom: ['out : required'],
  },

  // Partie 2 du document, colonne « Impédance de sortie ».
  'electric-guitar-passive': electricSource(10000),
  'electric-bass-passive': electricSource(10000),
  'electric-bass-active': electricSource(1000),
  keyboard: electricSource(100),
  'line-player': electricSource(1000),
  smartphone: electricSource(10),

  // Partie 4 : « une sortie directe et une sortie isolée par transformateur 1:1 ».
  'splitter-passive': { values: {}, stages: ['in > iso : transformer 1'], phantom: [] },

  // Partie 4 : « entrée micro d'une console : 2 kΩ » ; « sortie ligne professionnelle : 100 Ω ;
  // niveau nominal +4 dBu ; niveau maximal +22 dBu ».
  'input-mic': {
    values: {
      'ports.in.impedanceOhm': 2000,
      'ports.out.nominalLevel': dbu(4),
      'ports.out.maxLevel': dbu(22),
      'ports.out.impedanceOhm': 100,
    },
    stages: [],
    phantom: [],
  },
  // Partie 4 : « entrée ligne : 10 kΩ ; niveau maximal +22 dBu » ; même sortie ligne.
  'input-line': {
    values: {
      'ports.in.impedanceOhm': 10000,
      'ports.in.maxLevel': dbu(22),
      'ports.out.nominalLevel': dbu(4),
      'ports.out.maxLevel': dbu(22),
      'ports.out.impedanceOhm': 100,
    },
    stages: [],
    phantom: [],
  },
};

// L1-hypotheses.md, parties 1 et 2 : unité, niveau moyen faible, moyen, fort, facteur de crête.
// Acoustique : dB SPL à 1 m. Électrique : niveau à vide.
type ProfileRow = [
  id: string,
  unit: string,
  low: number,
  medium: number,
  high: number,
  crestDb: number,
];

const EXPECTED_PROFILES: ProfileRow[] = [
  // Partie 1, « Voix et instruments ».
  ['spoken-voice', 'dB SPL', 54, 60, 72, 14],
  ['sung-voice', 'dB SPL', 70, 77, 84, 14],
  ['guitar-amp', 'dB SPL', 90, 100, 110, 10],
  ['bass-amp', 'dB SPL', 90, 100, 110, 10],
  ['acoustic-guitar', 'dB SPL', 60, 70, 80, 18],
  ['piano', 'dB SPL', 67, 77, 87, 18],
  ['saxophone', 'dB SPL', 76, 87, 90, 18],
  ['trumpet', 'dB SPL', 76, 90, 95, 18],
  ['violin', 'dB SPL', 54, 78, 86, 18],
  ['double-bass', 'dB SPL', 64, 81, 86, 18],
  // Partie 1, « Batterie ».
  ['snare-drum', 'dB SPL', 80, 90, 100, 20],
  ['tom', 'dB SPL', 70, 80, 90, 20],
  ['cymbals', 'dB SPL', 65, 75, 85, 20],
  ['kick-drum', 'dB SPL', 74, 84, 94, 20],
  // Partie 2, « Sources électriques ».
  ['electric-guitar-passive', 'dBu', -30, -20, -10, 10],
  ['electric-bass-passive', 'dBu', -30, -20, -10, 10],
  ['electric-bass-active', 'dBu', -20, -10, 0, 10],
  ['keyboard', 'dBu', -20, -10, 0, 10],
  ['line-player', 'dBV', -20, -10, 0, 10],
  ['smartphone', 'dBu', -34, -24, -14, 10],
];

// D-028 (réponses d'Hervé du 14/12/2026) et PRD, section 6 :
//   alignement : -18 dBFS correspond à 0 dBu, donc 0 dBFS correspond à +18 dBu (EBU R 68) ;
//   fenêtre cible numérique : -18 à -6 dBFS (PRD) ; analogique : 0 à +9 dBu (réponse A) ;
//   « trop faible » sous -18 dBFS (réponse C) ; liaison asymétrique signalée au-delà de 6 m
//   (réponse E) ; charge d'au moins 5 fois l'impédance de la source (réponse F) ; loi en 1/r
//   jusqu'à 0,05 m (réponse G).
//
// Lot L2 (contrat du lot L2, parties 7.4 et 8, point 18 ; D-042) : trois réglages s'ajoutent, validés
// par Hervé le 17/12/2026 : défaut d'impédance au rapport 1, visée jusqu'à 10 m, grille de 0,25 m.
// Le fichier passe de sept à dix réglages.
const EXPECTED_SETTINGS = {
  alignmentDbuAt0Dbfs: 18,
  targetPeakDbfs: { min: -18, max: -6 },
  targetPeakDbu: { min: 0, max: 9 },
  lowPeakBelowDbfs: -18,
  unbalancedMaxLengthM: 6,
  minLoadToSourceRatio: 5,
  minDistanceM: 0.05,
  impedanceFaultRatio: 1,
  maxAimDistanceM: 10,
  gridM: 0.25,
};

// Lot L2 (contrat du lot L2, parties 7.1 et 8, points 17 et 18) : neuf équipements s'ajoutent à la
// suite de ceux du lot L1, dans cet ordre. Leurs valeurs sont fixées par l2-catalog-values.test.ts.
const L2_EQUIPMENT = [
  'input-instrument',
  'input-consumer',
  'computer',
  'stagebox-analog',
  'splitter-active',
  'amp-2ch',
  'speaker-passive',
  'monitor-passive',
  'speaker-active',
];

// ---------------------------------------------------------------------------------------------
// Tests
// ---------------------------------------------------------------------------------------------

describe('point 41 : valeurs de equipment.json, d’après L1-hypotheses.md', () => {
  // Lot L2 (partie 8, point 18) : ce test attendait les vingt équipements du tableau et aucun
  // autre. Le catalogue passe à 29 équipements : les vingt du tableau restent en tête, les neuf du
  // lot L2 suivent.
  it('le fichier contient les vingt équipements du tableau, puis les neuf du lot L2, et aucun autre', () => {
    const ids = equipmentFile.map((item) => String(item.id));
    expect(Object.keys(EXPECTED_EQUIPMENT)).toHaveLength(20);
    expect(ids).toHaveLength(29);
    expect(ids.slice(0, 20).sort()).toEqual(Object.keys(EXPECTED_EQUIPMENT).sort());
    expect(ids.slice(20)).toEqual(L2_EQUIPMENT);
  });

  describe.each(Object.entries(EXPECTED_EQUIPMENT))('%s', (id, expected) => {
    it('valeurs des ports et des générateurs : celles du document, et aucune autre', () => {
      expect(portAndGeneratorValues(equipmentOf(id))).toEqual(expected.values);
    });

    it('étages chiffrés : ceux du document, et aucun autre', () => {
      expect(stageValues(equipmentOf(id))).toEqual([...expected.stages].sort());
    });

    it('besoin de 48 V : celui du document', () => {
      const declared = phantomNeeds(equipmentOf(id)).filter(
        (need) => !need.endsWith(' : tolerated'),
      );
      const wanted = expected.phantom.filter((need) => !need.endsWith(' : tolerated'));
      expect(declared).toEqual(wanted);
    });
  });

  // Partie 4 : « atténuateur 0, -20 ou -40 dB ». Trois positions : bornes -40 et 0, pas de 20,
  // position de repos 0 (« DI active sans atténuateur », partie 5).
  it('boîte de direct active : atténuateur à trois positions, 0, -20 et -40 dB', () => {
    const params = listOf(equipmentOf('di-active').params);
    const attenuator = params.find((param) => param.id === 'attenuation');
    expect(attenuator).toMatchObject({
      kind: 'number',
      min: -40,
      max: 0,
      step: 20,
      default: 0,
      unit: 'dB',
    });
  });

  // Partie 4 : le splitter a une sortie directe, sans étage, et une sortie isolée.
  it('splitter passif : la sortie directe ne porte aucun étage', () => {
    const paths = listOf(equipmentOf('splitter-passive').paths);
    const direct = paths.find((path) => path.to === 'direct');
    expect(direct).toBeDefined();
    expect(direct?.stages).toEqual([]);
    expect(paths.map((path) => `${String(path.from)} > ${String(path.to)}`).sort()).toEqual([
      'in > direct',
      'in > iso',
    ]);
  });

  // Gain des deux entrées génériques : 0 dB au repos, sans bornes ni pas. Le document ne donne pas
  // cette valeur ; elle est fixée ici à la demande du chef de projet, après le contrôle final du
  // relecteur. Sans bornes, le moteur ne refuse aucun gain (contrat, partie 8, point 29), ce que
  // demandent les sondes de gain des cas de référence 28 et 33 (partie 7, point 19).
  it.each(['input-mic', 'input-line'])('%s : gain de 0 dB au repos, sans bornes', (id) => {
    const gain = listOf(equipmentOf(id).params).find((param) => param.id === 'gain');
    expect(gain).toMatchObject({ kind: 'number', default: 0, unit: 'dB' });
    expect(gain?.min).toBeUndefined();
    expect(gain?.max).toBeUndefined();
    expect(gain?.step).toBeUndefined();
  });

  // Les paramètres chiffrés du catalogue : l'atténuateur de la boîte de direct active et le gain
  // des deux entrées génériques, fixés ci-dessus. Un nouveau paramètre chiffré doit entrer dans ce
  // tableau.
  //
  // Lot L2 (parties 7.1 et 8, point 18) : s'ajoutent le gain des deux entrées provisoires
  // (« comme input-line ») et les deux atténuateurs de l'ampli, fixés par
  // l2-catalog-values.test.ts.
  it('aucun autre paramètre chiffré que les atténuateurs et le gain des entrées', () => {
    const numeric = equipmentFile.flatMap((item) =>
      listOf(item.params)
        .filter((param) => param.kind === 'number')
        .map((param) => `${String(item.id)}.${String(param.id)}`),
    );
    expect(numeric.sort()).toEqual([
      'amp-2ch.attenuation-1',
      'amp-2ch.attenuation-2',
      'di-active.attenuation',
      'input-consumer.gain',
      'input-instrument.gain',
      'input-line.gain',
      'input-mic.gain',
    ]);
  });
});

describe('point 41 : valeurs de source-profiles.json, d’après L1-hypotheses.md', () => {
  // Lot L2 (parties 7.1 et 8, point 18) : ce test attendait les 20 profils du tableau et aucun
  // autre. Le profil « computer » s'ajoute à la suite : 21 profils. Ses valeurs sont fixées par
  // l2-catalog-values.test.ts.
  it('le fichier contient les 20 profils du tableau, puis « computer », et aucun autre', () => {
    const ids = profilesFile.map((profile) => String(profile.id));
    expect(EXPECTED_PROFILES).toHaveLength(20);
    expect(ids).toHaveLength(21);
    expect(ids.slice(0, 20).sort()).toEqual(EXPECTED_PROFILES.map(([id]) => id).sort());
    expect(ids.slice(20)).toEqual(['computer']);
  });

  it.each(EXPECTED_PROFILES)(
    '%s : unité %s, niveaux moyens %d, %d et %d, facteur de crête %d dB',
    (id, unit, low, medium, high, crestDb) => {
      const profile = profilesFile.find((candidate) => candidate.id === id);
      expect(profile, `profil absent : ${id}`).toBeDefined();
      expect(profile?.unit).toBe(unit);
      expect(profile?.mean).toEqual({ low, medium, high });
      expect(profile?.crestDb).toBe(crestDb);
      expect(profile?.kind).toBe(unit === 'dB SPL' ? 'acoustic' : 'electric');
    },
  );
});

describe('point 41 : valeurs de engine-settings.json, d’après D-028 et D-042', () => {
  it('le fichier contient les dix réglages, et aucun autre', () => {
    expect(isRecord(settingsFile)).toBe(true);
    expect(Object.keys(isRecord(settingsFile) ? settingsFile : {}).sort()).toEqual(
      Object.keys(EXPECTED_SETTINGS).sort(),
    );
  });

  it.each(Object.entries(EXPECTED_SETTINGS))('%s', (key, expected) => {
    const entry = isRecord(settingsFile) ? settingsFile[key] : undefined;
    expect(isRecord(entry) ? entry.value : undefined).toEqual(expected);
  });

  it('l’export « engineSettings » rend ces mêmes valeurs, à plat', () => {
    expect(engineSettings).toEqual(EXPECTED_SETTINGS);
  });
});
