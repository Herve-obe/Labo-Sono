// Point d'entrée public du paquet @labo-sono/engine.
//
// Tout ce que les autres paquets utilisent passe par ce fichier : l'interface y prend le protocole
// de messages, le paquet de contenu y prend les listes de constantes et les types du domaine.
export { ENGINE_VERSION } from './version';

export {
  ACTION_REJECTIONS,
  CONNECTION_REFUSALS,
  CONNECTOR_GENDERS,
  CONNECTORS,
  COUPLINGS,
  DOCUMENT_FORMAT,
  DOCUMENT_VERSION,
  EFFORTS,
  EQUIPMENT_FAMILIES,
  FAULT_CODES,
  HISTORY_LIMIT,
  IMPEDANCE_RATIO_MARGIN,
  LEVEL_UNITS,
  PHANTOM_NEEDS,
  PLAN_ZONE_KINDS,
  PORT_DIRECTIONS,
  PORT_STATUSES,
  PROVENANCES,
  SENSITIVITY_UNITS,
  SIGNAL_KINDS,
  SOURCE_KINDS,
  SPL_AT_1_PA,
  V_REF_DBU,
  V_REF_DBV,
  WARNING_CODES,
} from './domain';
export type {
  AcousticSource,
  Action,
  ActionRejection,
  ActionResult,
  Assumption,
  CableChoice,
  CableDef,
  CableEnd,
  CableInstance,
  CableOption,
  Catalog,
  ConnectionCheck,
  ConnectionRefusal,
  Connector,
  ConnectorGender,
  Coupling,
  DeviceInstance,
  Effort,
  EngineSettings,
  EquipmentDef,
  EquipmentFamily,
  EquipmentPart,
  FaultCode,
  FaultReport,
  GeneratorDef,
  History,
  Installation,
  InstallationState,
  InternalPath,
  Level,
  LevelUnit,
  ParamDef,
  ParamRef,
  PhantomNeed,
  PhantomSupply,
  Placement,
  PlanDef,
  PlanZone,
  PlanZoneKind,
  Point,
  PortDef,
  PortDirection,
  PortRef,
  PortState,
  PortStatus,
  Probe,
  ProbeReading,
  ProjectDocument,
  Provenance,
  ReferenceQuantity,
  Rejection,
  Sensitivity,
  SensitivityUnit,
  Session,
  SignalAtPort,
  SignalKind,
  SourceKind,
  SourceProfile,
  Stage,
  ValueReference,
  WarningCode,
} from './domain';

export {
  dbfsToDbu,
  dbuToDbfs,
  dbuToDbv,
  dbuToVolts,
  dbvToDbu,
  dbvToVolts,
  distanceGainDb,
  dividerLossDb,
  parallelOhm,
  pascalToSpl,
  splToPascal,
  voltsToDbu,
  voltsToDbv,
} from './conversions';

export { checkConnection } from './connection';
export { evaluate } from './evaluate';

// Document du plateau, actions, choix d'un câble, historique et sondes (lot L2).
export { createDocument, validateDocument } from './document';
export { applyAction } from './actions';
export { listCables } from './cables';
export { commit, createHistory, redo, undo } from './history';
export { readProbes } from './probes';

export { handleRequest } from './protocol';
export type { EngineRequest, EngineResponse } from './protocol';
export { reduceSession } from './session';
