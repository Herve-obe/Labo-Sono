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
// Règle D-012 (contrat du lot L1, partie 7, points 14 à 16 ; partie 8, points 33 et 34) : toute
// valeur chiffrée technique est couverte par une hypothèse (« assumptions ») ou rattachée à une
// valeur de référence du PRD (« references »). Voir sourcing.ts.
//
// Contrat du lot L2, parties 2.10 et 3 ; partie 8, points 16 et 26 : un équipement peut se poser
// en plusieurs parties (« parts »), reliées par une liaison de longueur « linkLengthM » : un
// boîtier de scène et l'éclaté de son multipaire, par exemple.
//
// Les types du domaine vivent dans le moteur : les schémas de ce fichier décrivent exactement
// PortDef, ParamDef, Stage, InternalPath, GeneratorDef, PhantomSupply, EquipmentPart et
// EquipmentDef, ce que la compilation vérifie (voir EngineConformity).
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
  EquipmentPart,
  GeneratorDef,
  InternalPath,
  Level,
  ParamDef,
  ParamRef,
  PhantomSupply,
  PortDef,
  Sensitivity,
  SignalKind,
  Stage,
} from '@labo-sono/engine';
import { z } from 'zod';
import equipmentJson from '../data/equipment.json';
import { kebabIdSchema, textSchema } from './common';
import type { Expect, SameType } from './common';
import { parseCollection } from './parse';
import { assumptionSchema, checkSourcing, valueReferenceSchema } from './sourcing';
import type { SourcedValue, SourcingRules } from './sourcing';

// Domaine d'une nature de signal : niveau analogique (dBu), niveau numérique (dBFS), ou pas de
// niveau audio. Même répartition que dans le moteur (model.ts), recopiée ici parce que le contenu
// n'importe du moteur que des types et des listes de constantes. Le type Record impose une ligne
// par nature : une nature ajoutée au moteur fait échouer la compilation tant qu'elle manque ici.
type SignalDomain = 'analog' | 'digital' | 'none';

const DOMAIN_OF_KIND: Record<SignalKind, SignalDomain> = {
  mic: 'analog',
  line: 'analog',
  instrument: 'analog',
  speaker: 'analog',
  digital: 'digital',
  network: 'none',
  phantom: 'none',
  clock: 'none',
};

// Natures analogiques, dans l'ordre de la liste du moteur : mic, line, instrument, speaker.
const ANALOG_KINDS: readonly SignalKind[] = SIGNAL_KINDS.filter(
  (kind) => DOMAIN_OF_KIND[kind] === 'analog',
);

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
    // Natures de signal admises par une entrée sans défaut « niveau inadapté » (D-035). Absent :
    // le port n'admet que sa propre nature.
    accepts: z.array(z.enum(SIGNAL_KINDS)).min(1).optional(),
  })
  .refine((port) => port.phantom === undefined || port.direction !== 'in', {
    // Le 48 V arrive par le câble sur la sortie de l'appareil alimenté (micro, boîte de direct).
    // Une entrée qui fournit le 48 V se déclare dans « phantomSupplies ».
    error: 'Champ réservé à une sortie : le besoin de 48 V se déclare sur le port alimenté',
    path: ['phantom'],
  })
  .superRefine((port, ctx) => {
    // Contrat du lot L1, partie 8, point 36 : « accepts » est réservé aux ports qui ne sont pas
    // des sorties ; c'est une liste sans doublon de natures analogiques, qui contient la nature
    // du port. Un port numérique ne peut donc pas la déclarer.
    const { accepts } = port;
    if (accepts === undefined) {
      return;
    }
    if (port.direction === 'out') {
      ctx.addIssue({
        code: 'custom',
        message: 'Champ réservé à une entrée : une sortie ne déclare pas de natures admises',
        path: ['accepts'],
      });
    }
    accepts.forEach((kind, index) => {
      if (!ANALOG_KINDS.includes(kind)) {
        ctx.addIssue({
          code: 'custom',
          message: `Nature refusée : « ${kind} » n'est pas une nature analogique (${ANALOG_KINDS.join(', ')})`,
          path: ['accepts', index],
        });
      }
      if (accepts.indexOf(kind) !== index) {
        ctx.addIssue({
          code: 'custom',
          message: `Nature en double : « ${kind} »`,
          path: ['accepts', index],
        });
      }
    });
    if (!accepts.includes(port.signal)) {
      ctx.addIssue({
        code: 'custom',
        message: `Liste incomplète : la nature du port, « ${port.signal} », doit y figurer`,
        path: ['accepts'],
      });
    }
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
      // Contrat du lot L1, partie 8, point 35 : un chemin passif (fil, transformateur) ne
      // convertit rien.
      path.stages.forEach((stage, index) => {
        if (stage.kind === 'adc' || stage.kind === 'dac') {
          ctx.addIssue({
            code: 'custom',
            message: `Un étage « ${stage.kind} » ne figure que dans un chemin actif`,
            path: ['stages', index, 'kind'],
          });
        }
      });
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

// Partie d'un équipement posée séparément sur le plan, avec les ports qu'elle porte.
const equipmentPartSchema = z.strictObject({
  // Identifiant unique dans l'équipement.
  id: kebabIdSchema,
  label: textSchema,
  // Identifiants des ports portés par cette partie.
  ports: z.array(kebabIdSchema),
}) satisfies z.ZodType<EquipmentPart>;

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
  // Parties posées séparément. Absent : une seule partie, « main », qui porte tous les ports.
  parts: z.array(equipmentPartSchema).optional(),
  // Avec « parts » : longueur, en mètres, de la liaison entre les parties.
  linkLengthM: z.number().positive().optional(),
});

type EquipmentData = z.infer<typeof equipmentShape>;

// Changement de domaine d'un chemin actif (contrat du lot L1, partie 8, point 35) : d'un port
// analogique vers un port numérique, exactement un étage « adc » ; dans l'autre sens, exactement
// un étage « dac » ; entre deux ports du même domaine, aucun des deux. Le contrat ne dit rien d'un
// chemin qui relie un port audio à un port sans niveau audio (réseau, horloge) : il n'est pas jugé.
//
// La dernière phrase de ce point 35 (« le port d'entrée d'un chemin passif ne déclare pas
// d'impédance ») est levée par le contrat du lot L2 (partie 8, point 1) : une telle entrée peut
// déclarer la sienne, qui se met en parallèle avec la charge ramenée par le chemin. C'est le cas de
// l'enceinte active, dont l'entrée alimente aussi le renvoi. Le schéma ne refuse donc plus ce cas.
function checkConversion(
  item: EquipmentData,
  path: EquipmentData['paths'][number],
  pathIndex: number,
  ctx: z.RefinementCtx,
): void {
  const from = item.ports.find((candidate) => candidate.id === path.from);
  const to = item.ports.find((candidate) => candidate.id === path.to);
  if (path.coupling !== 'active' || from === undefined || to === undefined) {
    return;
  }
  const fromDomain = DOMAIN_OF_KIND[from.signal];
  const toDomain = DOMAIN_OF_KIND[to.signal];
  let expected: { adc: number; dac: number; rule: string };
  if (fromDomain === 'analog' && toDomain === 'digital') {
    expected = {
      adc: 1,
      dac: 0,
      rule: "d'un port analogique vers un port numérique, exactement un étage « adc » et aucun « dac »",
    };
  } else if (fromDomain === 'digital' && toDomain === 'analog') {
    expected = {
      adc: 0,
      dac: 1,
      rule: "d'un port numérique vers un port analogique, exactement un étage « dac » et aucun « adc »",
    };
  } else if (fromDomain === toDomain) {
    expected = {
      adc: 0,
      dac: 0,
      rule: 'entre deux ports du même domaine, ni « adc » ni « dac »',
    };
  } else {
    return;
  }
  const count = (kind: 'adc' | 'dac'): number =>
    path.stages.filter((stage) => stage.kind === kind).length;
  if (count('adc') !== expected.adc || count('dac') !== expected.dac) {
    ctx.addIssue({
      code: 'custom',
      message: `Conversion mal décrite : ${expected.rule}`,
      path: ['paths', pathIndex, 'stages'],
    });
  }
}

// Parties d'un équipement (contrat du lot L2, partie 8, points 16 et 26) : au moins deux parties
// d'identifiants distincts ; chaque port de l'équipement appartient à une partie et à une seule ;
// une partie ne cite que des ports de l'équipement ; la longueur de la liaison est alors
// obligatoire. Sans parties, la longueur de la liaison est refusée.
function checkParts(item: EquipmentData, ctx: z.RefinementCtx): void {
  const { parts } = item;
  if (parts === undefined) {
    if (item.linkLengthM !== undefined) {
      ctx.addIssue({
        code: 'custom',
        message: 'Champ réservé à un équipement en plusieurs parties (parts)',
        path: ['linkLengthM'],
      });
    }
    return;
  }
  if (parts.length < 2) {
    ctx.addIssue({
      code: 'custom',
      message: 'Un équipement en parties compte au moins deux parties',
      path: ['parts'],
    });
  }
  if (item.linkLengthM === undefined) {
    ctx.addIssue({
      code: 'custom',
      message: 'Longueur de la liaison attendue : un équipement en parties déclare « linkLengthM »',
      path: ['linkLengthM'],
    });
  }
  const partIds = parts.map((part) => part.id);
  // Partie qui porte chaque port déjà cité : un port n'appartient qu'à une partie.
  const owners = new Map<string, string>();
  parts.forEach((part, partIndex) => {
    if (partIds.indexOf(part.id) !== partIndex) {
      ctx.addIssue({
        code: 'custom',
        message: `Valeur en double : « ${part.id} »`,
        path: ['parts', partIndex, 'id'],
      });
    }
    part.ports.forEach((portId, portIndex) => {
      const at = ['parts', partIndex, 'ports', portIndex];
      if (!item.ports.some((port) => port.id === portId)) {
        ctx.addIssue({ code: 'custom', message: `Port inconnu : « ${portId} »`, path: at });
        return;
      }
      const owner = owners.get(portId);
      if (owner !== undefined) {
        ctx.addIssue({
          code: 'custom',
          message: `Port cité deux fois : « ${portId} » appartient déjà à la partie « ${owner} »`,
          path: at,
        });
        return;
      }
      owners.set(portId, part.id);
    });
  });
  item.ports.forEach((port, portIndex) => {
    if (!owners.has(port.id)) {
      ctx.addIssue({
        code: 'custom',
        message: `Port sans partie : « ${port.id} » n'appartient à aucune partie`,
        path: ['ports', portIndex, 'id'],
      });
    }
  });
}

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
    checkConversion(item, path, pathIndex, ctx);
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
// rapport d'un étage quand ce sont des nombres ; SPL maximal d'une capsule ; longueur de la liaison
// entre les parties (contrat du lot L2, partie 8, point 16). Les bornes, le pas et la valeur par
// défaut d'un paramètre ne sont pas soumis.
//
// Chaque valeur est une feuille, avec son unité (partie 8, point 51). La feuille d'un niveau ou
// d'une sensibilité est l'objet entier, qui écrit son unité. Pour un champ sans unité écrite,
// l'unité est celle que porte son nom : « impedanceOhm » en Ω, « powerW » en W, « db » en dB,
// « maxSplDb » en dB SPL, « linkLengthM » en m. Le rapport d'un transformateur n'a pas d'unité : il
// ne se rattache à aucune valeur de référence.
function sourcedValues(item: EquipmentData): SourcedValue[] {
  const values: SourcedValue[] = [];
  item.ports.forEach((port, index) => {
    const fields = [
      { key: 'nominalLevel', quantity: port.nominalLevel },
      { key: 'maxLevel', quantity: port.maxLevel },
      { key: 'impedanceOhm', quantity: inUnit(port.impedanceOhm, 'Ω') },
      { key: 'sensitivity', quantity: port.sensitivity },
      { key: 'powerW', quantity: inUnit(port.powerW, 'W') },
    ];
    for (const { key, quantity } of fields) {
      if (quantity !== undefined) {
        values.push({
          path: ['ports', port.id, key].join('.'),
          at: ['ports', index, key],
          quantity: { value: quantity.value, unit: quantity.unit },
        });
      }
    }
  });
  item.paths.forEach((path, pathIndex) => {
    path.stages.forEach((stage, stageIndex) => {
      const at = ['paths', pathIndex, 'stages', stageIndex];
      if ((stage.kind === 'gain' || stage.kind === 'pad') && typeof stage.db === 'number') {
        values.push({
          path: [...at, 'db'].join('.'),
          at: [...at, 'db'],
          quantity: { value: stage.db, unit: 'dB' },
        });
      }
      if (stage.kind === 'transformer') {
        values.push({ path: [...at, 'ratio'].join('.'), at: [...at, 'ratio'] });
      }
    });
  });
  item.generators.forEach((generator, index) => {
    if (generator.kind === 'capsule' && generator.maxSplDb !== undefined) {
      const at = ['generators', index, 'maxSplDb'];
      values.push({
        path: at.join('.'),
        at,
        quantity: { value: generator.maxSplDb, unit: 'dB SPL' },
      });
    }
  });
  if (item.linkLengthM !== undefined) {
    values.push({
      path: 'linkLengthM',
      at: ['linkLengthM'],
      quantity: { value: item.linkLengthM, unit: 'm' },
    });
  }
  return values;
}

// Grandeur d'un champ dont l'unité est portée par le nom. Absent, le champ ne donne rien.
function inUnit(
  value: number | undefined,
  unit: string,
): { value: number; unit: string } | undefined {
  return value === undefined ? undefined : { value, unit };
}

// Écriture d'un identifiant (kebab-case) et d'un rang dans un chemin.
const ID_IN_PATH = '[a-z0-9]+(?:-[a-z0-9]+)*';
const RANK_IN_PATH = '(?:0|[1-9]\\d*)';

// Portée minimale d'une hypothèse dans un équipement (contrat du lot L1, partie 8, points 34 et
// 52) : le chemin descend au moins jusqu'à un port, un paramètre, un étage ou un générateur. Les
// chemins « ports », « params », « paths », « paths.<rang> », « paths.<rang>.stages » et
// « generators » seuls sont refusés : une seule ligne ne couvre pas tout un appareil. La longueur de
// la liaison entre les parties, valeur feuille de l'équipement, se désigne par « linkLengthM »
// (contrat du lot L2, partie 8, point 16).
const ASSUMPTION_SCOPE = {
  pattern: new RegExp(
    `^(?:(?:ports\\.${ID_IN_PATH}|params\\.${ID_IN_PATH}|paths\\.${RANK_IN_PATH}\\.stages\\.${RANK_IN_PATH}|generators\\.${RANK_IN_PATH})(?:\\.|$)|linkLengthM$)`,
  ),
  hint: 'un port (ports.<id>), un paramètre (params.<id>), un étage (paths.<rang>.stages.<rang>), un générateur (generators.<rang>) ou la longueur de la liaison (linkLengthM)',
};

// Champ sans nombre qui peut se rattacher à une valeur de référence (partie 8, points 33 et 51) :
// l'alimentation fantôme fournie par l'équipement, rattachée au 48 V de l'IEC 61938.
const ATTACHABLE_FIELDS = [
  {
    pattern: new RegExp(`^phantomSupplies\\.${RANK_IN_PATH}$`),
    referenceValue: 'phantom-power',
  },
];

function sourcingRules(item: EquipmentData, required: boolean): SourcingRules {
  return {
    what: "de l'équipement",
    values: sourcedValues(item),
    required,
    assumptionScope: ASSUMPTION_SCOPE,
    attachableFields: ATTACHABLE_FIELDS,
  };
}

// Équipement du catalogue : cohérence interne et règle D-012.
export const equipmentSchema = equipmentShape.superRefine((item, ctx) => {
  checkStructure(item, ctx);
  checkParts(item, ctx);
  checkSourcing(item, sourcingRules(item, true), ctx);
}) satisfies z.ZodType<EquipmentDef>;

// Équipement d'un cas de référence (data/reference-cases.json). Ses valeurs sont des données de
// test, tirées du cahier des 50 cas : il est dispensé de la règle D-012 (contrat du lot L1,
// partie 3). La cohérence interne reste exigée, et une hypothèse ou un rattachement éventuel reste
// contrôlé comme dans le catalogue.
export const testEquipmentSchema = equipmentShape.superRefine((item, ctx) => {
  checkStructure(item, ctx);
  checkParts(item, ctx);
  checkSourcing(item, sourcingRules(item, false), ctx);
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
  Expect<SameType<z.infer<typeof equipmentPartSchema>, EquipmentPart>>,
  Expect<SameType<z.infer<typeof equipmentSchema>, EquipmentDef>>,
  Expect<SameType<z.infer<typeof testEquipmentSchema>, EquipmentDef>>,
];

export const equipment: readonly EquipmentDef[] = parseCollection(
  equipmentSchema,
  equipmentJson,
  'data/equipment.json',
  (entry) => entry.id,
);
