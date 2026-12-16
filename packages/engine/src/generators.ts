// Générateurs : niveau à vide des ports qui produisent un signal (contrat du lot L1, partie 2.2).
//
// - Capsule de micro : niveau acoustique à la capsule (profil de la source, loi en 1/r), multiplié
//   par la sensibilité du port.
// - Source électrique : niveau à vide lu dans un profil, selon le niveau de jeu réglé.
import type { Catalog, Effort, Installation, SourceProfile } from './domain';
import { EFFORTS } from './domain';
import { dbvToDbu, distanceGainDb, splToPascal, voltsToDbu } from './conversions';
import { EngineError } from './errors';
import type { Model, ModelDevice } from './model';
import { readTextParam, requireFinite } from './model';

// Signal produit par un générateur, avant la limite du port : tension à vide, en dBu.
export interface GeneratedSignal {
  port: number;
  origin: string;
  peakDbu: number;
  meanDbu: number;
  // La capsule a atteint son niveau acoustique maximal.
  hitLimit: boolean;
  // La crête a dépassé ce maximum : le signal est écrêté.
  clipped: boolean;
}

function isEffort(value: unknown): value is Effort {
  return EFFORTS.some((effort) => effort === value);
}

function profileOf(catalog: Catalog, id: string, citedBy: string): SourceProfile {
  const profile = catalog.sourceProfiles.find((candidate) => candidate.id === id);
  if (profile === undefined) {
    throw new EngineError(`${citedBy} cite un profil absent du catalogue : « ${id} ».`);
  }
  requireFinite(profile.crestDb, `le facteur de crête du profil « ${id} »`);
  return profile;
}

function meanOf(profile: SourceProfile, effort: Effort): number {
  return requireFinite(profile.mean[effort], `le niveau moyen du profil « ${profile.id} »`);
}

interface AcousticLevel {
  source: string;
  peakSpl: number;
  meanSpl: number;
}

// Niveau acoustique à la capsule de chaque micro placé devant une source.
function acousticLevels(
  model: Model,
  catalog: Catalog,
  installation: Installation,
): Map<string, AcousticLevel> {
  const levelAt1m = new Map<string, { peak: number; mean: number }>();
  for (const source of installation.acousticSources) {
    const profile = profileOf(catalog, source.profile, `La source acoustique « ${source.id} »`);
    if (profile.kind !== 'acoustic' || profile.unit !== 'dB SPL') {
      throw new EngineError(
        `La source acoustique « ${source.id} » cite un profil qui n'est pas acoustique : « ${profile.id} ».`,
      );
    }
    if (!isEffort(source.effort)) {
      throw new EngineError(
        `Valeur inutilisable pour le niveau de jeu de la source acoustique « ${source.id} ».`,
      );
    }
    const mean = meanOf(profile, source.effort);
    levelAt1m.set(source.id, { mean, peak: mean + profile.crestDb });
  }

  const atCapsule = new Map<string, AcousticLevel>();
  for (const placement of installation.placements) {
    const level = levelAt1m.get(placement.source);
    if (level === undefined) {
      throw new EngineError(
        `Un placement cite une source acoustique absente de l'installation : « ${placement.source} ».`,
      );
    }
    const device = model.devices.find(
      (candidate) => candidate.instance.id === placement.microphone,
    );
    if (device === undefined) {
      throw new EngineError(
        `Un placement cite un micro absent de l'installation : « ${placement.microphone} ».`,
      );
    }
    if (!device.def.generators.some((generator) => generator.kind === 'capsule')) {
      throw new EngineError(
        `Un placement cite un appareil qui n'a pas de capsule : « ${placement.microphone} ».`,
      );
    }
    const distanceM = requireFinite(
      placement.distanceM,
      `la distance entre la source « ${placement.source} » et le micro « ${placement.microphone} »`,
    );
    // Loi en 1/r, bornée par le bas à la distance minimale des réglages (réponse G).
    const gain = distanceGainDb(distanceM, model.settings.minDistanceM);
    const candidate: AcousticLevel = {
      source: placement.source,
      peakSpl: level.peak + gain,
      meanSpl: level.mean + gain,
    };
    // HYPOTHÈSE DU SIMULATEUR : un micro capte une seule source acoustique. Placé devant plusieurs
    // sources, il capte la plus forte à sa capsule (la première citée en cas d'égalité).
    const current = atCapsule.get(placement.microphone);
    if (current === undefined || candidate.peakSpl > current.peakSpl) {
      atCapsule.set(placement.microphone, candidate);
    }
  }
  return atCapsule;
}

function capsuleSignal(
  model: Model,
  device: ModelDevice,
  port: number,
  maxSplDb: number | undefined,
  level: AcousticLevel,
): GeneratedSignal {
  const sensitivity = model.ports[port]?.def.sensitivity;
  if (sensitivity === undefined || sensitivity.unit !== 'mV/Pa') {
    throw new EngineError(
      `Le modèle « ${device.def.id} » a une capsule sans sensibilité en mV/Pa sur son port de sortie.`,
    );
  }
  const voltsPerPascal =
    requireFinite(sensitivity.value, `la sensibilité du modèle « ${device.def.id} »`) / 1000;
  let { peakSpl, meanSpl } = level;
  let hitLimit = false;
  let clipped = false;
  if (maxSplDb !== undefined) {
    const limit = requireFinite(
      maxSplDb,
      `le niveau acoustique maximal du modèle « ${device.def.id} »`,
    );
    // Au-delà du niveau acoustique maximal, la capsule écrête : crête et niveau moyen sont bornés
    // à la même limite.
    hitLimit = peakSpl >= limit;
    clipped = peakSpl > limit;
    peakSpl = Math.min(peakSpl, limit);
    meanSpl = Math.min(meanSpl, limit);
  }
  return {
    port,
    origin: level.source,
    // Tension à vide : sensibilité × pression acoustique.
    peakDbu: voltsToDbu(voltsPerPascal * splToPascal(peakSpl)),
    meanDbu: voltsToDbu(voltsPerPascal * splToPascal(meanSpl)),
    hitLimit,
    clipped,
  };
}

function electricSignal(
  catalog: Catalog,
  device: ModelDevice,
  port: number,
  profileId: string,
  effortParam: string,
): GeneratedSignal {
  const profile = profileOf(catalog, profileId, `Le modèle « ${device.def.id} »`);
  if (profile.kind !== 'electric' || profile.unit === 'dB SPL') {
    throw new EngineError(
      `Le modèle « ${device.def.id} » cite un profil qui n'est pas électrique : « ${profile.id} ».`,
    );
  }
  const effort = readTextParam(device, effortParam);
  if (!isEffort(effort)) {
    throw new EngineError(
      `Valeur inutilisable pour le niveau de jeu de l'appareil « ${device.instance.id} ».`,
    );
  }
  const mean = meanOf(profile, effort);
  // Le profil donne un niveau à vide, en dBu ou en dBV ; les ports analogiques sont en dBu.
  const meanDbu = profile.unit === 'dBV' ? dbvToDbu(mean) : mean;
  return {
    port,
    // L'origine d'un signal électrique est l'appareil qui porte le générateur.
    origin: device.instance.id,
    peakDbu: meanDbu + profile.crestDb,
    meanDbu,
    hitLimit: false,
    clipped: false,
  };
}

// Signaux produits par tous les générateurs de l'installation, dans l'ordre des appareils. Un
// micro que rien n'excite ne produit rien.
export function generatedSignals(
  model: Model,
  catalog: Catalog,
  installation: Installation,
): GeneratedSignal[] {
  const atCapsule = acousticLevels(model, catalog, installation);
  const signals: GeneratedSignal[] = [];
  for (const device of model.devices) {
    for (const generator of device.def.generators) {
      const port = device.portIndexById.get(generator.port);
      if (port === undefined) {
        continue;
      }
      if (generator.kind === 'electric') {
        signals.push(
          electricSignal(catalog, device, port, generator.profile, generator.effortParam),
        );
      } else {
        const level = atCapsule.get(device.instance.id);
        if (level !== undefined) {
          signals.push(capsuleSignal(model, device, port, generator.maxSplDb, level));
        }
      }
    }
  }
  return signals;
}
