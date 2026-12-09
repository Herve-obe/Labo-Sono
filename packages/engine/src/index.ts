// Point d'entrée public du paquet @labo-sono/engine.
//
// Tout ce que les autres paquets utilisent passe par ce fichier : l'interface y prend le protocole
// de messages, le paquet de contenu y prend les listes de constantes et les types du domaine.
export { ENGINE_VERSION } from './version';

export {
  CONNECTOR_GENDERS,
  CONNECTORS,
  EQUIPMENT_FAMILIES,
  LEVEL_UNITS,
  PORT_DIRECTIONS,
  PROVENANCES,
  SENSITIVITY_UNITS,
  SIGNAL_KINDS,
} from './domain';
export type {
  Assumption,
  CableDef,
  CableEnd,
  Connector,
  ConnectorGender,
  EquipmentDef,
  EquipmentFamily,
  Level,
  LevelUnit,
  ParamDef,
  PortDef,
  PortDirection,
  Provenance,
  Sensitivity,
  SensitivityUnit,
  SignalKind,
} from './domain';

export { handleRequest } from './protocol';
export type { EngineRequest, EngineResponse } from './protocol';
