// Catalogue : l'assemblage que le moteur reçoit à chaque calcul.
//
// Contrat du lot L1, partie 1.1 : le catalogue réunit les descriptions (équipements, câbles,
// profils de source) et les réglages du moteur. Le moteur est sans mémoire : l'interface lui passe
// le catalogue et l'installation, il rend l'état calculé. Contrat du lot L2, parties 2.2 et 3 : le
// catalogue porte aussi les plans.
//
// Chaque fichier est déjà validé par son schéma. Ce module contrôle ce qu'un schéma seul ne peut
// pas voir : les renvois d'un fichier à l'autre.
import type { Catalog } from '@labo-sono/engine';
import { cables } from './cables';
import { engineSettings } from './engine-settings';
import { equipment } from './equipment';
import { ContentError, deepFreeze } from './parse';
import { plans } from './plans';
import { sourceProfiles } from './source-profiles';

// Un générateur électrique cite un profil électrique de data/source-profiles.json.
function checkGeneratorProfiles(): void {
  const issues: string[] = [];
  equipment.forEach((item, itemIndex) => {
    item.generators.forEach((generator, generatorIndex) => {
      if (generator.kind !== 'electric') {
        return;
      }
      const profile = sourceProfiles.find((candidate) => candidate.id === generator.profile);
      const where = `data/equipment.json : [${itemIndex}].generators[${generatorIndex}].profile`;
      if (profile === undefined) {
        issues.push(`${where} : Profil de source inconnu : « ${generator.profile} »`);
      } else if (profile.kind !== 'electric') {
        issues.push(
          `${where} : Profil inadapté : « ${generator.profile} » n'est pas une source électrique`,
        );
      }
    });
  });
  if (issues.length > 0) {
    throw new ContentError('data/equipment.json', issues);
  }
}

checkGeneratorProfiles();

// Les tableaux sont des copies : le type Catalog du moteur attend des tableaux ordinaires. Leurs
// éléments restent ceux des collections du paquet, gelés.
export const catalog: Catalog = deepFreeze({
  equipment: [...equipment],
  cables: [...cables],
  sourceProfiles: [...sourceProfiles],
  settings: engineSettings,
  plans: [...plans],
});
