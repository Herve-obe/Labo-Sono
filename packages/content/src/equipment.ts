// Équipements.
//
// PRD, section 4 : « Chacun est décrit par un fichier de données : des ports typés, des paramètres
// et un comportement. Ajouter un appareil ne demande donc pas de code. »
// Description d'un port (même section) : « connecteur, sens (entrée, sortie, bidirectionnel),
// nature du signal [...], symétrie, niveau nominal et maximal, impédance, sensibilité ou puissance
// selon le cas ».
//
// PRD, section 6, « Valeurs de référence » : une valeur sans source officielle (sensibilité d'un
// micro générique, par exemple) est une hypothèse du simulateur. Chaque hypothèse est déclarée
// dans « assumptions », avec le chemin du champ concerné et une note reprise dans le Mémo.
//
// Contrat du lot L1, partie 2.2 : un équipement décrit aussi ses chemins internes (du port
// d'entrée au port de sortie, étage par étage), ses générateurs (capsule d'un micro, source
// électrique) et l'alimentation fantôme qu'il fournit. Le moteur calcule à partir de ces seules
// données.
//
// Règle D-012 (contrat du lot L1, partie 7, points 14 à 16) : toute valeur chiffrée technique est
// couverte par une hypothèse (« assumptions ») ou rattachée à une valeur de référence du PRD
// (« references »). Voir sourcing.ts.
//
// Les types du domaine vivent dans le moteur : les schémas de ce fichier décrivent exactement
// PortDef, ParamDef, Stage, InternalPath, GeneratorDef, PhantomSupply et EquipmentDef, ce que la
// compilation vérifie (voir EngineConformity).
import {
  CONNECTOR_GENDERS,
  CONNECTORS,
  COUPLINGS,
  EFFORTS,
  EQUIPMENT_FAMILIES,
  LEVEL_UNITS,
  PHANTOM_NEEDS,
  PORT_DIRECTIONS,
  SENSITIVITY_UNITS,
  SIGNAL_KINDS,
} from '@labo-sono/engine';
import type {
  EquipmentDef,
  GeneratorDef,
  InternalPath,
  Level,
  ParamDef,
  ParamRef,
  PhantomSupply,
  PortDef,
  Sensitivity,
  Stage,
} from '@labo-sono/engine';
import { z } from 'zod';
import equipmentJson from '../data/equipment.json';
import { kebabIdSchema, textSchema } from './common';
import type { Expect, SameType } from './common';
import { parseCollection } from './parse';
import { assumptionSchema, checkSourcing, valueReferenceSchema } from './sourcing';
import type { SourcedValue } from './sourcing';

const levelSchema = z.strictObject({
  value: z.number(),
  unit: z.enum(LEVEL_UNITS),
}) satisfies z.ZodType<Level>;

const sensitivitySchema = z
  .strictObject({
    value: z.number(),
    unit: z.enum(SENSITIVITY_UNITS),
  })
  .refine((sensitivity) => sensitivity.unit !== 'mV/Pa' || sensitivity.value > 0, {
    // Le niveau de sortie d'un micro se calcule par un logarithme de sa sensibilité.
    error: 'Sensibilité invalide : une valeur en mV/Pa est strictement positive',
    path: ['value'],
  }) satisfies z.ZodType<Sensitivity>;

export const portSchema = z
  .strictObject({
    // Identifiant unique dans l'équipement.
    id: kebabIdSchema,
    label: textSchema,
    connector: z.enum(CONNECTORS),
    gender: z.enum(CONNECTOR_GENDERS).optional(),
    direction: z.enum(PORT_DIRECTIONS),
    signal: z.enum(SIGNAL_KINDS),
    // Symétrie. Absent : le port est tenu pour asymétrique (contrat du lot L1, partie 7, point 7).
    balanced: z.boolean().optional(),
    nominalLevel: levelSchema.optional(),
    maxLevel: levelSchema.optional(),
    impedanceOhm: z.number().positive().optional(),
    sensitivity: sensitivitySchema.optional(),
    powerW: z.number().positive().optional(),
    // Besoin de 48 V d'une sortie : nécessaire, toléré (valeur par défaut) ou dangereux.
    phantom: z.enum(PHANTOM_NEEDS).optional(),
  })
  .refine((port) => port.phantom === undefined || port.direction !== 'in', {
    // Le 48 V arrive par le câble sur la sortie de l'appareil alimenté (micro, boîte de direct).
    // Une entrée qui fournit le 48 V se déclare dans « phantomSupplies ».
    error: 'Champ réservé à une sortie : le besoin de 48 V se déclare sur le port alimenté',
    path: ['phantom'],
  }) satisfies z.ZodType<PortDef>;

// Paramètre réglable. Le moteur le décrit par un seul type, quel que soit son genre : les règles
// qui lient le genre aux autres champs sont vérifiées ici.
const NUMBER_ONLY_FIELDS = ['min', 'max', 'step', 'unit'] as const;

const paramSchema = z
  .strictObject({
    // Identifiant unique dans l'équipement.
    id: kebabIdSchema,
    label: textSchema,
    kind: z.enum(['boolean', 'number', 'enum']),
    default: z.union([z.boolean(), z.number(), z.string()]),
    // Bornes, pas et unité : pour le genre « number ».
    min: z.number().optional(),
    max: z.number().optional(),
    step: z.number().positive().optional(),
    unit: textSchema.optional(),
    // Choix possibles : pour le genre « enum ».
    options: z.array(z.strictObject({ value: textSchema, label: textSchema })).optional(),
  })
  .superRefine((param, ctx) => {
    const { kind, min, max, options } = param;
    const defaultType = kind === 'enum' ? 'string' : kind;
    if (typeof param.default !== defaultType) {
      ctx.addIssue({
        code: 'custom',
        message: `Valeur par défaut invalide pour un paramètre de genre « ${kind} »`,
        path: ['default'],
      });
    }
    if (kind !== 'number') {
      for (const field of NUMBER_ONLY_FIELDS) {
        if (param[field] !== undefined) {
          ctx.addIssue({
            code: 'custom',
            message: 'Champ réservé aux paramètres de genre « number »',
            path: [field],
          });
        }
      }
    }
    if (kind !== 'enum' && options !== undefined) {
      ctx.addIssue({
        code: 'custom',
        message: 'Champ réservé aux paramètres de genre « enum »',
        path: ['options'],
      });
    }
    if (kind === 'number') {
      if (min !== undefined && max !== undefined && min > max) {
        ctx.addIssue({
          code: 'custom',
          message: 'Bornes invalides : le minimum dépasse le maximum',
          path: ['min'],
        });
      }
      if (
        typeof param.default === 'number' &&
        ((min !== undefined && param.default < min) || (max !== undefined && param.default > max))
      ) {
        ctx.addIssue({
          code: 'custom',
          message: 'Valeur par défaut hors des bornes',
          path: ['default'],
        });
      }
    }
    if (kind === 'enum') {
      const values = (options ?? []).map((option) => option.value);
      if (values.length === 0) {
        ctx.addIssue({
          code: 'custom',
          message: 'Un paramètre de genre « enum » a au moins un choix',
          path: ['options'],
        });
      } else if (typeof param.default === 'string' && !values.includes(param.default)) {
        ctx.addIssue({
          code: 'custom',
          message: `Valeur par défaut absente des choix : « ${param.default} »`,
          path: ['default'],
        });
      }
      values.forEach((value, index) => {
        if (values.indexOf(value) !== index) {
          ctx.addIssue({
            code: 'custom',
            message: `Choix en double : « ${value} »`,
            path: ['options', index, 'value'],
          });
        }
      });
    }
  }) satisfies z.ZodType<ParamDef>;

// Référence à un paramètre de l'équipement, par son identifiant.
const paramRefSchema = z.strictObject({
  param: kebabIdSchema,
}) satisfies z.ZodType<ParamRef>;

// Étage d'un chemin interne, dans l'ordre du signal.
const stageSchema = z.discriminatedUnion('kind', [
  // Gain fixe, ou lu dans un paramètre numérique.
  z.strictObject({ kind: z.literal('gain'), db: z.union([z.number(), paramRefSchema]) }),
  // Atténuation de « db » décibels (valeur positive) quand le paramètre booléen est vrai.
  z.strictObject({ kind: z.literal('pad'), db: z.number().positive(), when: paramRefSchema }),
  // Inversion de polarité, toujours ou quand le paramètre est vrai.
  z.strictObject({ kind: z.literal('polarity'), when: paramRefSchema.optional() }),
  // Coupure quand le paramètre est vrai.
  z.strictObject({ kind: z.literal('mute'), when: paramRefSchema }),
  // Transformateur idéal de rapport n:1 : le calcul passe par un logarithme du rapport.
  z.strictObject({ kind: z.literal('transformer'), ratio: z.number().positive() }),
  // Conversion analogique vers numérique.
  z.strictObject({ kind: z.literal('adc') }),
  // Conversion numérique vers analogique.
  z.strictObject({ kind: z.literal('dac') }),
]) satisfies z.ZodType<Stage>;

// Chemin interne d'un équipement, d'un port d'entrée à un port de sortie.
const internalPathSchema = z
  .strictObject({
    // Identifiant du port d'entrée.
    from: kebabIdSchema,
    // Identifiant du port de sortie.
    to: kebabIdSchema,
    // « passive » : fil ou transformateur ; « active » : étage électronique.
    coupling: z.enum(COUPLINGS),
    // Passif seulement : le chemin ne change pas la nature du signal (fil, multipaire, splitter).
    transparent: z.boolean().optional(),
    stages: z.array(stageSchema),
  })
  .superRefine((path, ctx) => {
    if (path.coupling === 'passive') {
      return;
    }
    if (path.transparent !== undefined) {
      ctx.addIssue({
        code: 'custom',
        message: 'Champ réservé à un chemin passif',
        path: ['transparent'],
      });
    }
    path.stages.forEach((stage, index) => {
      if (stage.kind === 'transformer') {
        ctx.addIssue({
          code: 'custom',
          message: 'Un transformateur ne figure que dans un chemin passif',
          path: ['stages', index, 'kind'],
        });
      }
    });
  }) satisfies z.ZodType<InternalPath>;

// Générateur : port qui produit un signal.
const generatorSchema = z.discriminatedUnion('kind', [
  // Micro : niveau acoustique multiplié par la sensibilité du port. « maxSplDb » : niveau
  // acoustique au-delà duquel la capsule sature ; absent, la capsule n'est pas limitée.
  z.strictObject({
    kind: z.literal('capsule'),
    port: kebabIdSchema,
    maxSplDb: z.number().optional(),
  }),
  // Source électrique : niveau à vide lu dans un profil (data/source-profiles.json), selon le
  // paramètre de niveau de jeu de l'équipement.
  z.strictObject({
    kind: z.literal('electric'),
    port: kebabIdSchema,
    profile: kebabIdSchema,
    effortParam: kebabIdSchema,
  }),
]) satisfies z.ZodType<GeneratorDef>;

// Alimentation fantôme fournie par un équipement sur certains de ses ports d'entrée.
const phantomSupplySchema = z.strictObject({
  ports: z.array(kebabIdSchema).min(1),
  // Paramètre booléen (48 V global ou par voie).
  when: paramRefSchema,
}) satisfies z.ZodType<PhantomSupply>;

const equipmentShape = z.strictObject({
  id: kebabIdSchema,
  family: z.enum(EQUIPMENT_FAMILIES),
  // Libellé français, sans nom de marque.
  label: textSchema,
  description: textSchema.optional(),
  ports: z.array(portSchema),
  params: z.array(paramSchema),
  // Clé descriptive du comportement de l'équipement. Le moteur du lot L1 ne la lit pas.
  behavior: textSchema,
  // Chemins internes, générateurs et alimentations fantômes : tableaux vides admis.
  paths: z.array(internalPathSchema),
  generators: z.array(generatorSchema),
  phantomSupplies: z.array(phantomSupplySchema),
  // Hypothèses du simulateur et valeurs rattachées au PRD (règle D-012).
  assumptions: z.array(assumptionSchema),
  references: z.array(valueReferenceSchema).optional(),
});

type EquipmentData = z.infer<typeof equipmentShape>;

// Cohérence interne d'un équipement : identifiants uniques, et tout ce qu'un chemin, un générateur
// ou une alimentation fantôme cite (port, paramètre) existe et convient.
function checkStructure(item: EquipmentData, ctx: z.RefinementCtx): void {
  const uniqueLists = [
    { list: 'ports', values: item.ports.map((port) => port.id) },
    { list: 'params', values: item.params.map((param) => param.id) },
  ];
  for (const { list, values } of uniqueLists) {
    values.forEach((value, index) => {
      if (values.indexOf(value) !== index) {
        ctx.addIssue({
          code: 'custom',
          message: `Valeur en double : « ${value} »`,
          path: [list, index, 'id'],
        });
      }
    });
  }

  // Contrôle qu'un port cité existe et que son sens convient. « refused » est le sens interdit :
  // un chemin part d'une entrée (ou d'un port bidirectionnel), jamais d'une sortie.
  const checkPort = (id: string, refused: 'in' | 'out', at: PropertyKey[]): void => {
    const port = item.ports.find((candidate) => candidate.id === id);
    if (port === undefined) {
      ctx.addIssue({ code: 'custom', message: `Port inconnu : « ${id} »`, path: at });
    } else if (port.direction === refused) {
      const wanted = refused === 'out' ? 'une entrée' : 'une sortie';
      ctx.addIssue({
        code: 'custom',
        message: `Sens du port « ${id} » inadapté : ${wanted} est attendue`,
        path: at,
      });
    }
  };

  // Contrôle qu'un paramètre cité existe et qu'il est du bon genre.
  const checkParam = (id: string, kind: ParamDef['kind'], at: PropertyKey[]): void => {
    const param = item.params.find((candidate) => candidate.id === id);
    if (param === undefined) {
      ctx.addIssue({ code: 'custom', message: `Paramètre inconnu : « ${id} »`, path: at });
    } else if (param.kind !== kind) {
      ctx.addIssue({
        code: 'custom',
        message: `Genre du paramètre « ${id} » inadapté : « ${kind} » est attendu`,
        path: at,
      });
    }
  };

  const routes = item.paths.map((path) => `${path.from} vers ${path.to}`);
  item.paths.forEach((path, pathIndex) => {
    checkPort(path.from, 'out', ['paths', pathIndex, 'from']);
    checkPort(path.to, 'in', ['paths', pathIndex, 'to']);
    if (routes.indexOf(`${path.from} vers ${path.to}`) !== pathIndex) {
      ctx.addIssue({
        code: 'custom',
        message: `Chemin en double : « ${path.from} » vers « ${path.to} »`,
        path: ['paths', pathIndex],
      });
    }
    path.stages.forEach((stage, stageIndex) => {
      const at = ['paths', pathIndex, 'stages', stageIndex];
      if (stage.kind === 'gain' && typeof stage.db === 'object') {
        checkParam(stage.db.param, 'number', [...at, 'db', 'param']);
      }
      if (
        (stage.kind === 'pad' || stage.kind === 'mute' || stage.kind === 'polarity') &&
        stage.when !== undefined
      ) {
        checkParam(stage.when.param, 'boolean', [...at, 'when', 'param']);
      }
    });
  });

  const generatorPorts = item.generators.map((generator) => generator.port);
  item.generators.forEach((generator, index) => {
    const at = ['generators', index];
    checkPort(generator.port, 'in', [...at, 'port']);
    if (generatorPorts.indexOf(generator.port) !== index) {
      ctx.addIssue({
        code: 'custom',
        message: `Port déjà alimenté par un autre générateur : « ${generator.port} »`,
        path: [...at, 'port'],
      });
    }
    if (generator.kind === 'capsule') {
      // Le niveau de sortie d'une capsule se calcule avec la sensibilité de son port.
      const port = item.ports.find((candidate) => candidate.id === generator.port);
      if (port !== undefined && port.sensitivity?.unit !== 'mV/Pa') {
        ctx.addIssue({
          code: 'custom',
          message: `Sensibilité en mV/Pa attendue sur le port « ${generator.port} » d'une capsule`,
          path: [...at, 'port'],
        });
      }
    } else {
      // Le niveau de jeu est un paramètre à trois choix : faible, moyen, fort (D-021).
      checkParam(generator.effortParam, 'enum', [...at, 'effortParam']);
      const param = item.params.find((candidate) => candidate.id === generator.effortParam);
      if (param !== undefined && param.kind === 'enum') {
        const choices = (param.options ?? []).map((option) => option.value);
        const sameChoices =
          choices.length === EFFORTS.length && EFFORTS.every((effort) => choices.includes(effort));
        if (!sameChoices) {
          ctx.addIssue({
            code: 'custom',
            message: `Choix du paramètre « ${generator.effortParam} » inadaptés : ${EFFORTS.join(', ')} sont attendus`,
            path: [...at, 'effortParam'],
          });
        }
      }
    }
  });

  item.phantomSupplies.forEach((supply, index) => {
    supply.ports.forEach((port, portIndex) => {
      checkPort(port, 'out', ['phantomSupplies', index, 'ports', portIndex]);
    });
    checkParam(supply.when.param, 'boolean', ['phantomSupplies', index, 'when', 'param']);
  });
}

// Valeurs chiffrées soumises à la règle D-012 (contrat du lot L1, partie 7, point 15) : niveau
// nominal, niveau maximal, impédance, sensibilité et puissance d'un port ; gain, atténuation et
// rapport d'un étage quand ce sont des nombres ; SPL maximal d'une capsule. Les bornes, le pas et
// la valeur par défaut d'un paramètre ne sont pas soumis.
function sourcedValues(item: EquipmentData): SourcedValue[] {
  const values: SourcedValue[] = [];
  item.ports.forEach((port, index) => {
    const fields = [
      { defined: port.nominalLevel !== undefined, keys: ['nominalLevel', 'value'] },
      { defined: port.maxLevel !== undefined, keys: ['maxLevel', 'value'] },
      { defined: port.impedanceOhm !== undefined, keys: ['impedanceOhm'] },
      { defined: port.sensitivity !== undefined, keys: ['sensitivity', 'value'] },
      { defined: port.powerW !== undefined, keys: ['powerW'] },
    ];
    for (const { defined, keys } of fields) {
      if (defined) {
        values.push({
          path: ['ports', port.id, ...keys].join('.'),
          at: ['ports', index, ...keys],
        });
      }
    }
  });
  item.paths.forEach((path, pathIndex) => {
    path.stages.forEach((stage, stageIndex) => {
      const at = ['paths', pathIndex, 'stages', stageIndex];
      if ((stage.kind === 'gain' || stage.kind === 'pad') && typeof stage.db === 'number') {
        values.push({ path: [...at, 'db'].join('.'), at: [...at, 'db'] });
      }
      if (stage.kind === 'transformer') {
        values.push({ path: [...at, 'ratio'].join('.'), at: [...at, 'ratio'] });
      }
    });
  });
  item.generators.forEach((generator, index) => {
    if (generator.kind === 'capsule' && generator.maxSplDb !== undefined) {
      const at = ['generators', index, 'maxSplDb'];
      values.push({ path: at.join('.'), at });
    }
  });
  return values;
}

// Équipement du catalogue : cohérence interne et règle D-012.
export const equipmentSchema = equipmentShape.superRefine((item, ctx) => {
  checkStructure(item, ctx);
  checkSourcing(item, sourcedValues(item), "de l'équipement", ctx);
}) satisfies z.ZodType<EquipmentDef>;

// Équipement d'un cas de référence (data/reference-cases.json). Ses valeurs sont des données de
// test, tirées du cahier des 50 cas : il est dispensé de la règle D-012 (contrat du lot L1,
// partie 3). La cohérence interne reste exigée, et une hypothèse éventuelle désigne un champ qui
// existe.
export const testEquipmentSchema = equipmentShape.superRefine((item, ctx) => {
  checkStructure(item, ctx);
  checkSourcing(item, [], "de l'équipement", ctx);
}) satisfies z.ZodType<EquipmentDef>;

// Preuve de conformité aux types du moteur, dans les deux sens : ces lignes ne compilent que si
// chaque schéma produit exactement le type du moteur, ni plus large ni plus étroit.
export type EngineConformity = [
  Expect<SameType<z.infer<typeof portSchema>, PortDef>>,
  Expect<SameType<z.infer<typeof paramSchema>, ParamDef>>,
  Expect<SameType<z.infer<typeof paramRefSchema>, ParamRef>>,
  Expect<SameType<z.infer<typeof stageSchema>, Stage>>,
  Expect<SameType<z.infer<typeof internalPathSchema>, InternalPath>>,
  Expect<SameType<z.infer<typeof generatorSchema>, GeneratorDef>>,
  Expect<SameType<z.infer<typeof phantomSupplySchema>, PhantomSupply>>,
  Expect<SameType<z.infer<typeof equipmentSchema>, EquipmentDef>>,
  Expect<SameType<z.infer<typeof testEquipmentSchema>, EquipmentDef>>,
];

export const equipment: readonly EquipmentDef[] = parseCollection(
  equipmentSchema,
  equipmentJson,
  'data/equipment.json',
  (entry) => entry.id,
);
