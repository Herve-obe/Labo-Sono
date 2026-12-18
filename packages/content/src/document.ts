// Document du plateau : ce que l'utilisateur construit, sauvegarde, exporte et importe.
//
// Contrat du lot L2, partie 2.2 (type ProjectDocument), partie 3 (points 1 et 7) et partie 4.6 : un
// document relu dans le stockage du navigateur ou importé d'un fichier passe d'abord par
// parseProjectDocument, puis par le moteur.
//
// Ce schéma contrôle la FORME SEULE : les champs attendus, leur genre, et rien de plus. Les
// invariants d'un document (plan et modèles connus, identifiants bien formés et uniques, positions
// dans le plan, branchements, longueurs des câbles) sont l'affaire de validateDocument, dans le
// moteur, qui rend le motif du refus. Un identifiant est donc ici un texte quelconque, une longueur
// un nombre quelconque. Seule précision du contrat (partie 8, point 17) : le compteur « seq » est
// un entier positif ou nul.
//
// Une clé inconnue est refusée, comme dans tous les schémas du paquet : le document ne porte aucune
// valeur calculée ni aucun état de présentation.
//
// Les schémas de ce fichier décrivent exactement les types du moteur, ce que la compilation
// vérifie (voir EngineConformity).
import { DOCUMENT_FORMAT, DOCUMENT_VERSION, EFFORTS } from '@labo-sono/engine';
import type {
  AcousticSource,
  CableInstance,
  DeviceInstance,
  Installation,
  Placement,
  Point,
  PortRef,
  Probe,
  ProjectDocument,
} from '@labo-sono/engine';
import { z } from 'zod';
import type { Expect, SameType } from './common';
// Chargé pour son effet : parse.ts règle les messages de Zod en français. Ce fichier ne lit aucune
// donnée et n'y prend rien d'autre.
import './parse';

// Position sur le plan, en mètres.
const pointSchema = z.strictObject({
  xM: z.number(),
  yM: z.number(),
}) satisfies z.ZodType<Point>;

const portRefSchema = z.strictObject({
  device: z.string(),
  port: z.string(),
}) satisfies z.ZodType<PortRef>;

const deviceInstanceSchema = z.strictObject({
  id: z.string(),
  // Identifiant de l'équipement dans le catalogue.
  def: z.string(),
  // Un paramètre absent prend sa valeur par défaut.
  params: z.record(z.string(), z.union([z.boolean(), z.number(), z.string()])),
}) satisfies z.ZodType<DeviceInstance>;

const cableInstanceSchema = z.strictObject({
  id: z.string(),
  // Identifiant du câble dans le catalogue.
  def: z.string(),
  lengthM: z.number(),
  // Exactement deux extrémités.
  ends: z.tuple([portRefSchema, portRefSchema]),
}) satisfies z.ZodType<CableInstance>;

const acousticSourceSchema = z.strictObject({
  id: z.string(),
  // Identifiant d'un profil acoustique.
  profile: z.string(),
  effort: z.enum(EFFORTS),
}) satisfies z.ZodType<AcousticSource>;

const placementSchema = z.strictObject({
  source: z.string(),
  microphone: z.string(),
  distanceM: z.number(),
}) satisfies z.ZodType<Placement>;

// Installation d'un document. Elle peut être vide : un plateau neuf n'a encore aucun appareil.
const installationSchema = z.strictObject({
  devices: z.array(deviceInstanceSchema),
  cables: z.array(cableInstanceSchema),
  acousticSources: z.array(acousticSourceSchema),
  placements: z.array(placementSchema),
}) satisfies z.ZodType<Installation>;

// Sonde posée sur un câble.
const probeSchema = z.strictObject({
  id: z.string(),
  cable: z.string(),
}) satisfies z.ZodType<Probe>;

const layoutSchema = z.strictObject({
  // Position de chaque partie de chaque appareil : appareil, puis partie.
  devices: z.record(z.string(), z.record(z.string(), pointSchema)),
  // Position de chaque source acoustique.
  sources: z.record(z.string(), pointSchema),
}) satisfies z.ZodType<ProjectDocument['layout']>;

export const projectDocumentSchema = z.strictObject({
  format: z.literal(DOCUMENT_FORMAT),
  version: z.literal(DOCUMENT_VERSION),
  // Identifiant d'un plan du catalogue.
  plan: z.string(),
  // Dernier numéro attribué à un identifiant : 0 pour un document neuf.
  seq: z.int().nonnegative(),
  installation: installationSchema,
  layout: layoutSchema,
  probes: z.array(probeSchema),
}) satisfies z.ZodType<ProjectDocument>;

// Preuve de conformité aux types du moteur, dans les deux sens (voir equipment.ts).
export type EngineConformity = [
  Expect<SameType<z.infer<typeof pointSchema>, Point>>,
  Expect<SameType<z.infer<typeof portRefSchema>, PortRef>>,
  Expect<SameType<z.infer<typeof deviceInstanceSchema>, DeviceInstance>>,
  Expect<SameType<z.infer<typeof cableInstanceSchema>, CableInstance>>,
  Expect<SameType<z.infer<typeof acousticSourceSchema>, AcousticSource>>,
  Expect<SameType<z.infer<typeof placementSchema>, Placement>>,
  Expect<SameType<z.infer<typeof installationSchema>, Installation>>,
  Expect<SameType<z.infer<typeof probeSchema>, Probe>>,
  Expect<SameType<z.infer<typeof layoutSchema>, ProjectDocument['layout']>>,
  Expect<SameType<z.infer<typeof projectDocumentSchema>, ProjectDocument>>,
];

// Contrôle la forme d'un document lu dans un fichier ou dans le stockage du navigateur. Rend le
// résultat de Zod, sans lever d'exception : « success » et le document, ou « success » faux et la
// liste des problèmes (« error.issues »), en français. Un document accepté ici n'est pas encore
// valide : il reste à le donner au moteur.
export function parseProjectDocument(json: unknown): z.ZodSafeParseResult<ProjectDocument> {
  return projectDocumentSchema.safeParse(json);
}
