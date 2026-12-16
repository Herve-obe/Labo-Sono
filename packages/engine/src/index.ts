// Point d'entrée public du paquet @labo-sono/engine.
//
// Tout ce que les autres paquets utilisent passe par ce fichier : l'interface y prend le protocole
// de messages, le paquet de contenu y prend les listes de constantes et les types du domaine.
export { ENGINE_VERSION } from './version';

export {
  CONNECTION_REFUSALS,
  CONNECTOR_GENDERS,
  CONNECTORS,
  COUPLINGS,
  EFFORTS,
  EQUIPMENT_FAMILIES,
  FAULT_CODES,
  LEVEL_UNITS,
  PHANTOM_NEEDS,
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
  Assumption,
  CableDef,
  CableEnd,
  CableInstance,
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
  FaultCode,
  FaultReport,
  GeneratorDef,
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
  PortDef,
  PortDirection,
  PortRef,
  PortState,
  PortStatus,
  Provenance,
  Sensitivity,
  SensitivityUnit,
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

export { handleRequest } from './protocol';
export type { EngineRequest, EngineResponse } from './protocol';
