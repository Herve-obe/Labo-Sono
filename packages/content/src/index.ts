// Point d'entrée public du paquet @labo-sono/content.
//
// Le paquet fournit les données de Labo Sono (fichiers JSON du dossier data/) et les schémas qui
// les valident. Les données sont validées au chargement du module : une donnée fausse lève
// ContentError et l'application ne démarre pas avec un contenu invalide.
export { CONTENT_VERSION } from './version';

export { ContentError, parseContent } from './parse';

export { referenceQuantity, referenceValueSchema, referenceValues } from './reference-values';
export type { ReferenceValue } from './reference-values';

export { exerciseLevelSchema, exerciseLevels } from './exercise-levels';
export type { ExerciseLevel } from './exercise-levels';

export { moduleSchema, modules } from './modules';
export type { ModuleDef } from './modules';

export { consoleRangeSchema, consoleRanges } from './console-ranges';
export type { ConsoleRange } from './console-ranges';

export { faultSchema, faults } from './faults';
export type { Fault } from './faults';

export { equipment, equipmentSchema, portSchema } from './equipment';

export { cableSchema, cables } from './cables';

export { sourceProfileSchema, sourceProfiles } from './source-profiles';

export { engineSettingDetails, engineSettings, engineSettingsSchema } from './engine-settings';

export { planSchema, plans } from './plans';

export { parseProjectDocument, projectDocumentSchema } from './document';

export { catalog } from './catalog';

export { referenceCases, referenceCasesSchema } from './reference-cases';
export type {
  ConversionName,
  ConversionStep,
  ExpectedResult,
  Probe,
  ReferenceCase,
  ReferenceCases,
} from './reference-cases';

export {
  guidedExerciseSchema,
  guidedExercises,
  stageTemplateSchema,
  stageTemplates,
} from './exercises';
export type { GuidedExercise, StageTemplate } from './exercises';
