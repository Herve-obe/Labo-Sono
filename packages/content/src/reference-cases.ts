// Cas de référence du lot L1.
//
// PRD, section 11, lot L1 : « 50 cas calculés à la main retrouvés à 0,1 dB près ». Le cahier validé
// par Hervé (docs/lots/L1-cas-de-reference.md, D-028) pose chaque cas ; ce fichier décrit leur
// forme calculable (contrat du lot L1, partie 3) : soit une suite de conversions du moteur, soit
// une installation complète et les grandeurs à y lire.
//
// Les équipements, câbles et profils d'un cas portent les valeurs du cahier : ce sont des données
// de test, dispensées de la règle D-012, et non des appareils du catalogue. Les résultats attendus
// sont recopiés du cahier par packages/content/scripts/generate-reference-cases.mjs, qui écrit
// data/reference-cases.json : on ne modifie pas ce fichier à la main.
//
// Les réglages du moteur utilisés pour calculer un cas sont ceux de data/engine-settings.json.
import { EFFORTS } from '@labo-sono/engine';
import type {
  AcousticSource,
  CableDef,
  CableInstance,
  DeviceInstance,
  EquipmentDef,
  Installation,
  Placement,
  PortRef,
  SourceProfile,
} from '@labo-sono/engine';
import { z } from 'zod';
import referenceCasesJson from '../data/reference-cases.json';
import { cableSchema } from './cables';
import { kebabIdSchema, textSchema } from './common';
import type { Expect, SameType } from './common';
import { testEquipmentSchema } from './equipment';
import { parseFrozen } from './parse';
import { testSourceProfileSchema } from './source-profiles';

// Nombre de cas exigé par le PRD (section 11, lot L1).
const REFERENCE_CASE_COUNT = 50;

// Fonctions de conversion du moteur qu'un cas peut appeler, par leur nom (contrat du lot L1,
// partie 2.8). Le paquet de contenu ne les importe pas : il n'en écrit que le nom.
const CONVERSION_NAMES = [
  'voltsToDbu',
  'dbuToVolts',
  'voltsToDbv',
  'dbvToVolts',
  'dbvToDbu',
  'dbuToDbv',
  'dbuToDbfs',
  'dbfsToDbu',
  'splToPascal',
  'pascalToSpl',
  'dividerLossDb',
  'parallelOhm',
] as const;
export type ConversionName = (typeof CONVERSION_NAMES)[number];

// Résultat attendu, recopié du cahier (même ordre, mêmes valeurs à 4 décimales).
export interface ExpectedResult {
  label: string;
  value: number;
  unit: 'dBu' | 'dBV' | 'dBFS' | 'dB';
}

// Lecture d'une grandeur dans l'état calculé.
export type Probe =
  // Niveau du port (ou d'un de ses signaux, désigné par son origine), dans l'unité du port.
  | { kind: 'level'; port: PortRef; value: 'peak' | 'mean'; origin?: string }
  // Écart entre deux ports, en dB : niveau de « port » moins niveau de « minus ».
  | { kind: 'difference'; port: PortRef; minus: PortRef; value: 'peak' | 'mean' }
  // Gain qui amène le niveau du port à la cible : cible moins niveau du port, en dB.
  | { kind: 'gain-to-target'; port: PortRef; value: 'peak' | 'mean'; target: number };

// Étape d'un cas de conversion : une fonction du moteur et ses arguments.
export interface ConversionStep {
  fn: ConversionName;
  args: number[];
}

export type ReferenceCase =
  | {
      // Numéro du cas dans le cahier : 1 à 50.
      id: number;
      // Intitulé du cahier.
      title: string;
      kind: 'conversion';
      // Fonctions du moteur appelées à la suite : le résultat d'une étape devient le premier
      // argument de la suivante.
      steps: ConversionStep[];
      expected: [ExpectedResult];
    }
  | {
      id: number;
      title: string;
      kind: 'installation';
      // Données de test du cahier, dispensées de la règle D-012.
      equipment: EquipmentDef[];
      cables: CableDef[];
      sourceProfiles: SourceProfile[];
      installation: Installation;
      // probes[i] donne expected[i].
      probes: Probe[];
      expected: ExpectedResult[];
    };

export interface ReferenceCases {
  // Écart admis entre le résultat calculé et le résultat attendu : 0,1 dB.
  tolerance: { value: number; unit: 'dB' };
  // 50 cas, triés par numéro.
  cases: ReferenceCase[];
}

// ---------------------------------------------------------------------------------------------
// Installation (types du moteur, contrat du lot L1, partie 2.3)
// ---------------------------------------------------------------------------------------------

const portRefSchema = z.strictObject({
  // Identifiant de l'appareil dans l'installation.
  device: kebabIdSchema,
  // Identifiant du port dans sa description.
  port: kebabIdSchema,
}) satisfies z.ZodType<PortRef>;

const deviceInstanceSchema = z.strictObject({
  id: kebabIdSchema,
  // Identifiant de l'équipement.
  def: kebabIdSchema,
  // Un paramètre absent prend sa valeur par défaut.
  params: z.record(kebabIdSchema, z.union([z.boolean(), z.number(), z.string()])),
}) satisfies z.ZodType<DeviceInstance>;

const cableInstanceSchema = z.strictObject({
  id: kebabIdSchema,
  // Identifiant du câble.
  def: kebabIdSchema,
  lengthM: z.number().positive(),
  // ends[i] reçoit l'extrémité i de la description du câble.
  ends: z.tuple([portRefSchema, portRefSchema]),
}) satisfies z.ZodType<CableInstance>;

const acousticSourceSchema = z.strictObject({
  id: kebabIdSchema,
  // Identifiant d'un profil acoustique.
  profile: kebabIdSchema,
  effort: z.enum(EFFORTS),
}) satisfies z.ZodType<AcousticSource>;

const placementSchema = z.strictObject({
  // Identifiant d'une source acoustique.
  source: kebabIdSchema,
  // Identifiant d'un appareil qui a un générateur « capsule ».
  microphone: kebabIdSchema,
  distanceM: z.number().positive(),
}) satisfies z.ZodType<Placement>;

const installationSchema = z.strictObject({
  devices: z.array(deviceInstanceSchema).min(1),
  cables: z.array(cableInstanceSchema),
  acousticSources: z.array(acousticSourceSchema),
  placements: z.array(placementSchema),
}) satisfies z.ZodType<Installation>;

// ---------------------------------------------------------------------------------------------
// Cas
// ---------------------------------------------------------------------------------------------

const expectedResultSchema = z.strictObject({
  label: textSchema,
  value: z.number(),
  unit: z.enum(['dBu', 'dBV', 'dBFS', 'dB']),
}) satisfies z.ZodType<ExpectedResult>;

const probeValueSchema = z.enum(['peak', 'mean']);

const probeSchema = z.discriminatedUnion('kind', [
  z.strictObject({
    kind: z.literal('level'),
    port: portRefSchema,
    value: probeValueSchema,
    origin: kebabIdSchema.optional(),
  }),
  z.strictObject({
    kind: z.literal('difference'),
    port: portRefSchema,
    minus: portRefSchema,
    value: probeValueSchema,
  }),
  z.strictObject({
    kind: z.literal('gain-to-target'),
    port: portRefSchema,
    value: probeValueSchema,
    target: z.number(),
  }),
]) satisfies z.ZodType<Probe>;

const conversionStepSchema = z.strictObject({
  fn: z.enum(CONVERSION_NAMES),
  args: z.array(z.number()),
}) satisfies z.ZodType<ConversionStep>;

const caseIdSchema = z.int().min(1).max(REFERENCE_CASE_COUNT);

const conversionCaseSchema = z.strictObject({
  id: caseIdSchema,
  title: textSchema,
  kind: z.literal('conversion'),
  steps: z.array(conversionStepSchema).min(1),
  expected: z.tuple([expectedResultSchema]),
});

const installationCaseSchema = z.strictObject({
  id: caseIdSchema,
  title: textSchema,
  kind: z.literal('installation'),
  equipment: z.array(testEquipmentSchema),
  cables: z.array(cableSchema),
  sourceProfiles: z.array(testSourceProfileSchema),
  installation: installationSchema,
  probes: z.array(probeSchema).min(1),
  expected: z.array(expectedResultSchema).min(1),
});

type InstallationCase = z.infer<typeof installationCaseSchema>;

// Signale les valeurs présentes plusieurs fois dans une liste d'identifiants.
function checkUnique(values: string[], at: PropertyKey[], ctx: z.RefinementCtx): void {
  values.forEach((value, index) => {
    if (values.indexOf(value) !== index) {
      ctx.addIssue({
        code: 'custom',
        message: `Identifiant en double : « ${value} »`,
        path: [...at, index],
      });
    }
  });
}

// Cohérence d'un cas calculé par installation : tout ce que l'installation et les sondes citent
// existe dans les données du cas. Le moteur lève une erreur sur une référence inconnue ; la
// contrôler ici donne un message qui dit où se trouve la faute dans le fichier.
function checkInstallationCase(testCase: InstallationCase, ctx: z.RefinementCtx): void {
  const { equipment, cables, sourceProfiles, installation, probes, expected } = testCase;
  const unknown = (what: string, id: string, at: PropertyKey[]): void => {
    ctx.addIssue({ code: 'custom', message: `${what} : « ${id} »`, path: at });
  };

  checkUnique(
    equipment.map((item) => item.id),
    ['equipment'],
    ctx,
  );
  checkUnique(
    cables.map((cable) => cable.id),
    ['cables'],
    ctx,
  );
  checkUnique(
    sourceProfiles.map((profile) => profile.id),
    ['sourceProfiles'],
    ctx,
  );
  checkUnique(
    installation.devices.map((device) => device.id),
    ['installation', 'devices'],
    ctx,
  );
  checkUnique(
    installation.cables.map((cable) => cable.id),
    ['installation', 'cables'],
    ctx,
  );
  checkUnique(
    installation.acousticSources.map((source) => source.id),
    ['installation', 'acousticSources'],
    ctx,
  );

  // Description de l'équipement d'un appareil posé.
  const defOf = (deviceId: string): InstallationCase['equipment'][number] | undefined => {
    const device = installation.devices.find((candidate) => candidate.id === deviceId);
    return equipment.find((candidate) => candidate.id === device?.def);
  };
  const checkPortRef = (ref: PortRef, at: PropertyKey[]): void => {
    if (!installation.devices.some((device) => device.id === ref.device)) {
      unknown('Appareil inconnu', ref.device, [...at, 'device']);
      return;
    }
    const def = defOf(ref.device);
    if (def !== undefined && !def.ports.some((port) => port.id === ref.port)) {
      unknown(`Port inconnu sur l'appareil « ${ref.device} »`, ref.port, [...at, 'port']);
    }
  };

  // Un générateur électrique cite un profil électrique du cas.
  equipment.forEach((item, itemIndex) => {
    item.generators.forEach((generator, generatorIndex) => {
      if (generator.kind !== 'electric') {
        return;
      }
      const profile = sourceProfiles.find((candidate) => candidate.id === generator.profile);
      if (profile?.kind !== 'electric') {
        unknown('Profil électrique inconnu', generator.profile, [
          'equipment',
          itemIndex,
          'generators',
          generatorIndex,
          'profile',
        ]);
      }
    });
  });

  installation.devices.forEach((device, index) => {
    const at = ['installation', 'devices', index];
    const def = equipment.find((candidate) => candidate.id === device.def);
    if (def === undefined) {
      unknown('Équipement inconnu', device.def, [...at, 'def']);
      return;
    }
    for (const param of Object.keys(device.params)) {
      if (!def.params.some((candidate) => candidate.id === param)) {
        unknown(`Paramètre inconnu sur l'équipement « ${def.id} »`, param, [
          ...at,
          'params',
          param,
        ]);
      }
    }
  });

  const usedPorts: string[] = [];
  installation.cables.forEach((cable, index) => {
    const at = ['installation', 'cables', index];
    if (!cables.some((candidate) => candidate.id === cable.def)) {
      unknown('Câble inconnu', cable.def, [...at, 'def']);
    }
    cable.ends.forEach((end, endIndex) => {
      checkPortRef(end, [...at, 'ends', endIndex]);
      const key = `${end.device}.${end.port}`;
      if (usedPorts.includes(key)) {
        unknown('Port déjà occupé par un autre câble', key, [...at, 'ends', endIndex]);
      }
      usedPorts.push(key);
    });
  });

  installation.acousticSources.forEach((source, index) => {
    const profile = sourceProfiles.find((candidate) => candidate.id === source.profile);
    if (profile?.kind !== 'acoustic') {
      unknown('Profil acoustique inconnu', source.profile, [
        'installation',
        'acousticSources',
        index,
        'profile',
      ]);
    }
  });

  installation.placements.forEach((placement, index) => {
    const at = ['installation', 'placements', index];
    if (!installation.acousticSources.some((source) => source.id === placement.source)) {
      unknown('Source acoustique inconnue', placement.source, [...at, 'source']);
    }
    const def = defOf(placement.microphone);
    if (def === undefined || !def.generators.some((generator) => generator.kind === 'capsule')) {
      unknown('Micro inconnu (appareil à capsule attendu)', placement.microphone, [
        ...at,
        'microphone',
      ]);
    }
  });

  probes.forEach((probe, index) => {
    const at = ['probes', index];
    checkPortRef(probe.port, [...at, 'port']);
    if (probe.kind === 'difference') {
      checkPortRef(probe.minus, [...at, 'minus']);
    }
    if (probe.kind === 'level' && probe.origin !== undefined) {
      // Origine d'un signal : une source acoustique, ou l'appareil qui porte le générateur.
      const origins = [
        ...installation.acousticSources.map((source) => source.id),
        ...installation.devices.map((device) => device.id),
      ];
      if (!origins.includes(probe.origin)) {
        unknown('Origine de signal inconnue', probe.origin, [...at, 'origin']);
      }
    }
  });

  if (probes.length !== expected.length) {
    ctx.addIssue({
      code: 'custom',
      message: `Sondes et résultats attendus en nombre différent : ${probes.length} et ${expected.length}`,
      path: ['probes'],
    });
  }
}

const referenceCaseSchema = z.discriminatedUnion('kind', [
  conversionCaseSchema,
  installationCaseSchema.superRefine(checkInstallationCase),
]) satisfies z.ZodType<ReferenceCase>;

export const referenceCasesSchema = z
  .strictObject({
    tolerance: z.strictObject({ value: z.number().positive(), unit: z.literal('dB') }),
    cases: z.array(referenceCaseSchema),
  })
  .superRefine((file, ctx) => {
    if (file.cases.length !== REFERENCE_CASE_COUNT) {
      ctx.addIssue({
        code: 'custom',
        message: `Nombre de cas invalide : ${REFERENCE_CASE_COUNT} sont attendus, ${file.cases.length} sont présents`,
        path: ['cases'],
      });
    }
    // Cas triés par numéro, sans doublon ni trou : le cas de rang i porte le numéro i + 1.
    file.cases.forEach((testCase, index) => {
      if (testCase.id !== index + 1) {
        ctx.addIssue({
          code: 'custom',
          message: `Numéro de cas inattendu : ${index + 1} est attendu à ce rang, ${testCase.id} est présent`,
          path: ['cases', index, 'id'],
        });
      }
    });
  }) satisfies z.ZodType<ReferenceCases>;

// Preuve de conformité aux types du moteur et aux types du contrat, dans les deux sens (voir
// equipment.ts).
export type EngineConformity = [
  Expect<SameType<z.infer<typeof portRefSchema>, PortRef>>,
  Expect<SameType<z.infer<typeof deviceInstanceSchema>, DeviceInstance>>,
  Expect<SameType<z.infer<typeof cableInstanceSchema>, CableInstance>>,
  Expect<SameType<z.infer<typeof acousticSourceSchema>, AcousticSource>>,
  Expect<SameType<z.infer<typeof placementSchema>, Placement>>,
  Expect<SameType<z.infer<typeof installationSchema>, Installation>>,
  Expect<SameType<z.infer<typeof expectedResultSchema>, ExpectedResult>>,
  Expect<SameType<z.infer<typeof probeSchema>, Probe>>,
  Expect<SameType<z.infer<typeof conversionStepSchema>, ConversionStep>>,
  Expect<SameType<z.infer<typeof referenceCaseSchema>, ReferenceCase>>,
  Expect<SameType<z.infer<typeof referenceCasesSchema>, ReferenceCases>>,
];

export const referenceCases: ReferenceCases = parseFrozen(
  referenceCasesSchema,
  referenceCasesJson,
  'data/reference-cases.json',
);
