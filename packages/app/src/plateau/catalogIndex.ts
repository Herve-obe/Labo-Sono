// Lecture du catalogue pour l'affichage : un appareil, un câble, un profil ou un plan retrouvé par
// son identifiant. Rien n'est calculé ici : ce sont des recherches dans les données du paquet de
// contenu.
import { catalog } from '@labo-sono/content';
import type {
  CableDef,
  EquipmentDef,
  EquipmentPart,
  PlanDef,
  PortDef,
  SourceProfile,
} from '@labo-sono/engine';

// Partie unique d'un appareil qui n'en déclare pas (contrat du lot L2, partie 2.2).
export const MAIN_PART = 'main';

// Plan ouvert pour un plateau neuf : le premier du catalogue (« Petite salle », contrat, partie
// 7.3).
export const DEFAULT_PLAN = catalog.plans[0]?.id ?? '';

const equipmentById = new Map(catalog.equipment.map((def) => [def.id, def]));
const cablesById = new Map(catalog.cables.map((def) => [def.id, def]));
const profilesById = new Map(catalog.sourceProfiles.map((profile) => [profile.id, profile]));
const plansById = new Map(catalog.plans.map((plan) => [plan.id, plan]));

export function equipmentOf(id: string): EquipmentDef | undefined {
  return equipmentById.get(id);
}

export function cableDefOf(id: string): CableDef | undefined {
  return cablesById.get(id);
}

export function profileOf(id: string): SourceProfile | undefined {
  return profilesById.get(id);
}

export function planOf(id: string): PlanDef | undefined {
  return plansById.get(id);
}

// Parties d'un appareil, dans l'ordre du catalogue. Sans partie déclarée : une seule, « main »,
// qui porte tous les ports (contrat, partie 2.10).
export function partsOf(def: EquipmentDef): EquipmentPart[] {
  if (def.parts !== undefined && def.parts.length > 0) {
    return def.parts;
  }
  return [{ id: MAIN_PART, label: def.label, ports: def.ports.map((port) => port.id) }];
}

// Ports d'une partie, dans l'ordre de la description de l'appareil.
export function portsOfPart(def: EquipmentDef, part: EquipmentPart): PortDef[] {
  return def.ports.filter((port) => part.ports.includes(port.id));
}

// Partie qui porte un port ; la première si aucune ne le déclare.
export function partOfPort(def: EquipmentDef, port: string): string {
  const parts = partsOf(def);
  return (parts.find((part) => part.ports.includes(port)) ?? parts[0])?.id ?? MAIN_PART;
}

// Un micro : appareil qui a un générateur « capsule ». Lui seul peut viser une source.
export function hasCapsule(def: EquipmentDef): boolean {
  return def.generators.some((generator) => generator.kind === 'capsule');
}

// Profils acoustiques : les seuls que l'on pose sur le plan (une source électrique est un
// appareil).
export const ACOUSTIC_PROFILES: SourceProfile[] = catalog.sourceProfiles.filter(
  (profile) => profile.kind === 'acoustic',
);
